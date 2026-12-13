// Offline consistency only. Never import application code or dereference a URL in the receipt.
import {createHash} from "node:crypto";
import {readFileSync,openSync,readSync,closeSync,fstatSync} from "node:fs";
import {isDeepStrictEqual} from "node:util";
import {pathToFileURL} from "node:url";

const MAX_BYTES=65536;
const ORIGINS = new Map([
  ["http://127.0.0.1:52187/partner/accessslot_public","local"],
  ["https://rawcdn.githack.com/summerlin008-coder/accessslot-paris/0a97921607be8919e13cd7c970b05369e066025d/public/partner/accessslot_public","published"],
]);
const FILES=["agent-manifest.json","accessslot_public.network.json","links.json","events.json"];
const hash=input=>createHash("sha256").update(input).digest("hex");
const snapshot=path=>readFileSync(new URL("../public/"+path,import.meta.url));
const json=path=>JSON.parse(snapshot(path));
function check(ok,reason="invalid") { if(!ok) throw new VerificationError(reason); }
class VerificationError extends Error {}
function exact(observed,expected) { check(isDeepStrictEqual(observed,expected),"mismatch"); }
function canonical(value) {
  if(Array.isArray(value)) return "["+value.map(canonical).join(",")+"]";
  if(value && typeof value==="object") return "{"+Object.keys(value).sort().map(k=>JSON.stringify(k)+":"+canonical(value[k])).join(",")+"}";
  return JSON.stringify(value);
}
function parse(raw) {
  check(typeof raw==="string" && Buffer.byteLength(raw,"utf8")<=MAX_BYTES);
  const value=JSON.parse(raw);
  // JSON.parse keeps the last occurrence of an object key. Every discarded key
  // removes at least one JSON string token, including names written with escapes.
  const tokens=str=>(str.match(/"(?:[^"\\]|\\.)*"/g)||[]).length;
  check(tokens(raw)===tokens(JSON.stringify(value)));
  return value;
}
function timestamp(value) {
  check(typeof value==="string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value),"time");
  const ms=Date.parse(value);
  check(Number.isFinite(ms) && new Date(ms).toISOString()===value,"time");
  return ms;
}
function release() {
  const local=json("engine/catalog.json");
  const peer=json("partner/events.json");
  const pins=Object.fromEntries(FILES.map(name=>[name,hash(snapshot("partner/"+name))]));
  exact(json("agent/config.json").integrity,pins);
  for(const key of ["dataset","license","date","retrievedAt","timeZone"]) exact(peer[key],local[key]);
  const ids=[...new Set(local.sessions.map(x=>x.eventId))];
  exact(ids,["127757","127775","127396","128506"]);
  exact(peer.sessions.length,5);
  exact(new Set(peer.sessions.map(x=>x.id)).size,5);
  exact(peer.sessions,local.sessions.map(({venueUrl,note,...published})=>published));
  for(const id of ids) check(local.evidence[id]?.fields?.id===id,"release");
  return {local,peer,pins,ids};
}

function verify(raw) {
  const doc=parse(raw);
  const {local,peer,pins,ids}=release();
  const p=doc.comparison;
  check(typeof p.runId==="string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(p.runId),"identifier");
  const source=ORIGINS.get(p.networkUrl);
  check(source,"source");
  const origin=new URL(p.networkUrl).origin;
  exact(p.origin,origin);
  const total=ids.length;
  check(Array.isArray(doc.city) && doc.city.length===total && Array.isArray(p.entries) && p.entries.length===total,"incomplete");
  check(Array.isArray(p.steps) && p.steps.length===2*total+6,"incomplete");
  let moment=Date.parse(peer.retrievedAt);
  function next(value) {
    const current=timestamp(value);
    check(current>=moment,"time");
    moment=current;
    return value;
  }
  const startedAt=next(p.startedAt);
  const steps=[];
  function step(phase,status,completed=0,eventId=null) {
    const at=next(p.steps[steps.length].at);
    steps.push({phase,eventId,completed,total,matched:completed,status,at});
  }
  step("consent","requested");
  const approvedAt=next(p.approvedAt);
  step("version","checking");
  step("version","matched");
  step("bridge","connecting");
  step("bridge","ready");
  const entries=ids.map((eventId,i)=>{
    step("read","checking",i,eventId);
    const checkedAt=next(p.entries[i].checkedAt);
    const sessions=peer.sessions.filter(s=>s.eventId===eventId);
    const digest=hash(canonical({eventId,retrievedAt:peer.retrievedAt,sessions}));
    step("read","matched",i+1,eventId);
    return {eventId,status:"matched",receiptId:p.runId+":"+eventId+":0",sessionIds:sessions.map(s=>s.id),
      message:"All published fields matched.",expectedSha256:digest,resultSha256:digest,checkedAt};
  });
  const finishedAt=next(p.finishedAt);
  step("complete","verified",total);
  // The browser starts all city comparisons in parallel, after the partner batch.
  const city=ids.map((eventId,i)=>{
    const checkedAt=doc.city[i].checkedAt;
    check(timestamp(checkedAt)>=moment,"time");
    return {eventId,status:"verified",checkedAt};
  });
  const comparison={
    schema:"accessslot-public-audit/v1",runId:p.runId,startedAt,finishedAt,origin,networkUrl:p.networkUrl,
    network:"accessslot_public",action:"read_sessions",eventIds:ids,version:pins["events.json"],
    localVersion:hash(canonical(local.sessions)),retrievedAt:peer.retrievedAt,approvedAt,total,
    completed:total,matched:total,sessionCount:peer.sessions.length,entries,steps,ok:true,status:"verified",
    message:"All four public reads match the five reviewed sessions.",integrity:pins,
  };
  // Reconstruct the only full success shape. Unknown keys are rejected at every level.
  exact(doc,{schema:"accessslot-comparison/v1",checkedBoth:total,
    statement:"Public evidence checks only. This unsigned comparison cannot confirm admission, seats or individual suitability.",
    publication:local.dataset,license:local.license,comparison,city});
  return {ok:true,status:"consistent",source,events:total,sessions:peer.sessions.length,
    partnerMatches:total,cityStatuses:total,version:pins["events.json"],signed:false,
    scope:"Offline comparison only. Past requests and present city data cannot be verified from this file."};
}

export function verifyReceipt(raw) {
  try { return verify(raw); }
  catch(error) {
    return {ok:false,status:"rejected",reason:error instanceof VerificationError?error.message:"invalid"};
  }
}
function readInput(file) {
  const fd=file==="-"?0:openSync(file,"r");
  try {
    if(file!=="-") check(fstatSync(fd).isFile());
    const buffer=Buffer.alloc(MAX_BYTES+1);
    let size=0;
    while(size<buffer.length){
      const n=readSync(fd,buffer,size,buffer.length-size,null);
      if(!n) break;
      size+=n;
    }
    check(size<=MAX_BYTES);
    return new TextDecoder("utf-8",{fatal:true}).decode(buffer.subarray(0,size));
  } finally { if(file!=="-") closeSync(fd); }
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  if(process.argv.length!==3) {
    console.error("Usage: node scripts/verify-receipt.mjs <receipt.json | ->");
    process.exitCode=2;
  } else {
    let summary;
    try { summary=verifyReceipt(readInput(process.argv[2])); }
    catch { summary={ok:false,status:"rejected",reason:"unreadable"}; }
    console.log(JSON.stringify(summary));
    process.exitCode=summary.ok?0:1;
  }
}
