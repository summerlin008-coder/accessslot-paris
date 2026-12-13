// One non-persistent grant for a fixed public batch. No model, calendar or visitor input is read.
import { ActionRegistry } from "../runtime/actions.js";
import { ActionBridgeClient } from "../runtime/action-transport.js";
import { AgentNetwork, validateNetwork } from "../runtime/kernel.js";
import { CATALOG } from "../engine/schedule.js";
import { EVENT_IDS, eventInput } from "./public-id.js";

const network="accessslot_public", action="read_sessions";
const files=["agent-manifest.json",network+".network.json","links.json","events.json"];
const root=new URL("../",import.meta.url);
const stamp=()=>new Date().toISOString();
const bytes=text=>new TextEncoder().encode(text);
const hex=/^[a-f0-9]{64}$/;
const options={credentials:"omit",redirect:"error",cache:"no-store",referrerPolicy:"no-referrer"};
const own=(obj,key)=>Object.hasOwn(obj,key);
class AuditFailure extends Error {
  constructor(message,status="mismatch") {super(message);this.status=status;}
}
function requireFact(value,message) {
  if(!value) throw new AuditFailure(message);
}
async function digest(raw) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",raw)),x=>x.toString(16).padStart(2,"0")).join("");
}
// Order object keys for receipt comparison. Array order and explicit nulls remain significant.
function canonical(value) {
  if(Array.isArray(value)) return "["+value.map(canonical).join(",")+"]";
  if(value && typeof value==="object") return "{"+Object.keys(value).sort().map(key=>JSON.stringify(key)+":"+canonical(value[key])).join(",")+"}";
  return JSON.stringify(value);
}
async function asset(url,signal,pin) {
  signal.throwIfAborted();
  const response=await fetch(url,{...options,signal});
  if(!response.ok) throw new AuditFailure("Public file unavailable (HTTP "+response.status+").","failed");
  const data=await response.arrayBuffer();
  signal.throwIfAborted();
  requireFact(data.byteLength<=200000,"Unexpected file size.");
  if(pin) requireFact(await digest(data)===pin,"The partner version changed. Refresh the planner and check again.");
  try { return JSON.parse(new TextDecoder().decode(data)); }
  catch { throw new AuditFailure("A public file is not valid JSON."); }
}
// Resolve both the pre-approved destination and exact public file pins from this release.
async function publication(signal) {
  const [cfg,host,links]=await Promise.all(["agent/config.json","agent-manifest.json","links.json"].map(path=>asset(new URL(path,root),signal)));
  const target=new URL(cfg.peerUrl);
  const local=["127.0.0.1","localhost","[::1]"].includes(target.hostname);
  requireFact((target.protocol==="https:" || (local && target.protocol==="http:")) &&
    target.origin!==root.origin && !target.search && !target.hash && !target.username && !target.password &&
    target.pathname.endsWith("/"+network) && host.peer_policy?.mode==="closed" &&
    host.allowed_peers?.includes(target.origin) && links.networks?.accessslot_paris?.[network]===target.href,
    "The partner address is not part of this release.");
  requireFact(files.every(name=>hex.test(cfg.integrity?.[name])),"Incomplete publication checksums.");
  return {base:new URL("./",target),origin:target.origin,networkUrl:target.href,pins:cfg.integrity};
}
function verifyPublication([manifest,graph,links,events]) {
  const entry=manifest.networks?.find(x=>x.name===network);
  requireFact(entry?.hocon==="./"+network+".network.json" && manifest.actions?.version===1 &&
    manifest.actions?.bridge==="./bridge/action-bridge.html" &&
    canonical(manifest.actions.agentTools)===canonical([action]) && links.networks?.[network],"Wrong partner network or bridge.");
  const graphInstance=new AgentNetwork(graph,network);
  requireFact(!validateNetwork(graphInstance).errors.length && graphInstance.findFrontMan()===entry.front_man,"Invalid partner graph.");
  requireFact(["retrievedAt","date","timeZone","dataset","license"].every(key=>events[key]===CATALOG[key]),"The published dates or data source differ.");
  const rows=events.sessions;
  requireFact(Array.isArray(rows) && rows.length===CATALOG.sessions.length && rows.length===5 &&
    new Set(rows.map(row=>row.id)).size===rows.length && EVENT_IDS.every(id=>rows.some(row=>row.eventId===id)),
    "The published session set is incomplete.");
  for(const row of rows) {
    const local=CATALOG.sessions.find(item=>item.id===row.id);
    // The two local annotations are never public action fields.
    requireFact(local && EVENT_IDS.includes(row.eventId),"The release contains an unknown session.");
    const {venueUrl,note,...publicRow}=local;
    requireFact(canonical(publicRow)===canonical(row),"The local and partner programme fields differ.");
  }
  return {manifest,events};
}
function verifyRead(catalogue) {
  const read=catalogue?.[0],schema=read?.inputSchema;
  requireFact(Array.isArray(catalogue) && catalogue.length===1 && read.name===action && read.effect==="read" &&
    read.availability==="bridge" && schema?.type==="object" && schema.additionalProperties===false &&
    canonical(schema.required)===canonical(["eventId"]) && Object.keys(schema.properties).length===1 &&
    schema.properties.eventId?.type==="string" && canonical(schema.properties.eventId.enum)===canonical(EVENT_IDS),
    "The partner no longer offers the expected read-only action.");
}
// Abort the wait itself, including a pending consent dialog or a stalled MessagePort.
async function watch(signal,task) {
  signal.throwIfAborted();
  let stop;
  const interrupted=new Promise((_,reject)=>{
    stop=()=>reject(signal.reason);
    signal.addEventListener("abort",stop,{once:true});
  });
  try { return await Promise.race([interrupted,task()]); }
  finally { signal.removeEventListener("abort",stop); }
}
const statuses={
  verified:"All four public reads match the five reviewed sessions.",
  declined:"Consent was declined. No partner request was sent.",
  cancelled:"The check was cancelled. No further reads will start.",
  timeout:"The check timed out. Start a new check to retry.",
  failed:"The public programme could not be checked. Try again.",
  partial:"Some public reads could not be verified. Check the individual results.",
  mismatch:"The public programme differs from the reviewed release.",
};

