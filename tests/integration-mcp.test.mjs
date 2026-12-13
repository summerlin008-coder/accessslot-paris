import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
const entry=fileURLToPath(new URL("../integration/server.mjs",import.meta.url));
const modern="2026-07-28";
const meta={"io.modelcontextprotocol/protocolVersion":modern,"io.modelcontextprotocol/clientCapabilities":{}};
const req=(id,method,params={})=>({jsonrpc:"2.0",id,method,params:{_meta:meta,...params}});
const call=(id,name,args={})=>req(id,"tools/call",{name,arguments:args});
const run=(...requests)=>{
  const input=requests.map(r=>typeof r==="string"?r:JSON.stringify(r)).join("\n")+"\n";
  const p=spawnSync(process.execPath,[entry],{input,encoding:"utf8",timeout:5000,env:{PATH:process.env.PATH}});
  assert.equal(p.status,0);
  assert.equal(p.stderr,"");
  assert.doesNotMatch(p.stdout,/PRIVATE_CANARY/);
  return p.stdout.trim().split("\n").filter(Boolean).map(s=>JSON.parse(s));
};
test("MCP modern discovery advertises exactly the read-only catalogue and no write mechanisms",()=>{
  const [discover,list,ping]=run(req(1,"server/discover"),req(2,"tools/list"),req(3,"ping"));
  assert.equal(discover.result.resultType,"complete");
  assert.ok(discover.result.supportedVersions.includes(modern));
  assert.deepEqual(Object.keys(discover.result.capabilities),["tools"]);
  assert.deepEqual(list.result.tools.map(x=>x.name),["inspect_listing","read_sessions","find_sessions"]);
  assert.equal(list.result.cacheScope,"public");
  assert.ok(list.result.tools.every(t=>t.annotations.readOnlyHint && !t.annotations.openWorldHint && t.inputSchema.additionalProperties===false));
  assert.equal(ping.result.resultType,"complete");
});
test("legacy clients initialize without new metadata, then receive a real public record",()=>{
  const [init,list,action]=run(
    {jsonrpc:"2.0",id:4,method:"initialize",params:{protocolVersion:"2025-11-25",clientInfo:{name:"local-test",version:"1.0"},capabilities:{}}},
    {jsonrpc:"2.0",method:"notifications/initialized"},
    {jsonrpc:"2.0",id:5,method:"tools/list"},
    {jsonrpc:"2.0",id:6,method:"tools/call",params:{name:"inspect_listing",arguments:{eventId:"11050"}}});
  assert.equal(init.result.protocolVersion,"2025-11-25");
  assert.equal(list.result.tools.length,3);
  assert.equal(action.result.structuredContent.eventId,"11050");
});
test("two public readings preserve separate audience bands, access terms, city evidence and reservation requirements",()=>{
  const [listing,read]=run(call(1,"inspect_listing",{eventId:"127757"}),call(2,"read_sessions",{eventId:"127757"}));
  const flags=listing.result.structuredContent;
  assert.equal(flags.slotCount,2); assert.equal(flags.multipleAllAges,true); assert.equal(flags.offsetConflict,true);
  const result=read.result.structuredContent;
  assert.deepEqual(result.sessions.map(s=>[s.start,s.minAge,s.booking]),[["18:30",7,"required"],["20:00",11,"required"]]);
  assert.equal(result.sessions[0].deaf,true);
  assert.equal(result.sessions[0].signLanguage,false);
  assert.equal(result.timeZone,"Europe/Paris");
  assert.equal(result.requiresRecheck,true);
  assert.match(result.license,/opendatacommons/);
  assert.deepEqual(JSON.parse(read.result.content[0].text),result);
});
test("reject malformed, unknown or private inputs without reflecting values",()=>{
  const requests=[
    call(1,"inspect_listing",{eventId:"9999999999"}),
    call(2,"read_sessions",{eventId:"127757",age:"PRIVATE_CANARY"}),
    call(3,"inspect_listing",{eventId:127757}),
    call(4,"read_sessions",{eventId:"127757\n"}),
    call(5,"find_sessions",{calendar:"PRIVATE_CANARY"}),
    call(6,"find_sessions",{startAtOrAfter:"24:01"}),
    call(7,"find_sessions",{limit:100}),
    call(8,"find_sessions",{postcode:"75014",url:"PRIVATE_CANARY"}),
    call(9,"find_sessions",{mobility:"true"}),
    call(10,"find_sessions",{startAtOrAfter:"20:00",mustEndBy:"19:00"}),
    call(11,"read_sessions",{eventId:"11050"}),
  ];
  const results=run(...requests);
  assert.equal(results.length,requests.length);
  assert.ok(results.every(r=>r.result?.isError===true && r.result.structuredContent===undefined));
});
test("invalid JSON, duplicate argument fields and unsupported protocol versions do not break the next request",()=>{
  const [bad,dup,unknown,wrong,missing,ok]=run("{",
    JSON.stringify(call(2,"inspect_listing",{eventId:"127757"})).replace('"127757"','"PRIVATE_CANARY","eventId":"127757"'),
    call(3,"PRIVATE_CANARY"),req(4,"server/discover",{_meta:{...meta,"io.modelcontextprotocol/protocolVersion":"2099-01-01"}}),
    req(5,"tools/list",{_meta:{}}),req(6,"ping")
  );
  assert.equal(bad.error.code,-32700);
  assert.ok(dup.error || dup.result?.isError);
  assert.equal(unknown.error.code,-32602);
  assert.equal(wrong.error.code,-32022);
  assert.equal(missing.error.code,-32602);
  assert.equal(ok.id,6);
});
test("bounded city search includes only ready sessions matching public filters",()=>{
  const city=JSON.parse(readFileSync(new URL("../public/city/data.json",import.meta.url)));
  const [all,byTime,accessible]=run(call(1,"find_sessions",{limit:8}),call(2,"find_sessions",{startAtOrAfter:"18:30",mustEndBy:"21:00"}),call(3,"find_sessions",{signLanguage:true,mobility:true}));
  const results=[all,byTime,accessible].map(r=>r.result.structuredContent);
  assert.equal(results[0].total,city.sessions.filter(s=>s.ready===true).length);
  assert.ok(results[0].sessions.length>0 && results[0].sessions.length<=8);
  assert.ok(results.every(r=>r.sessions.every(s=>s.ready===true && s.sourceUrl.startsWith("https://www.paris.fr/"))));
  assert.ok(results[1].sessions.every(s=>s.start>="18:30" && s.end && s.end<="21:00"));
  assert.ok(results[2].sessions.every(s=>s.pmr===true && s.signLanguage===true));
});
test("the city tool keeps month-level boundaries and adult-confirmation caveats",()=>{
  const city=JSON.parse(readFileSync(new URL("../public/city/data.json",import.meta.url)));
  const flagged=city.sessions.find(s=>s.ready && s.requiresConfirmation);
  const [age,followUp,unknown]=run(call(1,"find_sessions",{eventId:"127493"}),call(2,"find_sessions",{eventId:flagged.eventId}),call(3,"find_sessions",{eventId:"9999999999"}));
  const slots=age.result.structuredContent.sessions;
  assert.deepEqual(slots.map(s=>[s.start,s.minMonths,s.maxMonthsInclusive,s.booking]),[["10:30",6,35,"required"],["11:00",36,83,"required"]]);
  const copy=followUp.result.structuredContent.sessions.find(s=>s.id===flagged.id);
  assert.equal(copy.requiresConfirmation,true);
  assert.deepEqual(copy.conditions,flagged.conditions);
  assert.equal(unknown.result.isError,true);
});
test("pagination preserves the exact public ready set and never admits missing evidence",()=>{
  const city=JSON.parse(readFileSync(new URL("../public/city/data.json",import.meta.url)));
  const ready=city.sessions.filter(s=>s.ready===true);
  const pages=run(...Array.from({length:Math.ceil(ready.length/10)},(_,i)=>call(i+1,"find_sessions",{limit:10,offset:i*10})));
  const rows=pages.flatMap(p=>p.result.structuredContent.sessions);
  assert.equal(rows.length,ready.length);
  assert.deepEqual(rows.map(r=>r.id).sort(),ready.map(r=>r.id).sort());
  assert.equal(pages.at(-1).result.structuredContent.nextOffset,null);
  assert.deepEqual(rows.filter(s=>s.requiresConfirmation).map(s=>s.id).sort(),ready.filter(s=>s.requiresConfirmation).map(s=>s.id).sort());
  assert.equal(rows.filter(s=>s.pmr===null).length,ready.filter(s=>s.pmr===null).length);
});
test("the one-command example captures actual public calls and numbers without host metadata",()=>{
  const file=fileURLToPath(new URL("../integration/check.mjs",import.meta.url));
  const probe=spawnSync(process.execPath,[file,"--json"],{encoding:"utf8",timeout:5000});
  assert.equal(probe.status,0);
  const example=JSON.parse(probe.stdout);
  assert.equal(example.example,true);
  assert.equal(example.transport,"stdio");
  assert.deepEqual(example.calls.map(c=>c.request.name),example.tools);
  assert.deepEqual(example.calls[2].result.sessions.map(s=>s.maxMonthsInclusive),[35,83]);
  assert.ok(example.calls.every(c=>c.result.requiresRecheck===true && c.result.reviewOnly===true));
  assert.equal(example.unknownIdRejected,true);
  assert.ok(!probe.stdout.includes(process.cwd()));
});
