import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleAi } from '../server/ai';
import { toResume } from '../server/importCv';

const env = { ANTHROPIC_API_KEY: 'sk-test', SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: 'anon', AI_DAILY_LIMIT: '5' };
const CV = 'Rahul Menon\nrahul@example.com | +91 98765 43210\nExperience\nSales Executive, Acme Ltd, Kochi, 2020 - Present\n- Handled key accounts';
const req = (text: string) =>
  new Request('http://x/api/ai', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer jwt' },
    body: JSON.stringify({ kind: 'import', context: { text } }),
  });

const reply = {
  contact: { name: 'Rahul Menon', title: 'Sales Executive', email: 'rahul@example.com', phone: '+91 98765 43210', phone2: '', location: 'Kochi', linkedin: '', website: '' },
  summary: 'Sales executive in Kochi.',
  experience: [
    { role: 'Sales Executive', company: 'Acme Ltd', location: 'Kochi', start: '2020', end: 'Present', bullets: '• Handle key accounts\n\n- Grow repeat orders' },
    { role: '', company: '', location: '', start: '', end: '', bullets: '' },
  ],
  education: [],
  skills: 'B2B sales, CRM',
  projects: [],
  certifications: '',
  languages: 'English, Malayalam',
  awards: '',
  volunteering: [],
  interests: '',
  custom: [{ title: 'Extra', body: '' }],
};

function fake(out: object) {
  const create = vi.fn(async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(out) }] }));
  return { client: { beta: { messages: { create } } } as any, create };
}
const credits = (left: number) => vi.stubGlobal('fetch', vi.fn(async () => Response.json(left)));

afterEach(() => vi.unstubAllGlobals());

describe('Import my CV', () => {
  it('maps CV text into resume fields with the cheap model and counts one AI use', async () => {
    credits(4);
    const { client, create } = fake(reply);
    const res = await handleAi(req(CV), env, client);
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.remaining).toBe(4);
    expect(body.resume.contact.name).toBe('Rahul Menon');
    expect(body.resume.experience).toHaveLength(1);
    expect(body.resume.experience[0].bullets).toBe('Handle key accounts\nGrow repeat orders');
    expect(body.resume.custom).toEqual([]);
    const args = (create.mock.calls[0] as any[])[0];
    expect(args.model).toBe('claude-haiku-5-5');
    expect(args.fallbacks).toBeUndefined();
    expect(args.messages[0].content).toContain('Rahul Menon');
    expect(args.output_config.format.type).toBe('json_schema');
  });

  it('respects the daily limit and rejects empty or huge text before calling Claude', async () => {
    credits(-1);
    const { client, create } = fake(reply);
    expect((await handleAi(req(CV), env, client)).status).toBe(429);
    expect((await handleAi(req('too short'), env, client)).status).toBe(400);
    expect((await handleAi(req('x'.repeat(30_000)), env, client)).status).toBe(413);
    expect(create).not.toHaveBeenCalled();
  });

  it('uses AI_IMPORT_MODEL when set, with server-side fallback for non-Haiku models', async () => {
    credits(2);
    const { client, create } = fake(reply);
    await handleAi(req(CV), { ...env, AI_IMPORT_MODEL: 'claude-opus-5-5' }, client);
    const args = (create.mock.calls[0] as any[])[0];
    expect(args.model).toBe('claude-opus-5-5');
    expect(args.fallbacks).toBe('default');
  });

  it('cleans model output into a valid resume', () => {
    const r = toResume({ ...reply, template: 'nope', certifications: '- AWS\n\n• PMP' });
    expect(r.template).toBe('modern');
    expect(r.certifications).toBe('AWS\nPMP');
  });
});
