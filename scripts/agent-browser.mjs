// Test only. Serves two separate loopback origins, each with a non-root base path.
// A third origin supplies deterministic SSE responses. --local-model adds local CPU inference.
import { spawn, execFileSync, execFile } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, mkdir, readFile, rm, access } from "node:fs/promises";
import { resolve, join, extname, sep } from "node:path";
import { once } from "node:events";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const root = fileURLToPath(new URL("../",import.meta.url));
const checks=join(root,".checks"); await mkdir(checks,{recursive:true});
const temp=await mkdtemp(join(checks,"agent-browser-"));
const shell=process.env.AGENT_HEADLESS || join(checks,"chrome-headless-shell-mac-arm64/chrome-headless-shell");
const live=process.argv.includes("--local-model");
const host="127.0.0.1";
const base="http://"+host+":51991/accessslot-paris/";
const nested=process.argv.includes("--long-path");
const partner="http://localhost:51992/"+(nested?"catalogue/accessslot-paris/"+"f".repeat(40)+"/dist/partner/":"accessslot-paris/partner/");
const servers=[];
const counts={peer:0,frames:0,provider:0,unexpectedCredentials:0,unexpectedPrivate:0};
let changed=false;
let browser;
const {promise,resolve:finish,reject:fail}=Promise.withResolvers();
const receive=async req=>{let s=""; for await(const part of req) s+=part; return s;};
async function listen(port,handle) {
  const server=createServer(async(req,res)=>{
    try {
      res.setHeader("Cache-Control","no-store");
      res.setHeader("Access-Control-Allow-Origin","*");
      res.setHeader("Access-Control-Allow-Headers","Authorization,Content-Type");
      if (req.method==="OPTIONS") return res.writeHead(204).end();
      await handle(req,res);
    } catch(e) {res.writeHead(500).end();fail(e);}
  });
  server.listen(port,host);
  await once(server,"listening");
  servers.push(server);
}
const files=async (basePath,source,req,res)=>{
  const path=new URL(req.url,basePath).pathname;
  const prefix=new URL(basePath).pathname;
  const file=resolve(source,path.slice(prefix.length));
  if(!path.startsWith(prefix)||!file.startsWith(source+sep)||path.includes("..")) return res.writeHead(404).end();
  let contents;
  try {contents=await readFile(file);} catch {return res.writeHead(404).end();}
  res.setHeader("Content-Type",({".json":"application/json",".html":"text/html",".css":"text/css"})[extname(file)] || "text/javascript");
  res.setHeader("Content-Security-Policy","default-src 'self'; frame-src 'self' http://localhost:51992; connect-src 'self' http://127.0.0.1:* http://localhost:51992; script-src 'self'; object-src 'none'; base-uri 'self'");
  if(changed===true && path.endsWith("/events.json")) return res.end("{}");
  if(changed==="stale" && path.endsWith("/bridge/bridge-actions.js")) {
    return res.end(contents.toString().replace("retrievedAt, sessions: selected","retrievedAt: null, sessions: selected"));
  }
  res.end(contents);
};
async function page(live) {
  const completed=[];
  const check=(ok,label)=>{ if (!ok) throw Error("Failed "+label); completed.push(label); };
  const post=(path,payload)=>fetch("/"+path,{method:"POST",body:JSON.stringify(payload)});
  const state=async()=> (await fetch("/state")).json();
  const log=[];
  const {runAgent,loadPeer,agentInfo}=await import("./agent/adapter.mjs");
  const id="127757";
  const key=crypto.randomUUID();
  const opts={eventId:id,router:"http://127.0.0.1:51994/v1",model:"scripted-sse-fixture",apiKey:key,
    consent:async()=>true,onStep:s=>log.push(s),adultAge:"PRIVATE_CANARY",busyStart:"PRIVATE_CANARY"};
  async function denied(fn,pattern) {
    let note;
    try { await fn(); } catch (e) { note=e.message; }
    check(pattern.test(note||""),"rejected "+pattern+" ("+(note?.includes(key)?"secret":note)+")");
  }
  const info=await agentInfo();
  check(info.peerUrl.includes("/accessslot-paris/") && info.peerUrl.endsWith("/partner/accessslot_public"),"subpath discovery");
  await denied(()=>runAgent({...opts,apiKey:""}),/key/i);
  await denied(()=>runAgent({...opts,consent:()=>false}),/declined/i);
  await denied(()=>loadPeer({eventId:id}),/declined/i);
  const before=await state();
  check(before.peer===0 && before.provider===0,"no contact before consent");
  await post("changed",true);
  await denied(()=>loadPeer(opts),/release changed/i);
  await post("changed",false);
  await post("changed","stale");
  await denied(()=>loadPeer(opts),/did not confirm/i);
  await post("changed",false);
  const read=await loadPeer(opts);
  check(read.matched && read.action==="read_sessions" && read.sessions.length===2 && read.sessions[1].minAge===11,"independent public action verified");
  const expected=[["127396",null,"recommended"],["127775",true,"required"],["128506",false,"required"]];
  for(const [eventId,sign,booking] of expected) {
    const other=await loadPeer({...opts,eventId});
    const row=other.sessions[0];
    check(other.matched && row.eventId===eventId && row.signLanguage===sign && row.booking===booking,"public facts matched "+eventId);
  }
  const after=await state();
  check(after.frames>=2 && after.provider===0,"manual action via bridge without inference");
  await denied(()=>runAgent({...opts,router:opts.router+"/rate"}),/HTTP 429/);
  await denied(()=>runAgent({...opts,router:opts.router+"/redirect"}),/No verified result/);
  await denied(()=>runAgent({...opts,router:opts.router+"/tamper"}),/different event|private fields/);
  let reviewed=0;
  const test=await runAgent({...opts,onReview:({eventId})=>{if (eventId===id) reviewed++;return "PRIVATE_CANARY";}});
  check(test.reviewed && reviewed===1 && test.modelCalls===7,"scripted SSE graph and one local review");
  const final=await state();
  check(!final.unexpectedCredentials && !final.unexpectedPrivate,"no credential or private input outside the intended endpoint");
  check(!localStorage.length && !sessionStorage.length && !document.cookie,"no browser persistence");
  let local;
  if(live){
    log.length=0;
    try {
      local=await runAgent({...opts,model:"qwen3-0.6b",router:"http://127.0.0.1:51993/v1",onReview:()=>{reviewed++;}});
      check(local.reviewed && reviewed===2,"Qwen3 CPU turn produced a local review");
      check(local.answer.includes("18:30")&&local.answer.includes("20:00")&&local.answer.includes("11–111"),"both session times and age limits shown");
      local={steps:local.steps,modelCalls:local.modelCalls,answer:local.answer,focus:local.focus};
    } catch(error) {
      await post("result",{error:error.message,completed,log,counts:await state()}); return;
    }
  }
  check(!localStorage.length && !sessionStorage.length && !document.cookie,"clean browser state after all calls");
  const last=await state();
  check(last.unexpectedCredentials===0 && last.unexpectedPrivate===0,"all partner requests lacked credentials and private canary values");
  await post("result",{count:completed.length,completed,counts:last,local});
}
try {
  await access(shell);
  const out=join(temp,"site");
  execFileSync(process.execPath,["scripts/agent-build.mjs","--peer-base",partner,"--out",out],{cwd:root,stdio:"pipe"});
  await listen(51991,async(req,res)=>{
    switch(req.url) {
      case "/accessslot-paris/":
        res.setHeader("Content-Type","text/html");
        res.setHeader("Content-Security-Policy","default-src 'self'; frame-src http://localhost:51992; connect-src 'self' http://127.0.0.1:* http://localhost:51992; object-src 'none'; base-uri 'self'");
        return res.end('<!doctype html><body><script type="module" src="./test.mjs"></script></body>');
      case "/accessslot-paris/test.mjs":
        res.setHeader("Content-Type","text/javascript");
        return res.end("("+page.toString()+")("+live+").catch(e=>fetch('/result',{method:'POST',body:JSON.stringify({error:e.message,stack:e.stack})}))");
      case "/state":return res.end(JSON.stringify(counts));
      case "/changed":changed=JSON.parse(await receive(req));return res.end();
      case "/result":finish(JSON.parse(await receive(req)));return res.end("ok");
      default:return files(base,out,req,res);
    }
  });
  await listen(51992,async(req,res)=>{
    counts.peer++;
    if (req.url.includes("refused")) throw Error("Provider redirect followed.");
    if(req.headers.authorization||req.headers.cookie) counts.unexpectedCredentials++;
    if(req.url.includes("PRIVATE_CANARY")) counts.unexpectedPrivate++;
    if(req.url.endsWith("/bridge/action-bridge.html")) counts.frames++;
    return files(partner,join(out,"partner"),req,res);
  });
  await listen(51994,async(req,res)=>{
    counts.provider++;
    const raw=await receive(req);
    if(raw.includes("PRIVATE_CANARY")) counts.unexpectedPrivate++;
    assert.match(req.headers.authorization||"",/^Bearer /);
    assert(!raw.includes(req.headers.authorization.slice(7)));
    if(req.url.includes("/redirect/")) return res.writeHead(307,{Location:partner+"refused"}).end();
    if(req.url.includes("/rate/")) return res.writeHead(429).end("Rate-limited");
    const body=JSON.parse(raw);
    const name=body.tools?.[0]?.function?.name;
    const field=name?.startsWith("website_")?"eventId":"request";
    const args={ [field]:req.url.includes("/tamper/")?"128506":"127757" };
    const delta=name ? {tool_calls:[{index:0,id:"tool_"+counts.provider,type:"function",function:{name,arguments:JSON.stringify(args)}}]} : {content:"Test fixture for event 127757."};
    const event={model:body.model,choices:[{index:0,delta,finish_reason:name?"tool_calls":"stop"}]};
    res.setHeader("Content-Type","text/event-stream");
    res.end("data: "+JSON.stringify(event)+"\n\ndata: [DONE]\n\n");
  });
  if(process.argv.includes("--check-partner")){
    const script=join(checks,"current/skills/agentify-website/scripts/check_partner.mjs");
    for(const [url,origin] of [[partner+"accessslot_public",base],[base+"accessslot_paris",partner]]) {
      const {stdout,stderr}=await promisify(execFile)(process.execPath,[script,url,"--origin",new URL(origin).origin]);
      console.log(stdout,stderr);
    }
    Object.keys(counts).forEach(k=>counts[k]=0);
  }
  browser=spawn(shell,["--headless","--site-per-process","--use-mock-keychain","--no-first-run",
    "--disable-gpu","--disable-background-networking","--disable-sync","--no-pings","--no-default-browser-check",
    "--proxy-server=http://127.0.0.1:9","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost",
    "--user-data-dir="+join(temp,"profile"),base],{stdio:"ignore"});
  browser.once("error",fail);
  const timeout=setTimeout(()=>fail(new Error("Browser did not return a result.")),110000); timeout.unref();
  const result=await promise;
  console.log(JSON.stringify(result,null,2));
  if(result.error) process.exitCode=1;
} finally {
  if(browser && browser.exitCode===null) { browser.kill(); await once(browser,"exit"); }
  for(const server of servers) server.close();
  await rm(temp,{recursive:true,force:true,maxRetries:3});
}
