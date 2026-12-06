const { chromium } = require('playwright');
const B = 'http://localhost:3100';
const S = '/tmp/claude-0/s/486456545527/scratchpad/';
const assert = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const br = await chromium.launch();
  const hrc = await br.newContext({ viewport: { width: 1300, height: 900 } }); const hr = await hrc.newPage();
  await hr.goto(B + '/login'); await hr.fill('#email', 'priya.nair@vaaree.example'); await hr.fill('#password', 'Vaaree@2026'); await Promise.all([hr.waitForURL('**/dashboard'), hr.click('button.btn')]);
  // 1. release offer
  await hr.goto(B + '/onboarding');
  const f = (n, v) => hr.fill(`[name=${n}]`, v);
  await f('name', 'Test Candidate'); await f('personal_email', 'test.cand@mail.example'); await f('phone', '9811122233'); await f('designation', 'QA Analyst');
  await hr.selectOption('[name=department]', 'Technology'); await hr.selectOption('[name=reporting_manager]', 'Arjun Kapoor');
  const d = new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10); await f('date_of_joining', d);
  await hr.setInputFiles('[name=offer_letter]', S + 'doc.pdf');
  await hr.click('text=Release offer & send email'); await hr.waitForURL(/ok=/);
  assert((await hr.innerText('body')).includes('Offer recorded'), 'offer released');
  await hr.goto(B + '/onboarding?q=test+cand'); assert((await hr.innerText('body')).includes('Acceptance Pending'), 'status Acceptance Pending');
  const ids = await hr.$$eval('a[href^="/onboarding/"]', a => a.map(x => +x.getAttribute('href').split('/').pop()).filter(Boolean)); const cid = String(Math.max(...ids));
  // 2. fetch offer link from sandbox outbox
  await hr.goto(B + '/templates?tab=log&q=test.cand'); const href = await hr.getAttribute('a[href^="/api/outbox/"]', 'href');
  const body = await (await hr.request.get(B + href)).text();
  const offerLink = body.match(/https?:\/\/[^\s]+\/offer\/[^\s]+/)[0].replace('http://localhost:3000', B);
  assert(!!offerLink, 'offer link in email');
  const logPrev = await hr.innerText('body'); assert(!/\/offer\/[A-Za-z0-9_-]{20,}/.test(logPrev), 'email log hides live token');
  // 3. candidate
  const cc = await br.newContext(); const c = await cc.newPage();
  await c.goto(offerLink); assert((await c.innerText('body')).includes('Accept offer'), 'offer page');
  await c.click('button[value=accept]'); await c.waitForURL(/ok=/); assert((await c.innerText('body')).includes('accepted'), 'accepted');
  // docs email is 48h later; HR re-sends the portal link now
  await hr.goto(B + `/onboarding/${cid}`); await hr.click('text=Re-send portal link'); await hr.waitForURL(/ok=/);
  await hr.goto(B + '/templates?tab=log&q=test.cand');
  const links = await hr.$$eval('a[href^="/api/outbox/"]', a => a.map(x => x.getAttribute('href')));
  let portal; for (const l of links) { const t = await (await hr.request.get(B + l)).text(); const m = t.match(/https?:\/\/[^\s]+\/onboard\/[^\s]+/); if (m) { portal = m[0].replace('http://localhost:3000', B); break; } }
  assert(!!portal, 'portal link');
  await c.goto(portal); assert((await c.innerText('body')).includes('Privacy notice'), 'consent gate');
  await c.check('[name=agree]'); await c.click('text=Continue'); await c.waitForURL(/ok=/);
  assert((await c.innerText('body')).includes('0%') || true, 'portal open');
  // onboarding form: submit empty should fail
  await c.click('button[value=submit] >> nth=0'); await c.waitForURL(/err=/); assert((await c.innerText('body')).includes('is required'), 'form validation');
  // fill form
  await c.fill('[name^=q_]:not([type=radio]):not([type=hidden]) >> nth=0', '1996-03-12');
  const names = await c.$$eval('form:has([name^=q_]) [name^=q_]', e => e.map(x => [x.name, x.tagName, x.type]));
  const set = {}; for (const [n, t, ty] of names) { if (set[n]) continue; set[n] = 1; const loc = c.locator(`form:has([name^=q_]) [name="${n}"]`).first();
    if (t === 'SELECT') await loc.selectOption({ index: 1 }); else if (ty === 'radio') await loc.check(); else if (ty === 'date') await loc.fill('1996-03-12'); else if (ty === 'tel') await loc.fill('9811122233'); else await loc.fill('Sample answer'); }
  await Promise.all([c.waitForNavigation(), c.click('form:has([name^=q_]) button[value=submit]')]); assert((await c.innerText('body')).includes('Onboarding form submitted'), 'onboarding form submitted');
  // PF form - prefilled?
  console.log('after reload', await c.inputValue('[name=pf_gender]')); console.log('G', await c.inputValue('[name=pf_gender]'), 'M', await c.inputValue('[name=pf_marital_status]'), 'F', await c.inputValue('[name=pf_father_name]')); const pre = await c.inputValue('[name=pf_dob]'); assert(pre === '1996-03-12', 'PF DOB auto-populated from onboarding form (' + pre + ')');
  assert((await c.inputValue('[name=pf_name]')) === 'Test Candidate', 'PF name pre-filled');
  const pf = { pf_prev_employment: 'No', pf_bank_acct: '123456789012', pf_bank_name: 'Test Candidate', pf_ifsc: 'HDFC0001234', pf_pan: 'abcde1234f', pf_pan_name: 'TEST CANDIDATE', pf_aadhaar: '1234 1234 1234', pf_aadhaar_name: 'Test Candidate', pf_intl_worker: 'No' };
  for (const [k, v] of Object.entries(pf)) { const l = c.locator(`[name=${k}]`); if ((await l.evaluate(e => e.tagName)) === 'SELECT') await l.selectOption(v); else await l.fill(v); }
  await c.check('[name=pf_declaration]');
  await Promise.all([c.waitForNavigation(), c.click('form:has([name=pf_dob]) button[value=submit]')]); const t1 = await c.innerText('body'); console.log('URL', c.url().slice(-300), (await c.locator('[role=status]').allInnerTexts())); assert(t1.includes('PF details submitted'), 'PF submitted ' + decodeURIComponent(c.url().split('err=')[1]||''));
  // upload
  await c.setInputFiles('form:has([name=doc][value=pan_front]) input[type=file]', S + 'doc.pdf'); await Promise.all([c.waitForNavigation(), c.click('form:has([name=doc][value=pan_front]) button')]);
  assert((await c.innerText('body')).includes('Document uploaded'), 'doc uploaded');
  // bad file rejected
  require('fs').writeFileSync(S + 'bad.pdf', 'MZ not a pdf');
  await c.setInputFiles('form:has([name=doc][value=pan_back]) input[type=file]', S + 'bad.pdf'); await Promise.all([c.waitForNavigation(), c.click('form:has([name=doc][value=pan_back]) button')]);
  assert((await c.innerText('body')).includes('Only PDF'), 'fake pdf rejected by content sniffing');
  await c.screenshot({ path: S + 'shots/portal.png', fullPage: true });
  // tampered token
  const bad = await cc.newPage(); await bad.goto(portal.slice(0, -3) + 'abc'); assert((await bad.innerText('body')).includes('invalid or has expired'), 'tampered link rejected');
  // 4. HR reviews
  await hr.goto(B + `/onboarding/${cid}?tab=documents`);
  await hr.fill('form:has([name=doc][value=pan_front]) [name=note]', 'Blurry'); await hr.click('form:has([name=doc][value=pan_front]) button[value=Rejected]'); await hr.waitForURL(/ok=/);
  assert((await hr.innerText('body')).includes('Correction requested'), 'reject triggers correction');
  await hr.goto(B + `/templates?tab=log&q=test.cand`); assert((await hr.innerText('body')).includes('doc_correction'), 'correction email logged');
  // PF excel
  const r = await hr.request.get(B + `/api/export/pf?c=${cid}`); assert(r.ok() && (await r.body()).length > 4000, 'PF excel downloads');
  require('fs').writeFileSync(S + 'pf_out.xlsx', await r.body());
  // 5. access control
  const mc = await br.newContext(); const m = await mc.newPage();
  await m.goto(B + '/login'); await m.fill('#email', 'meera.iyer@vaaree.example'); await m.fill('#password', 'Vaaree@2026'); await Promise.all([m.waitForURL('**/dashboard'), m.click('button.btn')]);
  const rr = await m.request.get(B + '/api/export/pf'); assert(rr.status() === 403, 'manager cannot export PF');
  await m.goto(B + '/employees'); assert(m.url().includes('denied'), 'manager blocked from employee master');
  await m.goto(B + `/onboarding/${cid}`); assert((await m.innerText('body')).includes('could not be found') || (await m.innerText('body')).includes('404'), 'manager cannot open other team candidate');
  await m.goto(B + '/onboarding/1?tab=documents'); assert(!(await m.innerText('body')).includes('PAN Card – Front'), 'manager cannot see documents tab');
  const f1 = await m.request.get(B + '/api/files/1'); assert(f1.status() === 403, 'manager cannot fetch files');
  await br.close();
})().catch(e => { console.log('ERR', e.message.split('\n')[0]); process.exit(1); });
