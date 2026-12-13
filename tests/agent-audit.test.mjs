import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {auditCatalogue} from "../public/agent/audit.mjs";
import {EVENT_IDS} from "../public/agent/public-id.js";
import {CATALOG} from "../public/engine/schedule.js";
import {ActionBridgeClient} from "../public/runtime/action-transport.js";
import {registerActions} from "../public/partner/bridge/bridge-actions.js";

const read = path => readFile(new URL("../public/"+path,import.meta.url),"utf8");
const config=JSON.parse(await read("agent/config.json"));
const fixture=JSON.parse(await read("partner/events.json"));
function setup(t,{reply,catalog,fetchBody}={}) {
  const log={calls:[],remote:[],connections:0,disposals:0,prepared:[]};
  const actions=[];
  registerActions({register:x=>actions.push(JSON.parse(JSON.stringify(x)))});
  t.mock.method(globalThis,"fetch",async(input,options={})=>{
    const url=new URL(input);
    let path;
    if(url.protocol==="file:") path=url.pathname.split("/public/").pop();
    else {
      log.remote.push(url.href);
      assert.equal(url.origin,new URL(config.peerUrl).origin);
      assert.equal(options.credentials,"omit");
      assert.equal(options.redirect,"error");
      path="partner/"+url.pathname.split("/").pop();
    }
    const text=await read(path);
    return new Response(fetchBody?.(path,text)??text);
  });
  t.mock.method(ActionBridgeClient.prototype,"connect",async function(popup) {
    assert.equal(popup,false);
    log.connections++;
  });
  t.mock.method(ActionBridgeClient.prototype,"dispose",()=>{log.disposals++});
  t.mock.method(ActionBridgeClient.prototype,"request",async function(type,data) {
    if(type==="catalog") return catalog?.(actions)??actions;
    assert.equal(type,"execute");
    assert.equal(data.name,"read_sessions");
    assert.deepEqual(data.slyData,{});
    assert.deepEqual(Object.keys(data.args),["eventId"]);
    const {eventId}=data.args;
    log.calls.push(eventId);
    const result={eventId,retrievedAt:fixture.retrievedAt,sessions:structuredClone(fixture.sessions.filter(x=>x.eventId===eventId))};
    return reply ? reply(result,log.calls.length) : result;
  });
  return log;
}
const permit=()=>true;
test("one grant verifies all public rows using four unique official registry receipts",async t=>{
  const log=setup(t);
  let calls=0;
  const steps=[];
  const result=await auditCatalogue({adultAge:"LOCAL_SENTINEL",apiKey:"LOCAL_SENTINEL",eventIds:["ignored"],consent:request=>{
    ++calls;
    assert.equal(request.origin,new URL(config.peerUrl).origin);
    assert.deepEqual(request.eventIds,EVENT_IDS);
    assert.equal(log.remote.length,0);
    return true;
  },onStep:step=>steps.push(step)});
  assert.equal(result.status,"verified");
  assert.equal(result.ok,true);
  assert.equal(calls,1);
  assert.deepEqual(log.calls,EVENT_IDS);
  assert.equal(log.connections,1);
  assert.equal(log.disposals,1);
  assert.equal(log.remote.length,4);
  assert.equal(result.version,config.integrity["events.json"]);
  assert.match(result.localVersion,/^[a-f0-9]{64}$/);
  assert.equal(result.matched,4);
  assert.equal(result.sessionCount,5);
  assert.equal(new Set(result.entries.map(entry=>entry.receiptId)).size,4);
  assert.deepEqual(result.entries.flatMap(entry=>entry.sessionIds),CATALOG.sessions.map(x=>x.id));
  assert.deepEqual(result.steps,steps);
  assert.equal(steps.at(-1).phase,"complete");
  assert.doesNotMatch(JSON.stringify(result),/LOCAL_SENTINEL/);
});
test("missing consent and non-boolean consent never contact the other origin",async t=>{
  const log=setup(t);
  for(const consent of [undefined,()=>false,()=>"yes"]) {
    const result=await auditCatalogue({consent});
    assert.equal(result.status,"declined");
    assert.equal(result.completed,0);
  }
  assert.equal(log.connections+log.remote.length,0);
});
test("changed version prevents bridge discovery and all action calls",async t=>{
  const log=setup(t,{fetchBody:(path,text)=>path==="partner/events.json"?text+" ":text});
  const report=await auditCatalogue({consent:permit});
  assert.equal(report.status,"mismatch");
  assert.equal(log.connections,0);
  assert.equal(report.matched,0);
});
test("a substituted peer origin in config cannot skip local publication policy",async t=>{
  const log=setup(t,{fetchBody:(path,text)=>path==="agent/config.json"?text.replace(new URL(config.peerUrl).origin,"https://wrong.invalid"):text});
  const report=await auditCatalogue({consent:permit});
  assert.equal(report.ok,false);
  assert.equal(log.remote.length,0);
});
test("a write disguised as a public read is rejected",async t=>{
  const log=setup(t,{catalog:actions=>[{...actions[0],effect:"write"}]});
  const report=await auditCatalogue({consent:permit});
  assert.equal(report.ok,false);
  assert.equal(log.calls.length,0);
});
test("one failed read and an altered non-time field produce a partial report",async t=>{
  const log=setup(t,{reply:(r,n)=>{
    if(n===2) throw Error("Private exception with LOCAL_SENTINEL");
    if(n===3) r.sessions[0].blind=true;
    return r;
  }});
  const report=await auditCatalogue({consent:permit});
  assert.equal(report.status,"partial");
  assert.equal(report.ok,false);
  assert.equal(report.completed,4);
  assert.equal(report.matched,2);
  assert.equal(report.sessionCount,3);
  assert.deepEqual(report.entries.map(e=>e.status),["matched","failed","mismatch","matched"]);
  assert.deepEqual(log.calls,EVENT_IDS);
  assert.doesNotMatch(JSON.stringify(report),/LOCAL_SENTINEL/);
});
test("a late response cannot start another read after cancellation",async t=>{
  const stop=new AbortController();
  const log=setup(t,{reply:async(r,n)=>{
    if(n===2){stop.abort();await new Promise(resolve=>setTimeout(resolve,15));}
    return r;
  }});
  const report=await auditCatalogue({consent:permit,signal:stop.signal});
  assert.equal(report.status,"cancelled");
  assert.equal(report.matched,1);
  assert.deepEqual(report.entries.map(e=>e.status),["matched","cancelled","skipped","skipped"]);
  const before=JSON.stringify(report);
  await new Promise(resolve=>setTimeout(resolve,25));
  assert.equal(before,JSON.stringify(report));
  assert.equal(log.calls.length,2);
});
test("abort while the consent dialog is open is immediate",async t=>{
  const stop=new AbortController();
  const log=setup(t);
  const report=await auditCatalogue({signal:stop.signal,consent:()=>{stop.abort();return new Promise(()=>{});}});
  assert.equal(report.status,"cancelled");
  assert.equal(log.remote.length,0);
});
test("a stalled bridge is disposed at timeout with remaining reads skipped",async t=>{
  const log=setup(t,{reply:()=>new Promise(()=>{})});
  const report=await auditCatalogue({consent:permit,timeoutMs:150});
  assert.equal(report.status,"timeout");
  assert.equal(log.disposals,1);
  assert.equal(log.calls.length,1);
  assert.equal(report.entries[0].status,"timeout");
});

