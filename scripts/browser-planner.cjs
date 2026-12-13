const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
// Optional interactive test. Runs on a disposable profile. Reads Paris Data directly.
const stage=process.argv.includes('--live')?'published':'local';
const prefix='.checks/planner-'+stage;
fs.mkdirSync('.checks',{recursive:true});
(async()=>{const b=await chromium.launch({executablePath:process.env.AGENT_HEADLESS||process.cwd()+'/.checks/chrome-headless-shell-mac-arm64/chrome-headless-shell',args:['--disable-background-networking','--disable-sync','--disable-breakpad','--no-first-run','--site-per-process']});
try{
const root=stage==='published'?'https://summerlin008-coder.github.io/accessslot-paris/':'http://127.0.0.1:52186/';
const pg=await b.newPage({viewport:{width:1350,height:900},timezoneId:'America/Los_Angeles',locale:'en-GB'});pg.setDefaultTimeout(8500);
const errors=[],requests=[];pg.on('pageerror',e=>errors.push(e.message));pg.on('request',r=>requests.push({url:r.url(),body:r.postData()||''}));
const read=s=>pg.locator(s).first().innerText(),click=s=>pg.locator(s).first().click(),wait=(s,timeout=8500)=>pg.locator(s).first().waitFor({timeout}),count=s=>pg.locator(s).count();
const shot=async s=>pg.screenshot({path:prefix+'-'+s+'.png',animations:'disabled'});
await pg.goto(root);await wait('#review');
const deployed=await pg.request.get(root+'app.js');assert.equal(crypto.createHash('sha256').update(await deployed.body()).digest('hex'),crypto.createHash('sha256').update(fs.readFileSync('public/app.js')).digest('hex'));
for(const w of [1280,1440,390,320,820,1024,1350]){await pg.setViewportSize({width:w,height:w===1280?800:w===390?844:900});assert.equal(await pg.evaluate(()=>document.documentElement.scrollWidth),w,'overflow '+w);assert.ok(await pg.locator('header').evaluate(n=>n.offsetHeight)<=56);if([1280,390,1350].includes(w))await shot('main-'+w)}
await click('#family');await wait('#previewChange');await click('#import');await click('#sample');await wait('#useBusy');await shot('sample');await click('#useBusy');assert.match(await read('aside'),/21:05/);
await shot('blocked');await click('#previewChange');assert.match(await read('#sheet'),/19:00/);await shot('proposal');await pg.keyboard.press('Escape');assert.equal(await pg.inputValue('#busyEnd'),'19:15');
await click('#previewChange');await click('#applyChange');assert.equal(await pg.inputValue('#busyEnd'),'19:00');assert.match(await read('.verdict'),/Musical stories/);
await click('#revertShift');assert.equal(await pg.inputValue('#busyEnd'),'19:15');
await click('#import');
const raw=fs.readFileSync('public/engine/example.ics','utf8').replace('Evening call','PRIVATE_sample_023777').replace('20270123T150500','20270123T170500').replace('20270123T160000','20270123T180000');
await pg.locator('#file').setInputFiles({name:'sensitive-demo.ics',mimeType:'text/calendar',buffer:Buffer.from(raw)});await wait('#useBusy');assert.doesNotMatch(await read('#sheet'),/PRIVATE_sample|sensitive-demo/);await pg.keyboard.press('Escape');
await click('#import');await pg.locator('#file').setInputFiles({name:'broken.ics',mimeType:'text/calendar',buffer:Buffer.from(raw.replace('PRIVATE_sample_023777','PRIVATE_sample_023777\r\nRRULE:FREQ=DAILY'))});await wait('#importResult .no');assert.equal(await count('#useBusy'),0);await pg.keyboard.press('Escape');
assert.equal(requests.filter(r=>new URL(r.url).origin!==new URL(root).origin).length,0);
{
 await click('#scan');await wait('#deny');await click('#deny');await wait('#receipt .no');assert.equal(requests.filter(r=>new URL(r.url).origin!==new URL(root).origin).length,0);
 await click('#scan');await wait('#allow');await shot('grant');await click('#allow');await wait('#evidence',50000);console.log('result',await read('#batchResult'));await click('#evidence');await wait('#report');await shot('report');
 assert.equal(await count('.passRow'),4);const [report]=await Promise.all([pg.waitForEvent('download'),click('#report')]);const text=fs.readFileSync(await report.path(),'utf8');assert.doesNotMatch(text,/PRIVATE_sample|busyStart|childAge|sensitive-demo|sensitive-demo-calendar/);fs.writeFileSync(prefix+'-receipt.json',text);
 await pg.keyboard.press('Escape');
}
await click('#previewChange');await click('#applyChange');await shot('match');await click('#review');await click('#confirm');await wait('#undo',15000);await shot('saved');const [ics]=await Promise.all([pg.waitForEvent('download',{timeout:15500}),click('#export')]);const event=fs.readFileSync(await ics.path(),'utf8');assert.match(event,/DTSTART:20270123T183000Z/);assert.match(event,/STATUS:TENTATIVE/);assert.doesNotMatch(event,/PRIVATE_sample/);
await click('#signLanguage');assert.equal(await count('#export'),0);assert.match(await read('.verdict'),/unconfirmed/);await shot('unknown');await click('#undo');await click('#lang');await shot('zh');
await pg.goto(root+'?case=family');await wait('#previewChange');assert.equal(await pg.inputValue('#childAge'),'8');assert.match(await read('aside'),/21:05/);
assert.ok(!JSON.stringify(requests).includes('PRIVATE_sample'));assert.deepEqual(errors,[]);console.log('PASSED',new Date().toISOString(),{city:requests.filter(x=>x.url.startsWith('https://opendata.paris.fr/')).length});
}finally{await b.close()}})().catch(e=>{console.error(e.stack);process.exitCode=1});
