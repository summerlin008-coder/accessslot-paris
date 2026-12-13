const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
// Integration smoke test. Reads public Paris data and creates files in the ignored checks directory.
fs.mkdirSync('.checks/expansion',{recursive:true});
(async()=>{
const b=await chromium.launch({executablePath:process.env.AGENT_HEADLESS||process.cwd()+'/.checks/chrome-headless-shell-mac-arm64/chrome-headless-shell',args:['--disable-background-networking','--disable-sync','--disable-breakpad','--no-first-run','--site-per-process']});
try{
 const live=process.argv.includes('--live');const url=live?'https://summerlin008-coder.github.io/accessslot-paris/':'http://127.0.0.1:52286/',base=url+'city/',target='.checks/expansion/'+(live?'online':'preview')+'-';
 const page=await b.newPage({viewport:{width:1350,height:900},locale:'en-GB',timezoneId:'America/Los_Angeles'});
 const errs=[],requests=[];page.setDefaultTimeout(16000);
 page.on('pageerror',e=>errs.push(e.message));page.on('request',r=>{if(new URL(r.url()).origin!==new URL(url).origin)requests.push([r.url(),r.method()])});
 const click=s=>page.locator(s).first().click(),wait=s=>page.locator(s).first().waitFor(),get=s=>page.locator(s).first().innerText();
 const shot=name=>page.screenshot({path:target+name+'.png',animations:'disabled'}),none=async s=>assert.equal(await page.locator(s).count(),0);
 await page.goto(base);await wait('#suggest');await shot('home');
 for(const file of ['city/data.json','city/view.mjs','city/plan.mjs','city/proof.mjs','app.js','trial/app.mjs','connect/record.json']){
  const res=await page.request.get(url+file); assert(res.ok(),file);
  const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
  assert.equal(hash(await res.body()),hash(fs.readFileSync('public/'+file)),file);
 }
 for(let w of [1280,1440,390,320,820,1024,1350]){await page.setViewportSize({width:w,height:w===1280?800:w===390?844:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),w,'width '+w);if(w===390)await shot('mobile')}
 await page.goto(base+'?example=months');await wait('#slot-127493-1100');await shot('months');
 assert.equal(await page.inputValue('#childAge'),'2');assert.equal(await page.inputValue('#months'),'11');
 await click('#slot-127493-1100');await none('#commit');await click('#close');await page.fill('#childAge','3');await page.fill('#months','0');
 await click('#slot-127493-1030');await none('#commit');await click('#close');await click('#slot-127493-1100');await wait('#commit');await shot('verified-review');
 assert.equal(requests.length,0);await click('#commit');await wait('#export');await shot('verified');
 const download=async name=>{
  await click('#export');const [dl]=await Promise.all([page.waitForEvent('download'),click('#commit')]);
  const text=fs.readFileSync(await dl.path(),'utf8');fs.writeFileSync(target+name+'.ics',text);assert.equal((text.match(/CLASS:PRIVATE/g)||[]).length,(text.match(/BEGIN:VEVENT/g)||[]).length);return text;
 };
 const single=await download('one');assert.match(single,/DTSTART:20270123T100000Z/);assert.match(single,/DTEND:20270123T103000Z/);
 await page.fill('#childAge','2');await none('#export');await page.fill('#childAge','3');await wait('#export');await click('#showAll');await click('#suggest');await wait('#commit');await shot('proposal');await click('#commit');await wait('#rail button:nth-of-type(2)');await shot('many');
 const many=await download('day');const n=(many.match(/BEGIN:VEVENT/g)||[]).length;assert.ok(n>=2);console.log('day entries',n);
 await click('#verifyAll');await click('#commit');await page.getByText(/All records matched/).waitFor({timeout:48000});await shot('rechecked');await click('#close');await click('#locale');await shot('french');
 await click('#tab-hold');await page.locator('#events article button').first().click();await none('#commit');await shot('hold');await click('#close');
 await page.goto(base+'?lang=fr&example=months');await wait('#slot-127493-1030');await shot('fr-example');await click('#slot-127493-1030');await wait('#commit');await click('#close');
 await page.goto(url+'listing/');await wait('#detail h2');await shot('listing');
 await page.goto(url+'connect/');await wait('#toolmenu button');assert.match(await get('#example'),/6–35 months/);
 await page.fill('#id','11050');await click('#read');await page.locator('#linkResult a[href*="11050"]').waitFor();
 await page.fill('#id','9999999999');await click('#read');await page.getByText(/No result/).waitFor();await none('#linkResult a');
 await page.fill('#id','127493');await click('#read');await page.locator('#linkResult a[href*="127493"]').waitFor();
 await shot('connect');
 for(const w of [390,320,1350]){await page.setViewportSize({width:w,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),w,'connect '+w)}
 await page.goto(url+'trial/?lang=fr');await page.locator('button').first().waitFor();await shot('trial');
 assert.deepEqual(errs,[]);for(const [u,m] of requests){assert.equal(m,'GET');const location=new URL(u);assert.equal(location.hostname,'opendata.paris.fr');assert.ok(![...location.searchParams.keys()].some(k=>!['select','order_by','limit','where'].includes(k)))}
 console.log('city interface passed',new Date().toISOString(),requests.length,'public city requests');
}finally{await b.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