test("valid replacement hash still cannot introduce a different time, flag or extra field",async t=>{
  const {createHash}=await import("node:crypto");
  const altered=structuredClone(fixture);
  altered.sessions[3].sourceUrl="https://www.paris.fr/";
  const body=JSON.stringify(altered);
  const replacement=structuredClone(config);
  replacement.integrity["events.json"]=createHash("sha256").update(body).digest("hex");
  const log=setup(t,{fetchBody:(path,text)=>path==="agent/config.json"?JSON.stringify(replacement):path==="partner/events.json"?body:text});
  const report=await auditCatalogue({consent:permit});
  assert.equal(report.status,"mismatch");
  assert.equal(log.connections,0);
  assert.equal(report.sessionCount,0);
});
test("a replay of the first read fails on a different event and never substitutes it",async t=>{
  let saved;
  setup(t,{reply:r=>{saved??=r;return saved;}});
  const report=await auditCatalogue({consent:permit});
  assert.equal(report.status,"partial");
  assert.equal(report.matched,1);
  assert.equal(report.sessionCount,2);
  assert.ok(report.entries.slice(1).every(e=>e.status==="mismatch" && e.sessionIds.length===0));
});
test("every call requires a new grant, even after a successful audit",async t=>{
  const log=setup(t);
  const first=await auditCatalogue({consent:permit});
  const again=await auditCatalogue({consent:()=>false});
  assert.equal(first.status,"verified");
  assert.equal(again.status,"declined");
  assert.notEqual(first.runId,again.runId);
  assert.equal(log.connections,1);
});
test("abort from a progress event prevents starting the next action",async t=>{
  const stop=new AbortController();
  const log=setup(t);
  const report=await auditCatalogue({signal:stop.signal,consent:permit,onStep:step=>{
    if(step.phase==="read" && step.status==="checking" && step.completed===1) stop.abort();
  }});
  assert.equal(report.status,"cancelled");
  assert.equal(report.entries[1].receiptId,null);
  assert.deepEqual(log.calls,EVENT_IDS.slice(0,1));
  assert.equal(report.completed,1);
});
test("duplicate or malformed bridge tools are rejected before a read",async t=>{
  const log=setup(t,{catalog:ops=>[...ops,...ops]});
  const report=await auditCatalogue({consent:permit});
  assert.equal(report.ok,false);
  assert.equal(log.calls.length,0);
  assert.equal(log.disposals,1);
});
