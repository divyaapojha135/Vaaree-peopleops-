const { chromium } = require('playwright'); const B='http://localhost:3100';
const ok=(c,m)=>console.log((c?'PASS ':'FAIL ')+m);
(async()=>{const br=await chromium.launch();
const login=async e=>{const p=await (await br.newContext({viewport:{width:1300,height:900}})).newPage();await p.goto(B+'/login');await p.fill('#email',e);await p.fill('#password','Vaaree@2026');await Promise.all([p.waitForURL('**/dashboard'),p.click('button.btn')]);return p};
const nav=(p,sel)=>Promise.all([p.waitForNavigation(),p.click(sel)]);
const m=await login('meera.iyer@vaaree.example');
await m.goto(B+'/offboarding'); ok(!(await m.innerText('body')).includes('Sameer Joshi'),'manager sees only own reports');
await m.goto(B+'/offboarding/1'); ok(!(await m.innerText('body')).includes('Net FNF'),'manager has no FNF panel');
await m.fill('[name=kt]','Vendor contacts'); await m.fill('[name=handover_to]','Manav Gill'); await nav(m,'button[value=confirm]');
ok((await m.innerText('body')).includes('HR approval task created'),'manager confirmed LWD');
const hr=await login('priya.nair@vaaree.example');
await hr.goto(B+'/offboarding/1'); ok((await hr.innerText('body')).includes('HR acceptance review'),'HR approval stage open (2-day task)');
await hr.fill('[name=recovery]','5000'); await nav(hr,'text=Approve & send acceptance email');
ok((await hr.innerText('body')).includes('acceptance email sent'),'HR approved');
await hr.goto(B+'/templates?tab=log&q=rahul'); ok((await hr.innerText('body')).includes('resignation_acceptance'),'acceptance email only after approval');
// Payroll FNF for Vikram (5)
const pay=await login('rohan.mehta@vaaree.example');
await pay.goto(B+'/offboarding/5'); let t=await pay.innerText('body'); ok(t.includes('overdue')&&t.includes('Net FNF payable'),'payroll sees overdue FNF tracker');
await nav(pay,'text=Save figures & calculation');
const dl=await pay.request.get(B+'/api/fnf/5'); ok(dl.ok(),'FNF statement generated');
await pay.goto(B+'/offboarding/5'); await nav(pay,'text=Approve FNF (Payroll)'); ok((await pay.innerText('body')).includes('FNF approved'),'payroll approval');
await pay.fill('[name=ref]','UTR123456'); await nav(pay,'text=Record payment'); ok((await pay.innerText('body')).includes('Payment recorded'),'payment recorded (requires approval)');
// HR cannot approve FNF, finishing letters
await hr.goto(B+'/offboarding/5'); ok(!(await hr.locator('text=Approve FNF (Payroll)').count()),'HR has no approve button');
for (const key of ['Relieving letter','Experience letter','FNF statement shared with employee']) { const row=hr.locator(`tr:has-text("${key}")`); await row.locator('select').selectOption('Completed'); await Promise.all([hr.waitForNavigation(),row.locator('button').click()]); }
await hr.goto(B+'/offboarding/5'); t=await hr.innerText('body'); ok(t.includes('Settled')||/7\. Completed/.test(t)&&t.includes('Completed'),'offboarding completed after FNF+letters');
await hr.goto(B+'/templates?tab=log&q=vikram'); ok((await hr.innerText('body')).includes('fnf_completion'),'FNF completion email logged');
// IT
const it=await login('karthik.s@vaaree.example'); await it.goto(B+'/offboarding/3'); const tx=await it.innerText('body'); ok(!tx.includes('Career growth')&&!tx.includes('Net FNF'),'IT sees no reason/payroll data');
await it.goto(B+'/onboarding/1?tab=forms'); ok(!(await it.innerText('body')).includes('PF details'),'IT cannot open forms tab');
await hr.goto(B+'/dashboard'); await hr.screenshot({path:'shots/dash2.png',fullPage:true});
await br.close()})().catch(e=>{console.log('ERR',e.message.split('\n')[0]);process.exit(1)})
