-- aiBuildCV: accounts and "My Documents" sync.
-- Run once in Supabase → SQL Editor. Safe to re-run.

create table if not exists public.documents (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         uuid        not null,
  kind       text        not null default 'resume' check (kind in ('resume', 'cover')),
  title      text        not null default 'My Resume' check (char_length(title) <= 120),
  tags       text[]      not null default '{}' check (cardinality(tags) <= 10),
  data       jsonb       not null,
  -- Server-signed proof of a ₹299 purchase for this resume (checked again by /api/pdf).
  unlock     jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Set when the document is deleted, so other devices remove it too.
  deleted_at timestamptz,
  primary key (user_id, id),
  constraint documents_data_size check (pg_column_size(data) < 400000)
);

-- For projects created before cover letters existed.
alter table public.documents add column if not exists kind text not null default 'resume' check (kind in ('resume', 'cover'));

alter table public.documents enable row level security;

drop policy if exists "Users manage their own documents" on public.documents;
create policy "Users manage their own documents" on public.documents
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Newer Supabase projects no longer grant table access to the API roles by
-- default. Without these, every request fails with "permission denied" and the
-- app shows "Could not reach your account". Row-level security above still
-- limits each user to their own rows.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.documents to authenticated;

-- At most 200 documents per account, to keep the free tier comfortable.
create or replace function public.documents_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- An upsert of an existing document is an update, not a new one.
  if exists (select 1 from public.documents where user_id = new.user_id and id = new.id) then
    return new;
  end if;
  if (select count(*) from public.documents where user_id = new.user_id) >= 200 then
    raise exception 'document limit reached';
  end if;
  return new;
end $$;

drop trigger if exists documents_limit on public.documents;
create trigger documents_limit before insert on public.documents
  for each row execute function public.documents_limit();

-- "Generate with AI": a per-user daily counter. The server calls use_ai_credit
-- with the signed-in user's token before each generation.
create table if not exists public.ai_usage (
  user_id uuid    not null references auth.users (id) on delete cascade,
  day     date    not null,
  count   integer not null default 0,
  primary key (user_id, day)
);

alter table public.ai_usage enable row level security;

grant select on public.ai_usage to authenticated;

drop policy if exists "Users read their own AI usage" on public.ai_usage;
create policy "Users read their own AI usage" on public.ai_usage
  for select to authenticated using (user_id = (select auth.uid()));

