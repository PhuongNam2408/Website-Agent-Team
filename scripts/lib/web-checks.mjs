// Checks that a rubric can call. Each one returns { ok, reason, image? },
// or calls blocked() when it cannot be judged at all.
import { join } from 'node:path';

const blocked = (reason) => { throw Object.assign(new Error(reason), { blocked: true }); };
const byName = (name) => `[name="${name}"]`;
const firstLine = (e) => e.message.split('\n')[0].replace(/^Error: /, '').replace(/\.$/, '');

async function adminList(c, withPassword = true) {
  const headers = withPassword ? { authorization: 'Basic ' + Buffer.from('admin:' + c.adminPassword).toString('base64') } : {};
  const r = await fetch(c.site.url + c.contract.admin.list.split(' ')[1], { headers });
  return { status: r.status, text: await r.text() };
}

// Date fields use "today+N" in the contract, so an example never ends up in the past.
export function resolveExample(value, now = new Date()) {
  const m = /^today([+-]\d+)$/.exec(value);
  if (!m) return value;
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + Number(m[1]));
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-');
}

async function fill(page, field, raw) {
  const value = resolveExample(raw);
  // Browsers ignore pasted text in date and time inputs, so those are set directly.
  const isPicker = !field.options && await page.evaluate(`['date','time'].includes(document.querySelector(${JSON.stringify(byName(field.name))})?.type)`);
  if (!field.options && !isPicker) return page.type(byName(field.name), value);
  return page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(byName(field.name))});if(!e)throw new Error('Field not found: ${field.name}');e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));if(e.value!==${JSON.stringify(value)})throw new Error('${field.name} does not accept ${value}')})()`);
}

const VISIBLE = `(e)=>!!e&&!e.hidden&&e.getClientRects().length>0`;

export const CHECKS = {
  async 'home-returns-200'(c) {
    const r = await fetch(c.site.url);
    return { ok: r.status === 200, reason: `The home page returned ${r.status}.` };
  },

  async 'no-console-errors'(c) {
    const p = await c.open();
    return { ok: p.errors.length === 0, reason: p.errors.length ? `${p.errors.length} error(s): ${p.errors[0]}` : 'No errors.' };
  },

  async 'matches-contract'(c) {
    const p = await c.open();
    const found = await p.evaluate(`[...document.querySelectorAll('form [name]')].map(e=>e.name)`);
    const wanted = c.contract.form.fields.map((f) => f.name);
    const missing = wanted.filter((x) => !found.includes(x)), extra = found.filter((x) => !wanted.includes(x));
    const problem = [missing.length && `is missing ${missing.join(', ')}`, extra.length && `has unexpected ${extra.join(', ')}`].filter(Boolean).join(' and ');
    return { ok: !problem, reason: problem ? `The form ${problem}.` : `All ${wanted.length} field names match.` };
  },

  async 'submit-form'(c) {
    const p = await c.open();
    const { fields } = c.contract.form;
    // A unique name per run, so the row we find is certainly the one we just sent.
    const name = `${fields[0].example} ${c.runId}`;
    try {
      for (const f of fields) await fill(p, f, f === fields[0] ? name : f.example);
      await p.screenshot(join(c.out, 'form-filled.png'));
      await p.click('form [type=submit]');
    } catch (e) {
      await p.screenshot(join(c.out, 'form-result.png'));
      return { ok: false, reason: `Could not fill in or submit the form. ${firstLine(e)}.`, image: 'form-result.png' };
    }
    const shown = await p.waitFor(`(${VISIBLE})(document.querySelector('[data-result="success"]'))`);
    await p.screenshot(join(c.out, 'form-result.png'));
    const saved = (await adminList(c)).text.includes(name);
    if (saved) c.submitted = name;
    const reason = shown && saved ? 'The page confirmed it and the list contains the row just sent.'
      : shown ? 'The page said it worked, but the list does not contain the row.'
      : saved ? 'The data was saved, but the page showed no confirmation.' : 'No confirmation, and nothing was saved.';
    return { ok: shown && saved, reason, image: 'form-result.png' };
  },

  async 'rejects-bad-input'(c) {
    const p = await c.open();
    const { fields } = c.contract.form;
    const bad = fields.find((f) => f.bad_example);
    if (!bad) blocked('The contract has no bad_example to try.');
    const before = (await adminList(c)).text;
    try {
      for (const f of fields) await fill(p, f, f === bad ? f.bad_example : f.example);
      await p.click('form [type=submit]');
    } catch (e) { return { ok: false, reason: `Could not run this check. ${firstLine(e)}.` }; }
    const told = await p.waitFor(`[...document.querySelectorAll('.error')].some(e=>e.textContent.trim()&&(${VISIBLE})(e))`, 3000);
    await p.screenshot(join(c.out, 'form-bad-input.png'));
    const saved = (await adminList(c)).text !== before;
    return { ok: told && !saved, reason: saved ? 'Bad input was saved anyway.' : told ? 'Rejected, with an error message.' : 'Rejected, but no error message was shown.', image: 'form-bad-input.png' };
  },

  async 'keeps-data'(c) {
    if (!c.submitted) blocked('No submission went through, so there is nothing to look for.');
    await c.restart();
    const kept = (await adminList(c)).text.includes(c.submitted);
    return { ok: kept, reason: kept ? 'The row is still there after a server restart.' : 'The data was lost after a restart.' };
  },

  async 'admin-is-locked'(c) {
    const { status, text } = await adminList(c, false);
    return { ok: [401, 403].includes(status) && !(c.submitted && text.includes(c.submitted)), reason: `Without a password the list returns ${status}.` };
  },

  async 'fits-phone'(c, item) {
    const p = await c.open(item.width);
    const m = await p.evaluate(`(()=>{const d=document.documentElement;return{scroll:d.scrollWidth,client:d.clientWidth,wide:[...document.body.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().right>d.clientWidth+1).slice(0,3).map(e=>e.tagName.toLowerCase()+(e.className?'.'+String(e.className).split(' ')[0]:''))}})()`);
    await p.screenshot(join(c.out, 'phone.png'), true);
    const ok = m.scroll <= Math.max(m.client, item.width);
    return { ok, reason: ok ? `Fits ${item.width} px.` : `The page is ${m.scroll} px wide. Overflowing: ${m.wide.join(', ')}.`, image: 'phone.png' };
  },

  async 'fields-are-readable'(c) {
    const p = await c.open();
    const problems = await p.evaluate(`[...document.querySelectorAll('form input,form select,form textarea')].flatMap(e=>{const l=[];if(!e.labels?.length&&!e.getAttribute('aria-label'))l.push(e.name+' has no label');if(parseFloat(getComputedStyle(e).fontSize)<16)l.push(e.name+' text is under 16 px');return l})`);
    return { ok: problems.length === 0, reason: problems.length ? problems.join('; ') + '.' : 'Every field has a label and text of at least 16 px.' };
  },
};
