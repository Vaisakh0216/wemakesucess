/**
 * Resume sheet styles. Shared by the live preview and the server-side PDF render,
 * so the downloaded PDF matches the preview exactly.
 * ATS rules for every template: real text in reading order, standard headings,
 * no tables, no text in images, no text in page headers or footers. Two-column
 * templates put the main column first and the sidebar after it in the HTML.
 */
export const RESUME_CSS = `.sheet{width:794px;min-height:1123px;background:#fff;color:#1b1b1b;padding:53px 57px;position:relative;transform-origin:top left}
.r{--rc:#1f3a68;font-size:calc(10.5pt*var(--fs,1));line-height:1.38}
.r.f-sans{font-family:"Source Sans 3",Arial,sans-serif}
.r.f-serif{font-family:"Source Serif 4",Georgia,"Times New Roman",serif}
.r.f-plex{font-family:"IBM Plex Sans",Helvetica,Arial,sans-serif}
.r h1{margin:0;font-size:calc(24pt*var(--fs,1));line-height:1.1;font-weight:700}
.r .headline{margin:3px 0 0;font-size:calc(11.5pt*var(--fs,1));font-weight:600}
.r .contact{margin:6px 0 0;font-size:calc(9.5pt*var(--fs,1));color:#333}
.r .contact .sep{color:#999;padding:0 6px}
.r section{margin-top:calc(14px*var(--sp,1))}
.r h2{margin:0 0 calc(6px*var(--sp,1));font-size:calc(11pt*var(--fs,1));font-weight:700;text-transform:uppercase;letter-spacing:.06em;break-after:avoid}
.r p{margin:0}
.r .item{margin-top:calc(8px*var(--sp,1));break-inside:avoid}
.r .item:first-of-type{margin-top:0}
.r .row{display:flex;justify-content:space-between;gap:12px;align-items:baseline}
.r .row .when{white-space:nowrap;font-size:calc(9.5pt*var(--fs,1));color:#444}
.r .role{font-weight:700}
.r .org{font-style:normal}
.r ul{margin:4px 0 0;padding-left:16px}
.r li{margin:1px 0}
.r .skills{margin:0}

/* Classic: centred header, black rules */
.r.t-classic header{text-align:center}
.r.t-classic h1{text-transform:uppercase;letter-spacing:.08em;font-size:calc(21pt*var(--fs,1))}
.r.t-classic .headline{font-weight:400;font-style:italic}
.r.t-classic h2{border-bottom:1px solid #222;padding-bottom:2px;letter-spacing:.08em}
/* Modern: accent name and headings */
.r.t-modern h1{color:var(--rc);font-size:calc(26pt*var(--fs,1));letter-spacing:-.01em}
.r.t-modern .headline{color:#333}
.r.t-modern h2{color:var(--rc);font-size:calc(10.5pt*var(--fs,1));letter-spacing:.1em;display:flex;align-items:center;gap:10px}
.r.t-modern h2::after{content:"";flex:1;height:1px;background:color-mix(in srgb,var(--rc) 35%,#fff)}
.r.t-modern .org{color:var(--rc)}
/* Compact: dense, one-page friendly */
.r.t-compact{font-size:calc(9.75pt*var(--fs,1));line-height:1.3}
.r.t-compact h1{font-size:calc(19pt*var(--fs,1))}
.r.t-compact header{border-bottom:2px solid var(--rc);padding-bottom:8px}
.r.t-compact section{margin-top:calc(10px*var(--sp,1))}
.r.t-compact h2{font-size:calc(9.75pt*var(--fs,1));color:var(--rc);margin-bottom:calc(3px*var(--sp,1))}
.r.t-compact .item{margin-top:calc(5px*var(--sp,1))}
.r.t-compact .row{justify-content:flex-start}
.r.t-compact .row .when{margin-left:auto}
/* Executive: double rule, serif feel */
.r.t-executive h1{font-size:calc(25pt*var(--fs,1));font-weight:600;letter-spacing:.01em}
.r.t-executive .headline{text-transform:uppercase;letter-spacing:.06em;font-size:calc(9.5pt*var(--fs,1));color:var(--rc)}
.r.t-executive header{border-bottom:3px double #333;padding-bottom:10px}
.r.t-executive h2{text-transform:none;letter-spacing:0;font-size:calc(13pt*var(--fs,1));font-weight:600;color:var(--rc)}
.r.t-executive .org{font-style:italic}

/* Optional photo: sits beside the name; ATS ignore images, the text order is unchanged. */
.r header{display:flex;gap:16px;align-items:center}
.r header .hd{flex:1;min-width:0}
.r .photo{width:84px;height:84px;border-radius:50%;object-fit:cover;flex:none}
.r.t-classic header{justify-content:center}
.r.t-classic header .hd{flex:0 1 auto}
/* ---- Shared pieces for the newer templates ---- */
.r{-webkit-print-color-adjust:exact;print-color-adjust:exact}
/* Contact icons are CSS masks: decoration only, never part of the text layer. */
.r.x-icons .contact .sep{display:none}
.r.x-icons .contact{display:flex;flex-wrap:wrap;gap:4px 18px}
.r.x-icons .ci{display:inline-flex;align-items:center;gap:6px;min-width:0;overflow-wrap:anywhere}
.r.x-icons .ci::before{content:"";flex:none;width:1.05em;height:1.05em;background:var(--ic,var(--rc));-webkit-mask:var(--i) center/contain no-repeat;mask:var(--i) center/contain no-repeat}
.r .ci-email{--i:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='3' y='5' width='18' height='14' rx='2'/%3E%3Cpath d='m3.5 7 8.5 6 8.5-6'/%3E%3C/svg%3E")}
.r .ci-phone{--i:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2'/%3E%3C/svg%3E")}
.r .ci-location{--i:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z'/%3E%3Ccircle cx='12' cy='10' r='2.5'/%3E%3C/svg%3E")}
.r .ci-linkedin{--i:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='3' y='4' width='18' height='16' rx='2'/%3E%3Ccircle cx='9' cy='10' r='2'/%3E%3Cpath d='M5.8 16.5c.6-1.6 1.8-2.5 3.2-2.5s2.6.9 3.2 2.5M14.5 9.5h4M14.5 13h4'/%3E%3C/svg%3E")}
.r .ci-website{--i:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='12' cy='12' r='9'/%3E%3Cpath d='M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z'/%3E%3C/svg%3E")}
/* Tags: one list item per skill, so text extraction keeps them as separate words. */
.r .tags{list-style:none;margin:2px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:5px 5px}
.r .tags li{margin:0;padding:2px 9px;border-radius:4px;background:color-mix(in srgb,var(--rc) 12%,#fff);color:color-mix(in srgb,var(--rc) 80%,#000);font-size:calc(9pt*var(--fs,1));line-height:1.45;break-inside:avoid}
/* Two columns: main then sidebar in the HTML; the order is the reading order. */
.r .columns{display:flex;gap:26px;align-items:flex-start}
.r .columns .main{flex:1.7 1 0;min-width:0}
.r .columns .side{flex:1 1 0;min-width:0}
.r .columns .main>section:first-child,.r .columns .side>section:first-child{margin-top:0}
.r .columns>.main:only-child{flex:1}
.r .side .row{flex-direction:column;gap:0}
.r .side ul:not(.tags){padding-left:14px}
.r.x-cols>section+.columns,.r.x-cols>header+.columns{margin-top:calc(16px*var(--sp,1))}
/* Header bands reach the page edges with negative margins: --my and --mx are the page margins. */

/* Horizon: deep header band with a gold highlight, contact strip, two columns, dark tags */
.r.t-horizon{--band:color-mix(in srgb,var(--rc) 45%,#0e1726);--hl:#e3ae3b;--ic:var(--hl)}
.r.t-horizon header{display:grid;grid-template-columns:1fr auto;gap:0 22px;align-items:center;background:var(--band);color:#fff;margin:calc(-1*var(--my,14mm)) calc(-1*var(--mx,15mm)) 0;padding:calc(var(--my,14mm)*.8 + 4px) var(--mx,15mm) 0}
.r.t-horizon header .hd{display:contents}
.r.t-horizon h1{grid-column:1;align-self:end;color:#fff;font-size:calc(27pt*var(--fs,1));font-weight:600;letter-spacing:.005em}
.r.t-horizon .headline{grid-column:1;align-self:start;color:var(--hl);font-size:calc(12.5pt*var(--fs,1));font-weight:600;margin-top:4px}
.r.t-horizon .photo{grid-column:2;grid-row:1/span 2;width:104px;height:104px;border:3px solid var(--hl)}
.r.t-horizon .contact{grid-column:1/-1;margin:18px calc(-1*var(--mx,15mm)) 0;padding:11px var(--mx,15mm);background:color-mix(in srgb,var(--band) 72%,#000);color:#e8ecf2;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 24px}
.r.t-horizon section{margin-top:calc(16px*var(--sp,1))}
.r.t-horizon h2{display:inline-block;color:var(--band);font-size:calc(11.5pt*var(--fs,1));letter-spacing:.07em;border-bottom:2.5px solid var(--hl);padding:0 34px 3px 0;margin-bottom:calc(9px*var(--sp,1))}
.r.t-horizon .role{font-size:calc(11pt*var(--fs,1))}
.r.t-horizon .org{color:var(--band);font-weight:600}
.r.t-horizon .when{color:#8a6a1f}
.r.t-horizon li::marker{color:var(--hl)}
.r.t-horizon .tags li{background:var(--band);color:#fff;border-radius:3px;padding:3px 10px}

/* Atlas: tinted sidebar on the left, rounded photo, accent name */
.r.t-atlas{--tint:color-mix(in srgb,var(--rc) 9%,#fff)}
.r.t-atlas header{padding-bottom:14px;border-bottom:1px solid color-mix(in srgb,var(--rc) 25%,#fff);gap:20px}
.r.t-atlas h1{color:var(--rc);font-size:calc(27pt*var(--fs,1));letter-spacing:-.01em}
.r.t-atlas .headline{color:#3a3a3a;font-weight:500;font-size:calc(12pt*var(--fs,1))}
.r.t-atlas .contact{margin-top:9px;color:#333}
.r.t-atlas .photo{border-radius:14px;width:92px;height:92px}
.r.t-atlas h2{color:var(--rc);font-size:calc(10pt*var(--fs,1));letter-spacing:.09em}
.r.t-atlas .columns{gap:24px}
.r.t-atlas .columns .side{order:-1;flex:0 0 31%;background:var(--tint);border-radius:10px;padding:16px 14px;box-decoration-break:clone;-webkit-box-decoration-break:clone}
.r.t-atlas .side section{margin-top:calc(16px*var(--sp,1))}
.r.t-atlas .tags li{background:#fff;border:1px solid color-mix(in srgb,var(--rc) 30%,#fff)}
.r.t-atlas .org{color:var(--rc)}
.r.t-atlas .main .item{padding-bottom:calc(2px*var(--sp,1))}

/* Metro: colour band header, timeline rail beside each entry, one column */
.r.t-metro{--ic:#fff}
.r.t-metro header{background:var(--rc);color:#fff;margin:calc(-1*var(--my,14mm)) calc(-1*var(--mx,15mm)) 0;padding:calc(var(--my,14mm)*.8 + 2px) var(--mx,15mm) 20px;gap:22px}
.r.t-metro h1{color:#fff;font-size:calc(28pt*var(--fs,1));font-weight:700;letter-spacing:-.01em}
.r.t-metro .headline{color:color-mix(in srgb,#fff 85%,var(--rc));text-transform:uppercase;letter-spacing:.09em;font-size:calc(10.5pt*var(--fs,1))}
.r.t-metro .contact{margin-top:12px;color:#fff}
.r.t-metro .photo{width:96px;height:96px;border:3px solid #fff}
.r.t-metro section{margin-top:calc(17px*var(--sp,1))}
.r.t-metro h2{display:flex;align-items:center;gap:9px;color:var(--rc);font-size:calc(11pt*var(--fs,1));letter-spacing:.1em}
.r.t-metro h2::before{content:"";width:11px;height:11px;border-radius:3px;background:var(--rc);flex:none}
.r.t-metro .item{position:relative;padding-left:18px;border-left:2px solid color-mix(in srgb,var(--rc) 22%,#fff);margin-left:4px;padding-bottom:2px}
.r.t-metro .item::before{content:"";position:absolute;left:-6px;top:4px;width:10px;height:10px;border-radius:50%;background:#fff;border:2px solid var(--rc);box-sizing:border-box}
.r.t-metro .item+.item{margin-top:0;padding-top:calc(8px*var(--sp,1))}
.r.t-metro .item+.item::before{top:calc(4px + 8px*var(--sp,1))}
.r.t-metro .org{color:var(--rc);font-weight:600}
.r.t-metro .when{color:var(--rc)}

/* Summit: centred serif header, ruled, sidebar on the right with a hairline */
.r.t-summit header{flex-direction:column;text-align:center;gap:10px;padding-bottom:14px;border-bottom:2px solid var(--rc)}
.r.t-summit header .hd{flex:none;width:100%}
.r.t-summit h1{font-size:calc(27pt*var(--fs,1));font-weight:600;letter-spacing:.02em}
.r.t-summit .headline{color:var(--rc);text-transform:uppercase;letter-spacing:.08em;font-size:calc(9.5pt*var(--fs,1));font-weight:600;margin-top:6px}
.r.t-summit .contact{justify-content:center;margin-top:10px}
.r.t-summit .photo{width:88px;height:88px}
.r.t-summit h2{text-transform:none;letter-spacing:.01em;font-size:calc(13pt*var(--fs,1));font-weight:600;color:var(--rc);border-bottom:1px dotted color-mix(in srgb,var(--rc) 55%,#fff);padding-bottom:3px}
.r.t-summit .columns .side{border-left:1px solid #d9dce2;padding-left:20px}
.r.t-summit .org{font-style:italic}
.r.t-summit .tags li{background:none;border:1px solid color-mix(in srgb,var(--rc) 55%,#fff);color:var(--rc);border-radius:999px;padding:1px 9px}

/* Crisp: bold name, tinted contact strip, accent bars on headings */
.r.t-crisp header{display:grid;grid-template-columns:1fr auto;gap:0 20px;align-items:end}
.r.t-crisp header .hd{display:contents}
.r.t-crisp h1{grid-column:1;font-size:calc(31pt*var(--fs,1));font-weight:700;letter-spacing:-.02em;color:#141414}
.r.t-crisp .headline{grid-column:1;color:var(--rc);font-size:calc(13pt*var(--fs,1));font-weight:600;margin-top:4px}
.r.t-crisp .photo{grid-column:2;grid-row:1/span 2;width:86px;height:86px;border-radius:12px}
.r.t-crisp .contact{grid-column:1/-1;margin-top:12px;padding:8px 12px;border-radius:6px;background:color-mix(in srgb,var(--rc) 9%,#fff);color:#222}
.r.t-crisp section{margin-top:calc(16px*var(--sp,1))}
.r.t-crisp h2{border-left:4px solid var(--rc);padding-left:9px;font-size:calc(11pt*var(--fs,1));letter-spacing:.09em;line-height:1.25}
.r.t-crisp .when{color:var(--rc);font-weight:600}
.r.t-crisp li::marker{color:var(--rc)}

/* Cover letter: same header as the resume, then a plain business letter. */
.r.cover .letter{margin-top:calc(26px*var(--sp,1));font-size:calc(11pt*var(--fs,1));line-height:1.5}
.r.cover .letter p{margin:0 0 12px}
.r.cover .letter .date{margin-bottom:16px}
.r.cover .letter .to{margin-bottom:16px}
.r.cover .letter .closing{margin-top:20px;margin-bottom:28px}
.r.cover .letter .signature{font-weight:600}
@media print{
  @page{size:A4;margin:0}
  html,body{margin:0;background:#fff}
  .sheet{box-shadow:none;padding:0;width:auto;min-height:0;transform:none}
}
`;
