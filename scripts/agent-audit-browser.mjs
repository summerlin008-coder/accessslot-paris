// Exercise the real bridge on three separate origins. The only optional public
// request is to the exact already-published catalog via --pinned-peer.
import {createServer} from "node:http";
import {once} from "node:events";
import {execFile,execFileSync,spawn} from "node:child_process";
import {promisify} from "node:util";
import {access,mkdtemp,mkdir,readFile,rm} from "node:fs/promises";
import {join,resolve,sep,extname} from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";

const root=fileURLToPath(new URL("../",import.meta.url));
const work=join(root,".checks/agent-next");
await mkdir(work,{recursive:true});
const isolated=await mkdtemp(join(work,"probe-"));
const shell=process.env.AGENT_HEADLESS || join(root,".checks/chrome-headless-shell-mac-arm64/chrome-headless-shell");
const pinned=process.argv.includes("--pinned-peer");
const publicPeer="https://rawcdn.githack.com/summerlin008-coder/accessslot-paris/0a97921607be8919e13cd7c970b05369e066025d/public/partner/";
const site=join(isolated,"bundle");
const servers=[];
const pending=new Map();
let mode="";
let metrics={};
const tracked={credential:0,private:0,unexpected:0};
function reset(next) {
  mode=next;
  metrics={requests:0,frames:0,events:0,listing:0};
}
const reply=(res,value)=>res.writeHead(200,{"Content-Type":"application/json"}).end(JSON.stringify(value));
const receive=async req=>{let body="";for await (const chunk of req) body+=chunk;return JSON.parse(body);};
async function serve(label,host) {
  const server=createServer(async(req,res)=>{
    try {
      res.setHeader("Access-Control-Allow-Origin","*");
      res.setHeader("Cache-Control","no-store");
      res.setHeader("Referrer-Policy","no-referrer");
      const path=new URL(req.url,"http://localhost").pathname;
      if(path==="/__result") {pending.get(label).resolve(await receive(req));return res.end();}
      if(path==="/__reset") {reset(await receive(req));return res.end();}
      if(path==="/__stats") return reply(res,{...metrics,...tracked});
      if(path==="/__page") {
        res.setHeader("Content-Security-Policy","default-src 'self'; connect-src 'self' http://localhost:* http://127.0.0.1:* https://rawcdn.githack.com; frame-src http://localhost:* http://127.0.0.1:* https://rawcdn.githack.com; object-src 'none'");
        return res.writeHead(200,{"Content-Type":"text/html"}).end('<!doctype html><html><body><script type="module" src="/__test.mjs"></script></body></html>');
      }
      if(path==="/__test.mjs") {
        const args=JSON.stringify({label,planner,peer,pinned});
        return res.writeHead(200,{"Content-Type":"text/javascript"}).end("("+checks.toString()+")("+args+").catch(error=>fetch('/__result',{method:'POST',body:JSON.stringify({error:error.message,stack:error.stack})}))");
      }
      if(req.headers.authorization||req.headers.cookie) tracked.credential++;
      if(req.url.includes("AUDIT_SENTINEL")) tracked.private++;
      if(req.method!=="GET") tracked.unexpected++;
      const prefix=label==="peer"?"/library/v1/partner/":label==="planner"?"/accessslot-paris/":"/";
      if(!path.startsWith(prefix)) return res.writeHead(404).end();
      const dir=label==="peer"?join(site,"partner"):label==="planner"?site:root;
      if(label==="caller" && !path.startsWith("/public/runtime/") && path!=="/scripts/agent-caller.mjs") return res.writeHead(404).end();
      const file=resolve(dir,path.slice(prefix.length));
      if(!file.startsWith(resolve(dir)+sep)||path.includes("..")) return res.writeHead(404).end();
      const contents=await readFile(file);
      if(label==="peer"){
        metrics.requests++;
        if(path.endsWith("bridge/action-bridge.html")) metrics.frames++;
        if(path.endsWith("/events.json")) {
          metrics.events++;
          if(mode==="partial" && metrics.events===3) return res.writeHead(503).end();
          if(mode==="partial" && metrics.events===4) {
            const changed=JSON.parse(contents);
            changed.sessions.find(s=>s.eventId==="127396").blind=true;
            return reply(res,changed);
          }
          if(mode==="version") return reply(res,{});
          if(mode==="timeout" && metrics.events===2) {
            const timer=setTimeout(()=>res.end(contents),3500);
            res.on("close",()=>clearTimeout(timer));
            return;
          }
        }
      }
      if(label==="planner"&&path.endsWith("/listing/index.json"))metrics.listing++;
      const type={".js":"text/javascript",".mjs":"text/javascript",".html":"text/html",".json":"application/json"}[extname(path)];
      res.writeHead(200,{"Content-Type":type||"application/octet-stream"}).end(contents);
    } catch(error) {if(error.code!=="ENOENT")console.error(error.message); res.writeHead(404).end();}
  });
  server.listen(0,"127.0.0.1");
  await once(server,"listening");servers.push(server);
  return "http://"+host+":"+server.address().port;
}
async function checks({label,planner,peer,pinned}) {
  const pass=[];
  const verify=(ok,description)=>{if(!ok) throw Error(description);pass.push(description);};
  const post=(path,data)=>fetch(path,{method:"POST",body:JSON.stringify(data)});
  const reset=mode=>post("/__reset",mode);
  const stats=async()=> (await fetch("/__stats")).json();
  const finish=data=>post("/__result",{pass,...data});
  if(label==="caller") {
    const {inspectFromAnotherSite}=await import("/scripts/agent-caller.mjs");
    const read=(eventId,consent)=>inspectFromAnotherSite({base:planner,eventId,consent});
    await reset("listing");
    const decline=await read("127757",()=>false).catch(e=>e.message);
    verify(decline.includes("declined") && !(await stats()).listing,"external denial did not load a listing");
    const known=await read("127757",()=>true);
    verify(known.action==="inspect_listing" && known.result.slotCount===2 && known.result.multipleAllAges,"planner bridge returned public slot evidence");
    verify(known.result.reviewOnly===true && !("age" in known.result) && !("calendar" in known.result),"inspection remained read only");
    const extra=await read("11050",()=>true);
    verify(extra.result.slotCount===1 && extra.result.eventId==="11050","citywide action works outside the original four venues");
    const error=await read("9999999999",()=>true).catch(e=>e.message);
    verify(error.includes("No matching"),"unknown ID did not produce a successful receipt");
    const m=await stats();
    verify(m.listing===3 && !m.credential && !m.private,"three external bridge reads did not include credentials");
    return finish({known,extra,stats:m});
  }
  const {auditCatalogue}=await import("/accessslot-paris/agent/audit.mjs");
  let prompts=0;
  const consent=({eventIds,origin})=>{prompts++;return eventIds.length===4 && origin===new URL(peer).origin;};
  await reset("denied");
  const declined=await auditCatalogue({consent:()=>false});
  verify(declined.status==="declined" && !(await stats()).requests,"denied grant produced no partner request");
  await reset("complete");
  const report=await auditCatalogue({consent,adultAge:"AUDIT_SENTINEL",apiKey:"AUDIT_SENTINEL"});
  if(!report.ok) throw Error(JSON.stringify(report));
  verify(prompts===1 && report.matched===4 && report.sessionCount===5 && report.completed===4,"one grant covered exactly four reads and five public sessions");
  verify(new Set(report.entries.map(e=>e.receiptId)).size===4 && report.entries.every(e=>e.resultSha256===e.expectedSha256),"four distinct receipts match every public field");
  verify(!JSON.stringify(report).includes("AUDIT_SENTINEL") && !document.cookie && !sessionStorage.length && !localStorage.length,"no private data or persistent settings");
  verify(!document.querySelector("iframe"),"bridge disposed after success");
  const initial=await stats();
  if(pinned) return finish({report,stats:initial});
  verify(initial.frames===1 && initial.events===5,"one real bridge frame plus one version file and four action reads");
  await reset("partial");
  const partial=await auditCatalogue({consent});
  verify(partial.status==="partial" && partial.matched===2 && partial.entries.map(e=>e.status).join(",")==="matched,failed,mismatch,matched","partial error and mismatched access field isolated");
  await reset("version");
  const stale=await auditCatalogue({consent});
  verify(stale.status==="mismatch" && !(await stats()).frames,"digest mismatch blocked the bridge");
  await reset("abort");
  const controller=new AbortController();
  const stopped=await auditCatalogue({consent,signal:controller.signal,onStep:step=>{if(step.completed===2)controller.abort();}});
  await new Promise(done=>setTimeout(done,180));
  verify(stopped.status==="cancelled" && stopped.completed===2 && (await stats()).events===3 && !document.querySelector("iframe"),"no more reads after cancellation");
  await reset("timeout");
  const late=await auditCatalogue({consent,timeoutMs:1300});
  const last=await stats();
  verify(late.status==="timeout" && last.events===2 && !document.querySelector("iframe"),"stalled bridge stopped and remaining reads skipped");
  verify(!last.private && !last.credential && !last.unexpected,"no private values, keys or unexpected writes on the wire");
  return finish({report,partial,stopped,late,initial});
}
async function run(label,origin) {
  const wait=Promise.withResolvers();pending.set(label,wait);
  const profile=join(isolated,"profile-"+label);
  const flags=["--headless","--disable-gpu","--site-per-process","--use-mock-keychain","--disable-sync","--disable-background-networking","--no-pings","--no-first-run","--user-data-dir="+profile];
  if(!pinned) flags.push("--proxy-server=http://127.0.0.1:9");
  flags.push("--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost"+(pinned?", EXCLUDE rawcdn.githack.com":""));
  const browser=spawn(shell,[...flags,origin+"/__page"],{stdio:"ignore"});
  browser.once("error",wait.reject);
  const timer=setTimeout(()=>wait.reject(Error("Browser deadline exceeded")),75000);
  try {
    const result=await wait.promise;
    assert.equal(result.error,undefined,result.error);
    console.log(JSON.stringify({label,...result}));
  } finally {
    clearTimeout(timer);
    if(browser.exitCode===null){browser.kill();await once(browser,"exit");}
  }
}
let planner,peer;
try {
  await access(shell);reset("starting");
  const source=await serve("planner","127.0.0.1");
  const caller=await serve("caller","localhost");
  planner=source+"/accessslot-paris/";
  peer=pinned ? publicPeer : (await serve("peer","localhost"))+"/library/v1/partner/";
  execFileSync(process.execPath,["scripts/agent-build.mjs","--out",site,"--peer-base",peer],{cwd:root,stdio:"pipe"});
  if(process.argv.includes("--check-partner")) {
    const helper=join(root,".checks/current/skills/agentify-website/scripts/check_partner.mjs");
    for(const [url,origin] of [[planner+"accessslot_paris",caller],[peer+"accessslot_public",source]]) {
      const {stdout}=await promisify(execFile)(process.execPath,[helper,url,"--origin",origin]);
      console.log(JSON.stringify({url,origin,validation:stdout.split("\n").filter(line=>/^(Read:|OK:|WARNING:)/.test(line))}));
    }
  }
  await run("planner",source);
  await run("caller",caller);
} finally {
  for(const server of servers) server.close();
  await rm(isolated,{recursive:true,force:true,maxRetries:3});
}