-- Adds one use for today (India time) and returns how many are left; -1 when over the limit.
create or replace function public.use_ai_credit(p_limit integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  used integer;
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  insert into public.ai_usage (user_id, day, count)
  values (auth.uid(), (now() at time zone 'Asia/Kolkata')::date, 1)
  on conflict (user_id, day) do update set count = public.ai_usage.count + 1
  returning count into used;
  return case when used > p_limit then -1 else p_limit - used end;
end $$;

revoke execute on function public.use_ai_credit(integer) from public, anon;
grant execute on function public.use_ai_credit(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Payments record and super admin.
--
-- Every purchase is written to public.payments: UPI QR claims (status
-- "pending" until the owner matches the 12-digit reference against the bank
-- statement in /admin) and, once Razorpay is on, verified Razorpay payments.
--
-- Super admins see everything at /admin. Nobody is an admin until you add
-- yourself, once, after signing in to the site at least once:
--
--   insert into public.admins (user_id)
--   select id from auth.users where email = 'you@example.com'
--   on conflict do nothing;
--
-- All admin reads go through the admin_* functions below, which check
-- is_admin() first, so the admin pages need no extra server or secret key.
-- ---------------------------------------------------------------------------

create table if not exists public.admins (
  user_id  uuid        primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.admins enable row level security;
-- No policies: the table is only read by is_admin() below.

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

create table if not exists public.payments (
  id           bigint generated always as identity primary key,
  user_id      uuid        references auth.users (id) on delete set null,
  doc_id       uuid        not null,
  product      text        not null check (product in ('resume', 'cover')),
  amount_paise integer     not null check (amount_paise > 0),
  method       text        not null check (method in ('upi', 'razorpay')),
  -- UPI: the 12-digit UTR the customer typed. Razorpay: the order id.
  reference    text        not null check (char_length(reference) <= 60),
  -- pending: UPI claim not checked yet. verified: matched or paid by Razorpay. rejected: no such payment.
  status       text        not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  payer_name   text        check (char_length(payer_name) <= 120),
  payer_email  text        check (char_length(payer_email) <= 120),
  created_at   timestamptz not null default now(),
  reviewed_at  timestamptz,
  unique (method, reference, doc_id)
);
create index if not exists payments_created on public.payments (created_at desc);
create index if not exists payments_user on public.payments (user_id);

alter table public.payments enable row level security;
grant select on public.payments to authenticated;
drop policy if exists "Users read their own payments" on public.payments;
create policy "Users read their own payments" on public.payments
  for select to authenticated using (user_id = (select auth.uid()));

-- Called by the server (/api/upi) with the customer's own sign-in. The price
-- comes from here, not from the browser, and a claim always starts as pending.
create or replace function public.record_upi_claim(p_doc uuid, p_product text, p_utr text, p_name text, p_email text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  if p_utr !~ '^\d{12}$' or p_product not in ('resume', 'cover') then
    raise exception 'bad claim' using errcode = '22023';
  end if;
  insert into public.payments (user_id, doc_id, product, amount_paise, method, reference, payer_name, payer_email)
  values (auth.uid(), p_doc, p_product, case p_product when 'cover' then 9900 else 29900 end, 'upi', p_utr,
          left(nullif(p_name, ''), 120), left(nullif(p_email, ''), 120))
  on conflict (method, reference, doc_id) do nothing;
end $$;
revoke execute on function public.record_upi_claim(uuid, text, text, text, text) from public, anon;
grant execute on function public.record_upi_claim(uuid, text, text, text, text) to authenticated;

-- Called by the server after it has checked a Razorpay signature and order.
-- Only the server's service-role key may call it (SUPABASE_SERVICE_ROLE_KEY).
create or replace function public.record_razorpay_payment(p_user uuid, p_doc uuid, p_product text, p_amount integer, p_order text)
returns void language sql security definer set search_path = '' as $$
  insert into public.payments (user_id, doc_id, product, amount_paise, method, reference, status, reviewed_at)
  values (p_user, p_doc, p_product, p_amount, 'razorpay', p_order, 'verified', now())
  on conflict (method, reference, doc_id) do nothing;
$$;
revoke execute on function public.record_razorpay_payment(uuid, uuid, text, integer, text) from public, anon, authenticated;
grant execute on function public.record_razorpay_payment(uuid, uuid, text, integer, text) to service_role;

create or replace function public.assert_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
end $$;
revoke execute on function public.assert_admin() from public, anon;

-- Headline numbers and 30-day daily series for the admin overview.
create or replace function public.admin_overview(p_days integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  days  integer := least(greatest(coalesce(p_days, 30), 7), 365);
  since date := today - (days - 1);
  ist   text := 'Asia/Kolkata';
  result jsonb;
begin
  perform public.assert_admin();
  select jsonb_build_object(
    'generated_at', now(),
    'days', days,
    'users', jsonb_build_object(
      'total',      (select count(*) from auth.users),
      'new_today',  (select count(*) from auth.users where (created_at at time zone ist)::date = today),
      'new_period', (select count(*) from auth.users where (created_at at time zone ist)::date >= since),
      'active_7d',  (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days'),
      'active_30d', (select count(*) from auth.users where last_sign_in_at > now() - interval '30 days'),
      'with_docs',  (select count(distinct user_id) from public.documents where deleted_at is null),
      'paying',     (select count(distinct user_id) from public.payments where status <> 'rejected')
    ),
    'documents', jsonb_build_object(
      'resumes',        (select count(*) from public.documents where deleted_at is null and kind = 'resume'),
      'covers',         (select count(*) from public.documents where deleted_at is null and kind = 'cover'),
      'unlocked',       (select count(*) from public.documents where deleted_at is null and unlock is not null),
      'deleted',        (select count(*) from public.documents where deleted_at is not null),
      'created_period', (select count(*) from public.documents where (created_at at time zone ist)::date >= since),
      'edited_7d',      (select count(*) from public.documents where deleted_at is null and updated_at > now() - interval '7 days')
    ),
    'payments', (
      select jsonb_build_object(
        'verified_paise', coalesce(sum(amount_paise) filter (where status = 'verified'), 0),
        'pending_paise',  coalesce(sum(amount_paise) filter (where status = 'pending'), 0),
        'pending_count',  count(*) filter (where status = 'pending'),
        'rejected_count', count(*) filter (where status = 'rejected'),
        'period_paise',   coalesce(sum(amount_paise) filter (where status <> 'rejected' and (created_at at time zone ist)::date >= since), 0),
        'count',          count(*) filter (where status <> 'rejected'),
        'resumes',        count(*) filter (where status <> 'rejected' and product = 'resume'),
        'covers',         count(*) filter (where status <> 'rejected' and product = 'cover')
      ) from public.payments
    ),
    'ai', jsonb_build_object(
      'today',      (select coalesce(sum(count), 0) from public.ai_usage where day = today),
      'period',     (select coalesce(sum(count), 0) from public.ai_usage where day >= since),
      'all_time',   (select coalesce(sum(count), 0) from public.ai_usage),
      'users_period', (select count(distinct user_id) from public.ai_usage where day >= since)
    ),
    'templates', (
      select coalesce(jsonb_agg(jsonb_build_object('template', t, 'count', n) order by n desc), '[]'::jsonb)
      from (select coalesce(data->>'template', 'modern') t, count(*) n
            from public.documents where deleted_at is null and kind = 'resume' group by 1) x
    ),
    'daily', (
      select jsonb_agg(jsonb_build_object(
        'day', d,
        'signups', (select count(*) from auth.users where (created_at at time zone ist)::date = d),
        'documents', (select count(*) from public.documents where (created_at at time zone ist)::date = d),
        'payments', (select count(*) from public.payments where status <> 'rejected' and (created_at at time zone ist)::date = d),
        'revenue_paise', (select coalesce(sum(amount_paise), 0) from public.payments where status <> 'rejected' and (created_at at time zone ist)::date = d),
        'ai', (select coalesce(sum(count), 0) from public.ai_usage where day = d)
      ) order by d)
      from generate_series(since, today, interval '1 day') g(g), lateral (select g::date d) dd
    ),
    'top_ai_users', (
      select coalesce(jsonb_agg(jsonb_build_object('email', u.email, 'count', a.n) order by a.n desc), '[]'::jsonb)
      from (select user_id, sum(count) n from public.ai_usage where day >= since group by 1 order by 2 desc limit 10) a
      join auth.users u on u.id = a.user_id
    )
  ) into result;
  return result;
end $$;
revoke execute on function public.admin_overview(integer) from public, anon;
grant execute on function public.admin_overview(integer) to authenticated;

-- Phone numbers a user typed on their resumes and cover letters (phone and second phone),
-- most recently edited first, one per number. The example phones from the samples are skipped.
create or replace function public.user_phones(p_user uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(ph order by up desc), '{}')
  from (
    select (array_agg(ph order by up desc, length(ph) desc))[1] ph, max(up) up
    from (
      select btrim(x.ph) ph, d.updated_at up
      from public.documents d,
           lateral (values (d.data->'contact'->>'phone'), (d.data->'contact'->>'phone2')) x(ph)
      where d.user_id = p_user and d.deleted_at is null
    ) raw
    where length(regexp_replace(coalesce(ph, ''), '\D', '', 'g')) >= 7
      and regexp_replace(ph, '\D', '', 'g') not in ('919845012345', '971501234567', '919847012345')
    group by right(regexp_replace(ph, '\D', '', 'g'), 9)
  ) y;
$$;
revoke execute on function public.user_phones(uuid) from public, anon, authenticated;

-- Every account, newest first, with what each one has made, paid and used.
-- Search matches email, name, or (with 4+ digits) a phone number on their documents.
drop function if exists public.admin_users(text, integer, integer);
create or replace function public.admin_users(p_search text default '', p_limit integer default 50, p_offset integer default 0)
returns table (
  id uuid, email text, name text, provider text, created_at timestamptz, last_sign_in_at timestamptz,
  resumes bigint, covers bigint, paid_paise bigint, payments bigint, ai_30d bigint, ai_total bigint, is_admin boolean,
  phones text[], total bigint
)
language plpgsql stable security definer set search_path = '' as $$
declare
  digits text := regexp_replace(coalesce(p_search, ''), '\D', '', 'g');
begin
  perform public.assert_admin();
  return query
  with u as (
    select au.* from auth.users au
    where coalesce(p_search, '') = ''
       or au.email ilike '%' || p_search || '%'
       or (au.raw_user_meta_data->>'full_name') ilike '%' || p_search || '%'
       or (length(digits) >= 4 and exists (
             select 1 from public.documents d
             where d.user_id = au.id and d.deleted_at is null
               and (regexp_replace(coalesce(d.data->'contact'->>'phone', ''), '\D', '', 'g') like '%' || digits || '%'
                 or regexp_replace(coalesce(d.data->'contact'->>'phone2', ''), '\D', '', 'g') like '%' || digits || '%')))
  )
  select u.id, u.email::text,
         coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', '')::text,
         coalesce(u.raw_app_meta_data->>'provider', '')::text,
         u.created_at, u.last_sign_in_at,
         (select count(*) from public.documents d where d.user_id = u.id and d.deleted_at is null and d.kind = 'resume'),
         (select count(*) from public.documents d where d.user_id = u.id and d.deleted_at is null and d.kind = 'cover'),
         (select coalesce(sum(p.amount_paise), 0)::bigint from public.payments p where p.user_id = u.id and p.status <> 'rejected'),
         (select count(*) from public.payments p where p.user_id = u.id and p.status <> 'rejected'),
         (select coalesce(sum(a.count), 0)::bigint from public.ai_usage a where a.user_id = u.id and a.day > (now() at time zone 'Asia/Kolkata')::date - 30),
         (select coalesce(sum(a.count), 0)::bigint from public.ai_usage a where a.user_id = u.id),
         exists (select 1 from public.admins ad where ad.user_id = u.id),
         public.user_phones(u.id),
         count(*) over ()
  from u
  order by u.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
end $$;
revoke execute on function public.admin_users(text, integer, integer) from public, anon;
grant execute on function public.admin_users(text, integer, integer) to authenticated;

-- Payments, newest first. "uses" counts how many claims share the same UPI
-- reference: more than one usually means a reused or made-up reference.
create or replace function public.admin_payments(p_status text default '', p_limit integer default 100, p_offset integer default 0)
returns table (
  id bigint, created_at timestamptz, reviewed_at timestamptz, status text, method text, reference text, product text,
  amount_paise integer, doc_id uuid, doc_title text, email text, payer_name text, payer_email text, uses bigint, total bigint
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
  select p.id, p.created_at, p.reviewed_at, p.status, p.method, p.reference, p.product, p.amount_paise, p.doc_id,
         (select d.title from public.documents d where d.id = p.doc_id and d.user_id = p.user_id),
         (select au.email::text from auth.users au where au.id = p.user_id),
         p.payer_name, p.payer_email,
         (select count(*) from public.payments q where q.method = p.method and q.reference = p.reference),
         count(*) over ()
  from public.payments p
  where coalesce(p_status, '') = '' or p.status = p_status
  order by p.created_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 500) offset greatest(coalesce(p_offset, 0), 0);
end $$;
revoke execute on function public.admin_payments(text, integer, integer) from public, anon;
grant execute on function public.admin_payments(text, integer, integer) to authenticated;

-- Mark a UPI claim as matched (verified) or not found (rejected) after checking the bank statement.
create or replace function public.admin_set_payment_status(p_id bigint, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  if p_status not in ('pending', 'verified', 'rejected') then
    raise exception 'bad status' using errcode = '22023';
  end if;
  update public.payments
     set status = p_status, reviewed_at = case when p_status = 'pending' then null else now() end
   where id = p_id;
end $$;
revoke execute on function public.admin_set_payment_status(bigint, text) from public, anon;
grant execute on function public.admin_set_payment_status(bigint, text) to authenticated;

-- Admin "Sync from Razorpay" (/api/razorpay-sync): the server re-reads each paid
-- order from Razorpay and calls this with the admin's own sign-in. Adds the payment
-- if it is missing, and puts the server-signed purchase on the buyer's document if
-- it has none, so the buyer can download. Returns {added, doc}: doc is 'unlocked'
-- (already had it), 'fixed' (just added) or 'missing' (not in their account).
create or replace function public.admin_record_razorpay_payment(
  p_user uuid, p_doc uuid, p_product text, p_amount integer, p_order text, p_at timestamptz default null, p_unlock jsonb default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
  doc text := 'missing';
begin
  perform public.assert_admin();
  if p_order !~ '^order_[A-Za-z0-9]{6,40}$' or p_product not in ('resume', 'cover') then
    raise exception 'bad order' using errcode = '22023';
  end if;
  insert into public.payments (user_id, doc_id, product, amount_paise, method, reference, status, created_at, reviewed_at)
  values (p_user, p_doc, p_product, p_amount, 'razorpay', p_order, 'verified', coalesce(p_at, now()), now())
  on conflict (method, reference, doc_id) do nothing;
  get diagnostics n = row_count;
  if p_user is not null then
    -- Each design of a resume is its own purchase: a document can hold several, the
    -- first in unlock and the rest in unlock->'more'.
    if exists (select 1 from public.documents where user_id = p_user and id = p_doc and deleted_at is null
               and (unlock->>'orderId' = p_order or coalesce(unlock->'more', '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('orderId', p_order)))) then
      doc := 'unlocked';
    elsif p_unlock is not null then
      update public.documents
         set unlock = case when unlock is null then p_unlock
                           else jsonb_set(unlock, '{more}', coalesce(unlock->'more', '[]'::jsonb) || jsonb_build_array(p_unlock - 'more')) end
       where user_id = p_user and id = p_doc and deleted_at is null;
      if found then doc := 'fixed'; end if;
    end if;
  end if;
  return jsonb_build_object('added', n > 0, 'doc', doc);
end $$;
revoke execute on function public.admin_record_razorpay_payment(uuid, uuid, text, integer, text, timestamptz, jsonb) from public, anon;
grant execute on function public.admin_record_razorpay_payment(uuid, uuid, text, integer, text, timestamptz, jsonb) to authenticated;

-- Recent documents across all accounts (titles and metadata only, not their contents).
create or replace function public.admin_documents(p_limit integer default 50, p_offset integer default 0)
returns table (
  id uuid, kind text, title text, template text, email text, paid boolean,
  created_at timestamptz, updated_at timestamptz, deleted_at timestamptz, total bigint
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
  select d.id, d.kind, d.title, coalesce(d.data->>'template', '')::text,
         (select au.email::text from auth.users au where au.id = d.user_id),
         d.unlock is not null, d.created_at, d.updated_at, d.deleted_at, count(*) over ()
  from public.documents d
  order by d.updated_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
end $$;
revoke execute on function public.admin_documents(integer, integer) from public, anon;
grant execute on function public.admin_documents(integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Drop-off analytics: where visitors stop before paying, and why.
--
-- The browser sends small events (page views, editor steps, Download clicks,
-- checkout opened or closed, payment failed, the "what stopped you?" answer)
-- through track_events below. Each browser gets a random id, so visitors are
-- counted before they sign in too. No resume content is ever sent.
-- Admin pages read it through admin_funnel and admin_journeys.
-- ---------------------------------------------------------------------------

create table if not exists public.events (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  -- Random id kept in the visitor's browser.
  anon_id    uuid        not null,
  session_id uuid,
  user_id    uuid        references auth.users (id) on delete set null,
  name       text        not null check (name ~ '^[a-z_]{2,40}$'),
  path       text        check (char_length(path) <= 200),
  doc_id     uuid,
  device     text        check (device in ('mobile', 'tablet', 'desktop')),
  props      jsonb       not null default '{}' check (pg_column_size(props) < 2000)
);
create index if not exists events_at on public.events (at desc);
create index if not exists events_anon on public.events (anon_id, at);
create index if not exists events_user on public.events (user_id) where user_id is not null;

alter table public.events enable row level security;
-- No policies and no table grants: the browser writes only through track_events,
-- and only admins read, through the admin_* functions.

create or replace function public.track_events(p_anon uuid, p_session uuid, p_device text, p_events jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uuid_re constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
begin
  if p_anon is null or jsonb_typeof(p_events) is distinct from 'array' or jsonb_array_length(p_events) > 50 then
    return;
  end if;
  -- A simple cap per browser, so one script cannot fill the database.
  if (select count(*) from public.events where anon_id = p_anon and at > now() - interval '1 hour') >= 600 then
    return;
  end if;
  insert into public.events (at, anon_id, session_id, user_id, name, path, doc_id, device, props)
  select
    -- The browser's own time keeps the order inside a batch; it can never be in the future or over an hour old.
    case when e->>'t' ~ '^\d{12,14}$'
         then least(now(), greatest(now() - interval '1 hour', to_timestamp((e->>'t')::double precision / 1000)))
         else now() end,
    p_anon, p_session, auth.uid(), e->>'n',
    left(e->>'p', 200),
    case when e->>'d' ~ uuid_re then (e->>'d')::uuid end,
    case when p_device in ('mobile', 'tablet', 'desktop') then p_device end,
    case when jsonb_typeof(e->'x') = 'object' and pg_column_size(e->'x') < 1500 then e->'x' else '{}'::jsonb end
  from jsonb_array_elements(p_events) e
  where jsonb_typeof(e) = 'object' and e->>'n' ~ '^[a-z_]{2,40}$';
  -- Keep about six months, so the free database tier is never filled.
  if random() < 0.002 then
    delete from public.events where at < now() - interval '180 days';
  end if;
end $$;
revoke execute on function public.track_events(uuid, uuid, text, jsonb) from public;
grant execute on function public.track_events(uuid, uuid, text, jsonb) to anon, authenticated;

-- How far along the path to paying an event shows the visitor got.
--   0 visited · 1 went to sign in · 2 signed in · 3 opened the editor · 4 edited
--   5 finished the resume · 6 clicked Download · 7 saw the price · 8 started paying · 9 paid
create or replace function public.event_step(p_name text, p_path text, p_user uuid) returns integer
language sql immutable set search_path = '' as $$
  select case
    when p_name in ('paid', 'upi_claim', 'pdf_download') then 9
    when p_name in ('pay_start', 'pay_dismiss', 'pay_failed', 'pay_error') then 8
    when p_name in ('checkout_open', 'checkout_close', 'exit_reason') then 7
    when p_name in ('download_click', 'signin_gate') then 6
    when p_name = 'resume_complete' then 5
    when p_name in ('resume_edited', 'ai_used', 'copy_text') then 4
    when p_name in ('editor_open', 'doc_created', 'step_view') then 3
    when p_user is not null or p_name = 'signed_in' then 2
    when p_name = 'signin_start' or p_path = '/login' then 1
    else 0
  end;
$$;

-- One person can show up as several visitors: each browser gets its own visitor id
-- (Instagram's in-app browser, then Chrome, then a laptop). Once they sign in, their
-- events carry their account, so every visitor id that ever signed in to an account
-- counts as that one person. Visitors who never signed in stay one person each.
create or replace function public.event_people() returns table (anon_id uuid, person text)
language sql stable security definer set search_path = '' as $$
  select e.anon_id,
         coalesce((array_agg(e.user_id::text order by e.at desc, e.id desc) filter (where e.user_id is not null))[1], e.anon_id::text)
  from public.events e
  group by e.anon_id;
$$;
revoke execute on function public.event_people() from public, anon, authenticated;

-- The funnel, where non-payers stopped, why, and splits by device and source.
-- Visitors who ever signed in as a super admin are left out.
create or replace function public.admin_funnel(p_days integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  ist   constant text := 'Asia/Kolkata';
  days  integer := least(greatest(coalesce(p_days, 30), 1), 365);
  today date := (now() at time zone 'Asia/Kolkata')::date;
  since date := today - (days - 1);
  result jsonb;
begin
  perform public.assert_admin();
  with adm as (
    select distinct e.anon_id from public.events e join public.admins a on a.user_id = e.user_id
  ),
  who as (select * from public.event_people()),
  ev as (
    select e.*, w.person, public.event_step(e.name, e.path, e.user_id) step, (e.at at time zone ist)::date d
    from public.events e join who w on w.anon_id = e.anon_id
    where (e.at at time zone ist)::date >= since and e.anon_id not in (select anon_id from adm)
      and w.person not in (select a.user_id::text from public.admins a)
  ),
  people as (
    select person,
           max(step) furthest,
           (array_agg(device order by at desc, id desc) filter (where device is not null))[1] device,
           (array_agg(props->>'src' order by at, id) filter (where name = 'page_view' and props->>'src' is not null))[1] src,
           (array_agg(name order by at desc, id desc) filter (where name not in ('page_view', 'exit_reason', 'checkout_close')))[1] last_action,
           bool_or(name = 'copy_text') copied
    from ev group by person
  ),
  day_people as (
    select d, person, max(step) furthest from ev group by d, person
  )
  select jsonb_build_object(
    'generated_at', now(),
    'days', days,
    'events', (select count(*) from ev),
    'steps', (select jsonb_agg((select count(*) from people where furthest >= k) order by k) from generate_series(0, 9) k),
    'last_action', (
      select coalesce(jsonb_agg(jsonb_build_object('name', last_action, 'people', n) order by n desc), '[]'::jsonb)
      from (select coalesce(last_action, 'page_view') last_action, count(*) n from people
            where furthest between 3 and 8 group by 1 order by 2 desc limit 12) x
    ),
    'reasons', (
      select coalesce(jsonb_agg(jsonb_build_object('reason', r, 'people', n) order by n desc), '[]'::jsonb)
      from (select props->>'r' r, count(distinct person) n from ev where name = 'exit_reason' group by 1) x
    ),
    'comments', (
      select coalesce(jsonb_agg(jsonb_build_object('at', at, 'reason', props->>'r', 'text', props->>'t') order by at desc, id desc), '[]'::jsonb)
      from (select id, at, props from ev where name = 'exit_reason' and coalesce(props->>'t', '') <> '' order by at desc, id desc limit 30) x
    ),
    'checkout', (
      select coalesce(jsonb_object_agg(name, jsonb_build_object('events', n, 'people', p)), '{}'::jsonb)
      from (select name, count(*) n, count(distinct person) p from ev
            where name in ('download_click', 'signin_gate', 'checkout_open', 'pay_start', 'pay_dismiss', 'pay_failed',
                           'pay_error', 'checkout_close', 'exit_reason', 'paid', 'upi_claim', 'pdf_download', 'copy_text')
            group by name) x
    ),
    'failures', (
      select coalesce(jsonb_agg(jsonb_build_object('reason', r, 'count', n) order by n desc), '[]'::jsonb)
      from (select coalesce(nullif(props->>'r', ''), 'Unknown') r, count(*) n from ev
            where name in ('pay_failed', 'pay_error') group by 1 order by 2 desc limit 10) x
    ),
    'editor_steps', (
      select coalesce(jsonb_agg(jsonb_build_object('step', s, 'people', n) order by n desc), '[]'::jsonb)
      from (select props->>'s' s, count(distinct person) n from ev where name = 'step_view' and props->>'s' is not null group by 1) x
    ),
    'copied_unpaid', (select count(*) from people where copied and furthest < 9),
    'devices', (
      select coalesce(jsonb_agg(jsonb_build_object('key', k, 'people', n, 'editor', e, 'download', dl, 'paid', p) order by n desc), '[]'::jsonb)
      from (select coalesce(device, 'unknown') k, count(*) n, count(*) filter (where furthest >= 3) e,
                   count(*) filter (where furthest >= 6) dl, count(*) filter (where furthest = 9) p
            from people group by 1) x
    ),
    'sources', (
      select coalesce(jsonb_agg(jsonb_build_object('key', k, 'people', n, 'editor', e, 'download', dl, 'paid', p) order by n desc), '[]'::jsonb)
      from (select coalesce(src, 'direct') k, count(*) n, count(*) filter (where furthest >= 3) e,
                   count(*) filter (where furthest >= 6) dl, count(*) filter (where furthest = 9) p
            from people group by 1 order by 2 desc limit 12) x
    ),
    'daily', (
      select jsonb_agg(jsonb_build_object(
        'day', g.d,
        'steps', (select jsonb_agg((select count(*) from day_people dp where dp.d = g.d and dp.furthest >= k) order by k)
                  from generate_series(0, 9) k)
      ) order by g.d)
      from (select gs::date d from generate_series(since, today, interval '1 day') gs) g
    )
  ) into result;
  return result;
end $$;
revoke execute on function public.admin_funnel(integer) from public, anon;
grant execute on function public.admin_funnel(integer) to authenticated;

-- Recent visitors and what they did, newest first. p_filter:
--   'checkout' clicked Download but did not pay · 'editor' opened the editor but did not pay
--   'paid' paid · '' everyone
create or replace function public.admin_journeys(p_days integer default 30, p_filter text default 'checkout', p_limit integer default 30, p_offset integer default 0)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  since timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 365));
  result jsonb;
begin
  perform public.assert_admin();
  with adm as (
    select distinct e.anon_id from public.events e join public.admins a on a.user_id = e.user_id
  ),
  who as (select * from public.event_people()),
  -- One row per person: all their browsers together (see event_people).
  people as (
    select w.person,
           (array_agg(e.anon_id order by e.at desc, e.id desc))[1] anon_id,
           array_agg(distinct e.anon_id) anon_ids,
           max(public.event_step(e.name, e.path, e.user_id)) furthest,
           min(e.at) first_at, max(e.at) last_at, count(*) n,
           (array_agg(e.user_id order by e.at desc, e.id desc) filter (where e.user_id is not null))[1] user_id,
           (array_agg(e.device order by e.at desc, e.id desc) filter (where e.device is not null))[1] device,
           (array_agg(e.props->>'src' order by e.at, e.id) filter (where e.name = 'page_view' and e.props->>'src' is not null))[1] src
    from public.events e join who w on w.anon_id = e.anon_id
    where e.at >= since and e.anon_id not in (select anon_id from adm)
      and w.person not in (select a.user_id::text from public.admins a)
    group by w.person
  ),
  picked as (
    select p.*, count(*) over () total from people p
    where case coalesce(p_filter, '')
            when 'checkout' then p.furthest between 6 and 8
            when 'editor'   then p.furthest between 3 and 8
            when 'paid'     then p.furthest = 9
            else true end
    order by p.last_at desc
    limit least(greatest(coalesce(p_limit, 30), 1), 100) offset greatest(coalesce(p_offset, 0), 0)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'anon_id', pk.anon_id,
    'browsers', cardinality(pk.anon_ids),
    'email', (select au.email from auth.users au where au.id = pk.user_id),
    'device', pk.device, 'source', coalesce(pk.src, 'direct'),
    'first_at', pk.first_at, 'last_at', pk.last_at, 'furthest', pk.furthest, 'count', pk.n, 'total', pk.total,
    'events', (
      select jsonb_agg(jsonb_build_object('name', x.name, 'at', x.at, 'path', x.path, 'props', x.props) order by x.at, x.id)
      from (select id, name, at, path, props from public.events
            where anon_id = any(pk.anon_ids) and at >= since order by at desc, id desc limit 80) x
    )
  ) order by pk.last_at desc), '[]'::jsonb)
  into result
  from picked pk;
  return result;
end $$;
revoke execute on function public.admin_journeys(integer, text, integer, integer) from public, anon;
grant execute on function public.admin_journeys(integer, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- India vs UAE: visitors, funnel and resumes per job market (PR #51 added the market).
--
-- A visitor's market is the latest one their events show: the resume's own market
-- (props.m on editor, download and payment events, and market_chosen), else the
-- market picked in that browser (props.mk), else the market of a saved document
-- the event names. Visitors with none of these are 'none' (mostly before the
-- market question existed). Resumes and payments use the market stored on the
-- document; documents saved before markets existed are India.
-- ---------------------------------------------------------------------------
create index if not exists documents_id on public.documents (id);

create or replace function public.admin_markets(p_days integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  ist   constant text := 'Asia/Kolkata';
  days  integer := least(greatest(coalesce(p_days, 30), 1), 365);
  today date := (now() at time zone 'Asia/Kolkata')::date;
  since date := today - (days - 1);
  result jsonb;
begin
  perform public.assert_admin();
  with adm as (
    select distinct e.anon_id from public.events e join public.admins a on a.user_id = e.user_id
  ),
  who as (select * from public.event_people()),
  ev as (
    select e.*, w.person, public.event_step(e.name, e.path, e.user_id) step, (e.at at time zone ist)::date d,
           coalesce(
             case when e.props->>'m' in ('in', 'ae') then e.props->>'m' end,
             case when e.props->>'mk' in ('in', 'ae') then e.props->>'mk' end,
             case when e.doc_id is not null then (
               select case when dd.data->>'market' = 'ae' then 'ae' else 'in' end
               from public.documents dd where dd.id = e.doc_id limit 1) end
           ) mk
    from public.events e join who w on w.anon_id = e.anon_id
    where (e.at at time zone ist)::date >= since and e.anon_id not in (select anon_id from adm)
      and w.person not in (select a.user_id::text from public.admins a)
  ),
  people as (
    select person, max(step) furthest,
           coalesce((array_agg(mk order by at desc, id desc) filter (where mk is not null))[1], 'none') market,
           (array_agg(device order by at desc, id desc) filter (where device is not null))[1] device,
           (array_agg(props->>'src' order by at, id) filter (where name = 'page_view' and props->>'src' is not null))[1] src
    from ev group by person
  ),
  docs as (
    select d.*, case when d.data->>'market' = 'ae' then 'ae' else 'in' end market,
           (d.created_at at time zone ist)::date cd
    from public.documents d
    where d.kind = 'resume' and d.deleted_at is null
      and d.user_id not in (select user_id from public.admins)
  ),
  pay as (
    select p.*, coalesce((select case when dd.data->>'market' = 'ae' then 'ae' else 'in' end
                          from public.documents dd where dd.id = p.doc_id and dd.user_id = p.user_id limit 1), 'in') market
    from public.payments p
    where p.status <> 'rejected' and p.product = 'resume' and (p.created_at at time zone ist)::date >= since
  ),
  finished as (
    select distinct doc_id from ev where name = 'resume_complete' and doc_id is not null
  )
  select jsonb_build_object(
    'generated_at', now(),
    'days', days,
    'markets', (
      select jsonb_agg(jsonb_build_object(
        'key', m,
        'steps', (select jsonb_agg((select count(*) from people p where p.market = m and p.furthest >= k) order by k) from generate_series(0, 9) k),
        'resumes', (select count(*) from docs where market = m),
        'resumes_period', (select count(*) from docs where market = m and cd >= since),
        'finished_period', (select count(*) from docs where market = m and id in (select doc_id from finished)),
        'unlocked', (select count(*) from docs where market = m and unlock is not null),
        'payments', (select count(*) from pay where market = m),
        'revenue_paise', (select coalesce(sum(amount_paise), 0) from pay where market = m),
        'devices', (
          select coalesce(jsonb_agg(jsonb_build_object('key', k, 'people', n) order by n desc), '[]'::jsonb)
          from (select coalesce(device, 'unknown') k, count(*) n from people where market = m group by 1) x),
        'sources', (
          select coalesce(jsonb_agg(jsonb_build_object('key', k, 'people', n, 'editor', e, 'download', dl, 'paid', pd) order by n desc), '[]'::jsonb)
          from (select coalesce(src, 'direct') k, count(*) n, count(*) filter (where furthest >= 3) e,
                       count(*) filter (where furthest >= 6) dl, count(*) filter (where furthest = 9) pd
                from people where market = m group by 1 order by 2 desc limit 8) x)
      ) order by array_position(array['ae', 'in', 'none'], m))
      from unnest(array['ae', 'in', 'none']) m
    ),
    'chosen', (
      select coalesce(jsonb_agg(jsonb_build_object('market', m, 'via', v, 'people', n) order by n desc), '[]'::jsonb)
      from (select props->>'m' m, coalesce(props->>'via', '') v, count(distinct person) n
            from ev where name = 'market_chosen' and props->>'m' in ('in', 'ae') group by 1, 2) x
    ),
    'daily', (
      select jsonb_agg(jsonb_build_object(
        'day', g.d,
        'ae_visitors', (select count(distinct ev.person) from ev join people p using (person) where ev.d = g.d and p.market = 'ae'),
        'in_visitors', (select count(distinct ev.person) from ev join people p using (person) where ev.d = g.d and p.market = 'in'),
        'ae_resumes', (select count(*) from docs where market = 'ae' and cd = g.d),
        'in_resumes', (select count(*) from docs where market = 'in' and cd = g.d)
      ) order by g.d)
      from (select gs::date d from generate_series(since, today, interval '1 day') gs) g
    ),
    'recent_ae', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', x.id, 'title', x.title, 'email', (select au.email from auth.users au where au.id = x.user_id),
        'phones', public.user_phones(x.user_id),
        'name', x.data->'contact'->>'name', 'nationality', x.data->'contact'->>'nationality', 'visa', x.data->'contact'->>'visa',
        'created_at', x.created_at, 'updated_at', x.updated_at, 'paid', x.unlock is not null,
        'finished', x.id in (select doc_id from finished)
      ) order by x.updated_at desc), '[]'::jsonb)
      from (select * from docs where market = 'ae' order by updated_at desc limit 30) x
    )
  ) into result;
  return result;
end $$;
revoke execute on function public.admin_markets(integer) from public, anon;
grant execute on function public.admin_markets(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- ATS score checker: uploads on /ats-check (and the home page), the ₹299 unlock,
-- and use of the ATS report inside the editor. A check's id is also the id of
-- the resume it becomes once paid, so payments and editor events join on doc_id.
-- ---------------------------------------------------------------------------
create or replace function public.admin_ats(p_days integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  ist   constant text := 'Asia/Kolkata';
  days  integer := least(greatest(coalesce(p_days, 30), 1), 365);
  today date := (now() at time zone 'Asia/Kolkata')::date;
  since date := today - (days - 1);
  result jsonb;
begin
  perform public.assert_admin();
  with adm as (
    select distinct e.anon_id from public.events e join public.admins a on a.user_id = e.user_id
  ),
  who as (select * from public.event_people()),
  ev as (
    select e.*, w.person, (e.at at time zone ist)::date d
    from public.events e join who w on w.anon_id = e.anon_id
    where (e.at at time zone ist)::date >= since and e.anon_id not in (select anon_id from adm)
      and w.person not in (select a.user_id::text from public.admins a)
  ),
  ups as (
    select * from ev where name = 'ats_check_upload'
  ),
  checks as (
    select distinct doc_id from ups where doc_id is not null
  ),
  -- Checker events: on the check pages, or naming a check, or marked via ats_check.
  ck as (
    select * from ev
    where props->>'via' = 'ats_check' or doc_id in (select doc_id from checks)
       or name in ('ats_check_upload', 'ats_check_view', 'ats_check_unlock', 'ats_check_failed', 'ats_check_edit')
  ),
  pay as (
    select p.* from public.payments p
    where p.status <> 'rejected' and p.doc_id in (select doc_id from checks)
      and (p.created_at at time zone ist)::date >= since
  ),
  people as (
    select (select count(distinct person) from ev where name = 'page_view' and path like '/ats-check%') visited,
           count(distinct person) filter (where name in ('ats_check_upload', 'ats_check_failed')) tried,
           count(distinct person) filter (where name = 'ats_check_upload') uploaded,
           count(distinct person) filter (where name = 'ats_check_view') viewed,
           count(distinct person) filter (where name = 'ats_check_unlock') unlock,
           count(distinct person) filter (where name = 'signin_gate') gate,
           count(distinct person) filter (where name = 'checkout_open') price,
           count(distinct person) filter (where name = 'pay_start') pay_start,
           count(distinct person) filter (where name in ('paid', 'upi_claim')) paid,
           count(distinct person) filter (where name = 'ats_check_edit' or (name = 'editor_open' and doc_id in (select doc_id from checks))) edited,
           count(distinct person) filter (where name = 'pdf_download') downloaded
    from ck
  )
  select jsonb_build_object(
    'generated_at', now(),
    'days', days,
    'funnel', (select to_jsonb(people) from people),
    'uploads', (select count(*) from ups),
    'failed', (select count(*) from ev where name = 'ats_check_failed'),
    'failures', (
      select coalesce(jsonb_agg(jsonb_build_object('reason', r, 'count', n) order by n desc), '[]'::jsonb)
      from (select coalesce(nullif(props->>'r', ''), 'Unknown') r, count(*) n from ev where name = 'ats_check_failed' group by 1 order by 2 desc limit 8) x
    ),
    'with_jd', (select count(*) from ups where props->>'jd' = 'true'),
    'from_home', (select count(*) from ups where path = '/'),
    'avg_score', (select round(avg((props->>'score')::numeric)) from ups where props->>'score' ~ '^\d{1,3}$'),
    'avg_issues', (select round(avg((props->>'issues')::numeric), 1) from ev where name = 'ats_check_view' and props->>'issues' ~ '^\d{1,3}$'),
    'scores', (
      select jsonb_agg(jsonb_build_object('band', b.label, 'count',
        (select count(*) from ups where props->>'score' ~ '^\d{1,3}$' and (props->>'score')::int between b.lo and b.hi)) order by b.lo)
      from (values ('0–39', 0, 39), ('40–59', 40, 59), ('60–74', 60, 74), ('75–89', 75, 89), ('90–100', 90, 100)) b(label, lo, hi)
    ),
    'types', (
      select coalesce(jsonb_agg(jsonb_build_object('key', k, 'count', n) order by n desc), '[]'::jsonb)
      from (select coalesce(nullif(props->>'type', ''), 'unknown') k, count(*) n from ups group by 1) x
    ),
    'payments', (select count(*) from pay),
    'revenue_paise', (select coalesce(sum(amount_paise), 0) from pay),
    'dismissed', (select count(distinct person) from ck where name = 'pay_dismiss'),
    'pay_failed', (select count(*) from ck where name in ('pay_failed', 'pay_error')),
    'reasons', (
      select coalesce(jsonb_agg(jsonb_build_object('reason', r, 'people', n) order by n desc), '[]'::jsonb)
      from (select props->>'r' r, count(distinct person) n from ck where name = 'exit_reason' group by 1) x
    ),
    'devices', (
      select coalesce(jsonb_agg(jsonb_build_object('key', k, 'people', n) order by n desc), '[]'::jsonb)
      from (select coalesce(device, 'unknown') k, count(distinct person) n from ups group by 1) x
    ),
    'editor', jsonb_build_object(
      'opened_report', (select count(distinct person) from ev where name = 'ats_panel_open'),
      'opens', (select count(*) from ev where name = 'ats_panel_open'),
      'editor_people', (select count(distinct person) from ev where name = 'editor_open'),
      'jd_added', (select count(distinct person) from ev where name = 'ats_jd_added'),
      'fix_clicks', (select count(*) from ev where name = 'ats_fix_click'),
      'avg_open_score', (select round(avg((props->>'ats')::numeric)) from ev where name = 'editor_open' and props->>'ats' ~ '^\d{1,3}$'),
      'avg_download_score', (select round(avg((props->>'ats')::numeric)) from ev where name = 'download_click' and props->>'ats' ~ '^\d{1,3}$'),
      'fix_sections', (
        select coalesce(jsonb_agg(jsonb_build_object('key', k, 'count', n) order by n desc), '[]'::jsonb)
        from (select coalesce(props->>'s', 'other') k, count(*) n from ev where name = 'ats_fix_click' group by 1) x
      )
    ),
    'daily', (
      select jsonb_agg(jsonb_build_object(
        'day', g.d,
        'uploads', (select count(*) from ups where ups.d = g.d),
        'paid', (select count(*) from pay where (pay.created_at at time zone ist)::date = g.d)
      ) order by g.d)
      from (select gs::date d from generate_series(since, today, interval '1 day') gs) g
    )
  ) into result;
  return result;
end $$;
revoke execute on function public.admin_ats(integer) from public, anon;
grant execute on function public.admin_ats(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Landing page proof: a "resumes finished" counter and customer reviews.
-- ---------------------------------------------------------------------------

-- How many different resumes reached "finished" (all time the events table keeps).
-- Public, and only a count: no names or contents.
create or replace function public.public_stats() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('resumes', (select count(distinct doc_id) from public.events where name = 'resume_complete' and doc_id is not null));
$$;
revoke execute on function public.public_stats() from public;
grant execute on function public.public_stats() to anon, authenticated;

-- Reviews customers write after downloading. Shown on the landing page only when the
-- customer agreed to be quoted AND an admin approved it. Only first name, role and city
-- are ever shown; the account stays private.
create table if not exists public.testimonials (
  id          bigint generated always as identity primary key,
  user_id     uuid        references auth.users (id) on delete cascade,
  doc_id      uuid,
  rating      smallint    not null check (rating between 1 and 5),
  body        text        not null check (char_length(body) between 1 and 600),
  first_name  text        check (char_length(first_name) <= 40),
  role        text        check (char_length(role) <= 80),
  city        text        check (char_length(city) <= 60),
  consent     boolean     not null default false,
  status      text        not null default 'pending' check (status in ('pending', 'approved', 'hidden')),
  created_at  timestamptz not null default now()
);
alter table public.testimonials enable row level security;
-- No policies: written by submit_testimonial, read by public_testimonials / admin_testimonials.

create or replace function public.submit_testimonial(p_doc uuid, p_rating integer, p_body text, p_first_name text, p_role text, p_city text, p_consent boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  -- One review per resume, and at most 5 a day per account.
  if exists (select 1 from public.testimonials where user_id = auth.uid() and doc_id is not distinct from p_doc)
     or (select count(*) from public.testimonials where user_id = auth.uid() and created_at > now() - interval '1 day') >= 5 then
    return;
  end if;
  insert into public.testimonials (user_id, doc_id, rating, body, first_name, role, city, consent)
  values (auth.uid(), p_doc, least(5, greatest(1, p_rating)), left(trim(p_body), 600),
          nullif(left(trim(split_part(coalesce(p_first_name, ''), ' ', 1)), 40), ''),
          nullif(left(trim(coalesce(p_role, '')), 80), ''), nullif(left(trim(coalesce(p_city, '')), 60), ''),
          coalesce(p_consent, false));
end $$;
revoke execute on function public.submit_testimonial(uuid, integer, text, text, text, text, boolean) from public, anon;
grant execute on function public.submit_testimonial(uuid, integer, text, text, text, text, boolean) to authenticated;

create or replace function public.public_testimonials() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('rating', rating, 'body', body, 'name', first_name, 'role', role, 'city', city) order by created_at desc), '[]'::jsonb)
  from (select * from public.testimonials where status = 'approved' and consent order by created_at desc limit 12) t;
$$;
revoke execute on function public.public_testimonials() from public;
grant execute on function public.public_testimonials() to anon, authenticated;

create or replace function public.admin_testimonials() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', t.id, 'rating', t.rating, 'body', t.body, 'name', t.first_name, 'role', t.role, 'city', t.city,
      'consent', t.consent, 'status', t.status, 'created_at', t.created_at, 'email', u.email
    ) order by t.created_at desc), '[]'::jsonb)
    from public.testimonials t left join auth.users u on u.id = t.user_id
  );
end $$;
revoke execute on function public.admin_testimonials() from public, anon;
grant execute on function public.admin_testimonials() to authenticated;

create or replace function public.admin_set_testimonial(p_id bigint, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  if p_status not in ('pending', 'approved', 'hidden') then
    raise exception 'bad status' using errcode = '22023';
  end if;
  update public.testimonials set status = p_status where id = p_id;
end $$;
revoke execute on function public.admin_set_testimonial(bigint, text) from public, anon;
grant execute on function public.admin_set_testimonial(bigint, text) to authenticated;
