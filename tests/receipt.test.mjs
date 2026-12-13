import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {auditCatalogue} from "../public/agent/audit.mjs";
import {publicReceipt} from "../public/reconcile.js";
import {ActionBridgeClient} from "../public/runtime/action-transport.js";
import {registerActions} from "../public/partner/bridge/bridge-actions.js";
import {verifyReceipt} from "../scripts/verify-receipt.mjs";

// Use the real exporter and public snapshots, with in-memory transport in this test only.
// No recorded receipt, user settings, signing credentials or network access are needed.
let fixture;
test.before(async t=>{
  const read=path=>readFile(new URL("../public/"+path,import.meta.url),"utf8");
  const events=JSON.parse(await read("partner/events.json"));
  const catalog=[];
  registerActions({register:op=>catalog.push(JSON.parse(JSON.stringify(op)))});
  t.mock.method(globalThis,"fetch",async input=>{
    const url=new URL(input);
    return new Response(await read(url.protocol==="file:"?url.pathname.split("/public/").pop():"partner/"+url.pathname.split("/").pop()));
  });
  t.mock.method(ActionBridgeClient.prototype,"connect",async()=>{});
  t.mock.method(ActionBridgeClient.prototype,"request",async (kind,packet)=>{
    if(kind==="catalog") return catalog;
    const {eventId}=packet.args;
    return {eventId,retrievedAt:events.retrievedAt,sessions:events.sessions.filter(e=>e.eventId===eventId)};
  });
  const peer=await auditCatalogue({consent:()=>true});
  assert.equal(peer.ok,true);
  const city=peer.eventIds.map((eventId,i)=>({eventId,status:"verified",
    checkedAt:new Date(Date.parse(peer.finishedAt)+[7,9,8,10][i]).toISOString()}));
  fixture=publicReceipt({peer,city,count:4});
  t.mock.restoreAll();
});
const text=object=>JSON.stringify(object,null,2);
function mutate(edit) {
  const copy=structuredClone(fixture);
  edit(copy,copy.comparison);
  return text(copy);
}
test("accepts the current exporter with parallel city checks and a pinned production publication",()=>{
  assert.equal(verifyReceipt(text(fixture)).ok,true);
  const hosted=mutate((_,p)=>{
    p.origin="https://rawcdn.githack.com";
    p.networkUrl=p.origin+"/summerlin008-coder/accessslot-paris/0a97921607be8919e13cd7c970b05369e066025d/public/partner/accessslot_public";
  });
  assert.equal(verifyReceipt(hosted).ok,true);
});
test("rejects substituted sites, publications, network names, actions and file digests",()=>{
  for(const edit of [
    r=>r.publication+="?other", r=>r.license="unverified",
    (_,p)=>p.origin+=".invalid", (_,p)=>p.networkUrl+="?profile=1",
    (_,p)=>p.networkUrl=p.networkUrl.replace("partner/","partner/../partner/"),
    (_,p)=>p.action="inspect_listing",(_,p)=>p.network="other",
    (_,p)=>p.integrity["links.json"]="0".repeat(64),
    (_,p)=>p.version=p.integrity["events.json"]="1".repeat(64),
    (_,p)=>p.localVersion="2".repeat(64), (_,p)=>p.retrievedAt=p.startedAt,
  ]) assert.equal(verifyReceipt(mutate(edit)).ok,false);
});
test("cross-checks all four identifiers, five sessions, partial or replayed receipts and result hashes",()=>{
  for(const edit of [
    r=>r.checkedBoth=3, r=>r.city.pop(), r=>r.city.reverse(),r=>r.city[2].status="changed",
    r=>r.city[2].eventId=r.city[1].eventId, (_,p)=>p.completed="4",
    (_,p)=>p.entries[2].receiptId=p.entries[1].receiptId, (_,p)=>p.entries[0].sessionIds.reverse(),
    (_,p)=>p.entries[0].sessionIds.pop(),(_,p)=>p.entries[3].status="skipped",
    (_,p)=>p.entries[0].expectedSha256=p.entries[0].resultSha256="a".repeat(64),
    (_,p)=>p.entries[1].resultSha256=p.entries[0].resultSha256,
    (_,p)=>p.steps[4].status="cancelled", (_,p)=>p.steps[7].matched=4,
    (_,p)=>p.steps.splice(3,1),(_,p)=>p.ok=false, (_,p)=>p.runId="invalid",
    (_,p)=>p.approvedAt=p.finishedAt,(_,p)=>p.finishedAt="2027-02-30T12:00:00.000Z",
    (r,p)=>r.city[0].checkedAt=p.retrievedAt,
  ]) assert.equal(verifyReceipt(mutate(edit)).ok,false);
});
test("unknown fields anywhere and free-form messages fail closed",()=>{
  for(const edit of [
    r=>r.phone="LOCAL_SENTINEL",r=>r.city[1].busyStart="18:15",
    (_,p)=>p.profile={id:1},(_,p)=>p.steps[1].note="LOCAL_SENTINEL",
    (_,p)=>p.entries[0].age=8,(_,p)=>p.integrity.extra="",
    (_,p)=>p.message="LOCAL_SENTINEL", r=>r.statement="LOCAL_SENTINEL",
  ]) assert.equal(verifyReceipt(mutate(edit)).ok,false);
});
test("duplicate JSON keys, invalid syntax, oversized documents and non-JSON are refused",()=>{
  for(const raw of ["","null","[]","{","true"," ".repeat(70000),
    '{"statement":"hidden",'+text(fixture).slice(1),
    '{"\\u0073tatement":"hidden",'+text(fixture).slice(1)]) {
    assert.equal(verifyReceipt(raw).ok,false);
  }
});
test("stdin and bad paths produce only safe output and meaningful exit codes",()=>{
  const cli=fileURLToPath(new URL("../scripts/verify-receipt.mjs",import.meta.url));
  const run=(args,input)=>spawnSync(process.execPath,[cli,...args],{input,encoding:"utf8"});
  const good=run(["-"],text(fixture));
  assert.equal(good.status,0);
  assert.equal(JSON.parse(good.stdout).ok,true);
  for(const bad of [run(["-"],'{"name":"LOCAL_SENTINEL"}'),run(["LOCAL_SENTINEL_MISSING"])]) {
    assert.equal(bad.status,1);
    assert.doesNotMatch(bad.stdout+bad.stderr,/LOCAL_SENTINEL/);
  }
  assert.equal(run([]).status,2);
});