/** Returns a serializable, privacy-limited receipt for every terminal state. */
export async function auditCatalogue({consent,onStep,signal:caller,timeoutMs=30000}={}) {
  const timer=new AbortController();
  const signal=caller?AbortSignal.any([caller,timer.signal]):timer.signal;
  const deadline=setTimeout(()=>timer.abort(new DOMException("Time limit reached","TimeoutError")),
    Number.isFinite(timeoutMs)?Math.max(1,Math.min(timeoutMs,120000)):30000);
  const report={
    schema:"accessslot-public-audit/v1",runId:crypto.randomUUID(),startedAt:stamp(),finishedAt:null,
    origin:null,networkUrl:null,network,action,eventIds:[...EVENT_IDS],version:null,localVersion:null,
    retrievedAt:null,approvedAt:null,total:EVENT_IDS.length,completed:0,matched:0,sessionCount:0,
    entries:EVENT_IDS.map(eventId=>({eventId,status:"skipped",receiptId:null,sessionIds:[],message:"Not requested."})),
    steps:[],ok:false,status:"failed",message:"",
  };
  function step(phase,status,eventId=null) {
    const item=Object.freeze({phase,eventId,completed:report.completed,total:report.total,matched:report.matched,status,at:stamp()});
    report.steps.push(item);
    try { onStep?.(item); } catch { /* A display error does not alter the evidence. */ }
  }
  let client,active=null;
  try {
    const cfg=await publication(signal);
    Object.assign(report,{origin:cfg.origin,networkUrl:cfg.networkUrl,version:cfg.pins["events.json"],
      localVersion:await digest(bytes(canonical(CATALOG.sessions))),integrity:{...cfg.pins}});
    step("consent","requested");
    const grant=Object.freeze({origin:cfg.origin,networkUrl:cfg.networkUrl,eventIds:EVENT_IDS,
      purpose:"Read the published sessions once for each listed public event ID. No model or private schedule data is involved."});
    const allowed=await watch(signal,()=>consent?.(grant));
    signal.throwIfAborted();
    if(allowed!==true) throw new AuditFailure(statuses.declined,"declined");
    report.approvedAt=stamp();
    step("version","checking");
    const records=await Promise.all(files.map(name=>asset(new URL(name,cfg.base),signal,cfg.pins[name])));
    const {manifest,events}=verifyPublication(records);
    report.retrievedAt=events.retrievedAt;
    step("version","matched");
    step("bridge","connecting");
    signal.throwIfAborted();
    // A single official transport frame and message channel cover this one approved batch.
    client=new ActionBridgeClient(new URL(manifest.actions.bridge,cfg.base).href,manifest.brand);
    await watch(signal,()=>client.connect(false,signal));
    verifyRead(await watch(signal,()=>client.request("catalog")));
    const registry=new ActionRegistry();
    const sent=new Set();
    const ref=registry.register({base:cfg.base.href.slice(0,-1),network},{
      name:action,description:grant.purpose,inputSchema:eventInput(),effect:"read",availability:"bridge",
      timeoutMs:125000,
      execute({eventId},{requestId}) {
        signal.throwIfAborted();
        requireFact(EVENT_IDS.includes(eventId) && !sent.has(eventId) && active?.eventId===eventId,"Outside the approved batch.");
        sent.add(eventId);
        active.receiptId=requestId;
        return watch(signal,()=>client.request("execute",{name:action,args:{eventId},requestId,slyData:{}}));
      },
    });
    step("bridge","ready");
    for(const entry of report.entries) {
      signal.throwIfAborted();
      active=entry;
      const {eventId}=entry;
      step("read","checking",eventId);
      signal.throwIfAborted();
      const plan=registry.prepare({kind:"action",action:ref,arguments:{eventId}});
      const [receipt]=await registry.execute(plan,async items=>{
        signal.throwIfAborted();
        return items.length===1 && items[0].origin===grant.origin && items[0].effect==="read" &&
          items[0].action===action && items[0].arguments.eventId===eventId;
      },report.runId+":"+eventId);
      signal.throwIfAborted();
      if(receipt?.status!=="succeeded" || receipt.requestId!==entry.receiptId) {
        entry.status="failed";
        entry.message="The partner did not return a successful read receipt.";
      } else {
        const sessions=events.sessions.filter(s=>s.eventId===eventId);
        const expected=canonical({eventId,retrievedAt:events.retrievedAt,sessions});
        const returned=canonical(receipt.result);
        entry.expectedSha256=await digest(bytes(expected));
        entry.resultSha256=await digest(bytes(returned));
        signal.throwIfAborted();
        if(returned===expected) {
          entry.status="matched";
          entry.message="All published fields matched.";
          entry.sessionIds=sessions.map(s=>s.id);
          report.matched++;
          report.sessionCount+=sessions.length;
        } else {
          entry.status="mismatch";
          entry.message="The reply differs from the reviewed snapshot.";
        }
      }
      entry.checkedAt=stamp();
      report.completed++;
      active=null;
      step("read",entry.status,eventId);
    }
    signal.throwIfAborted();
    report.status=report.matched===report.total?"verified":report.matched?"partial":
      report.entries.some(r=>r.status==="mismatch")?"mismatch":"failed";
    report.ok=report.status==="verified";
  } catch (error) {
    report.status=signal.aborted?(timer.signal.aborted?"timeout":"cancelled"):
      error instanceof AuditFailure?error.status:"failed";
    if(!signal.aborted && error instanceof AuditFailure) report.message=error.message;
    if(active) {
      active.status=report.status;
      active.message=statuses[report.status];
      active.checkedAt=stamp();
    }
  } finally {
    clearTimeout(deadline);
    client?.dispose();
    report.finishedAt=stamp();
    report.message ||= statuses[report.status];
    step("complete",report.status);
  }
  return report;
}
