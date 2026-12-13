// Offline quick check with Node alone, from a separate child process.
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
const protocol="2026-07-28";
const _meta={"io.modelcontextprotocol/protocolVersion":protocol,"io.modelcontextprotocol/clientCapabilities":{}};
const frame=(id,method,fields={})=>JSON.stringify({jsonrpc:"2.0",id,method,params:{_meta,...fields}});
const calls=[
  {name:"inspect_listing",arguments:{eventId:"127757"}},
  {name:"read_sessions",arguments:{eventId:"127757"}},
  {name:"find_sessions",arguments:{eventId:"127493"}},
];
const input=[
  frame(1,"server/discover"),frame(2,"tools/list"),
  ...calls.map((call,i)=>frame(i+3,"tools/call",call)),
  frame(6,"tools/call",{name:"inspect_listing",arguments:{eventId:"9999999999"}}),
  frame(7,"tools/call",{name:"find_sessions",arguments:{limit:1}}),
].join("\n")+"\n";
try {
  const child=spawnSync(process.execPath,[fileURLToPath(new URL("./server.mjs",import.meta.url))],{input,encoding:"utf8",timeout:10000});
  assert.equal(child.status,0);
  const results=child.stdout.trim().split("\n").map((s,i)=>{
    const message=JSON.parse(s);
    assert.equal(message.id,i+1);
    assert.equal(message.result.resultType,"complete");
    return message.result;
  });
  const [discovery,tools,listing,library,city,unknown,all]=results;
  assert.ok(discovery.supportedVersions.includes(protocol));
  assert.deepEqual(tools.tools.map(t=>t.name),calls.map(c=>c.name));
  assert.equal(listing.structuredContent.slotCount,2);
  assert.deepEqual(library.structuredContent.sessions.map(r=>r.start),["18:30","20:00"]);
  assert.deepEqual(city.structuredContent.sessions.map(s=>[s.minMonths,s.maxMonthsInclusive]),[[6,35],[36,83]]);
  assert(all.structuredContent.total>0 && city.structuredContent.sessions.every(s=>s.ready));
  assert.equal(unknown.isError,true);
  if(process.argv.includes("--json")) {
    console.log(JSON.stringify({
      schema:"accessslot-mcp-example/v1",example:true,transport:"stdio",protocol,
      source:"Snapshot example recorded with the local Node check. No model or live city request.",
      server:discovery._meta["io.modelcontextprotocol/serverInfo"],recordedAt:new Date().toISOString(),
      tools:tools.tools.map(t=>t.name),totalReady:all.structuredContent.total,unknownIdRejected:unknown.isError,
      calls:calls.map((request,i)=>({request,result:results[i+2].structuredContent})),
    },null,2));
  } else {
    console.log("Local MCP check passed. All three tools responded. Unknown ID rejected.");
    console.log("127757 · Paris local time");
    for(const item of library.structuredContent.sessions) console.log(item.start+"–"+item.end+" · ages "+item.minAge+"–"+item.maxAge+" · reservation "+item.booking);
    console.log("127493 · Paris local time");
    for(const item of city.structuredContent.sessions) console.log(item.start+"–"+item.end+" · "+item.minMonths+"–"+item.maxMonthsInclusive+" months · reservation "+item.booking);
    console.log("Citywide timetable candidates: "+all.structuredContent.total+". Recheck city records before visiting.");
  }
} catch {
  console.error("Check failed. Use Node.js 22.2+ and the complete, unmodified package. No network connection is needed.");
  process.exitCode=1;
}
