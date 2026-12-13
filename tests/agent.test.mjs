import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { loadPeer, runAgent } from "../public/agent/adapter.mjs";
import { ActionRegistry } from "../public/runtime/actions.js";
import { AgentNetwork, validateNetwork } from "../public/runtime/kernel.js";
import { registerActions } from "../public/agent/site-actions.js";
import { registerActions as share } from "../public/partner/bridge/bridge-actions.js";

const json = async path => JSON.parse(await readFile(new URL("../public/"+path, import.meta.url),"utf8"));
const eventId = "127757";
test("both public graphs resolve, use a front agent and match their public manifest", async () => {
  for (const prefix of ["", "partner/"]) {
    const manifest = await json(prefix+"agent-manifest.json");
    const entry = manifest.networks[0];
    const graph = await json(prefix+entry.hocon);
    const network = new AgentNetwork(graph,entry.name);
    assert.deepEqual(validateNetwork(network).errors, []);
    assert.equal(network.findFrontMan(),entry.front_man);
    assert.equal(manifest.llm_router.mock,false);
    assert.equal(graph.tools.filter(t => t.instructions).length, prefix ? 1 : 2);
    assert.equal(manifest.actions.version,1);
    assert.ok((await json(prefix+"links.json")).networks[entry.name]);
  }
});

test("missing key, invalid id and insecure model URL make no requests", async t => {
  let sent=0;
  t.mock.method(globalThis,"fetch",async () => { sent++; throw Error("unexpected fetch"); });
  await assert.rejects(runAgent({eventId}),/key/i);
  await assert.rejects(loadPeer({eventId:"127757?note=private"}),/event/i);
  await assert.rejects(runAgent({eventId,apiKey:"test",router:"http://not-local.invalid/v1",model:"small"}),/HTTPS/i);
  assert.equal(sent,0);
});

test("the partner offers one public read and never accepts free text or private constraints", () => {
  const ops=[]; share({register:x=>ops.push(x)});
  assert.equal(ops.length,1);
  assert.equal(ops[0].effect,"read");
  assert.equal(ops[0].availability,"bridge");
  assert.deepEqual(ops[0].callerOrigins,["*"]);
  assert.deepEqual(Object.keys(ops[0].inputSchema.properties),["eventId"]);
  const registry = new ActionRegistry();
  const scope = {base:"https://partner.invalid/path",network:"accessslot_public"};
  const action=registry.register(scope,ops[0]);
  assert.throws(()=>registry.prepare({kind:"action",action,arguments:{eventId,age:8}}),/unexpected/i);
  assert.throws(()=>registry.prepare({kind:"action",action,arguments:{eventId:"10101"}}),/invalid/i);
});

test("local tools cannot book or alter a calendar", async () => {
  const ops=[];
  registerActions({register:x=>ops.push(x)});
  assert.deepEqual(ops.map(x=>x.name),["prepare_review","inspect_listing"]);
  assert.ok(ops.every(op=>op.effect==="read" && op.availability==="local-only"));
  assert.equal(ops[0].effect,"read");
  assert.equal(ops[0].availability,"local-only");
  assert.equal((await ops[0].execute({eventId})).eventId,eventId);
});

test("public data holds only allowlisted evidence", async () => {
  const data=await json("partner/events.json");
  const pairs=data.sessions.filter(s=>s.eventId===eventId);
  assert.deepEqual(pairs.map(s=>[s.start,s.minAge]),[["18:30",7],["20:00",11]]);
  assert.equal(data.sessions.length,5);
  assert.match(JSON.stringify(data),/opendatacommons/);
  assert.doesNotMatch(JSON.stringify(data),/busyStart|adultAge|childAge|contact_mail|apiKey|busyEnd|bufferMinutes/);
});

test("do not expose a credential pasted into URL path or model name", async t => {
  let sent=0;
  t.mock.method(globalThis,"fetch",async()=>{sent++;throw Error("unexpected fetch");});
  const apiKey=crypto.randomUUID();
  for (const input of [{router:"https://api.example.com/v1/"+apiKey},{model:apiKey}]) {
    await assert.rejects(runAgent({eventId,apiKey,...input}),/provider key/i);
  }
  assert.equal(sent,0);
});
test("a cancelled turn cannot start a request", async t=>{
  let sent=0;
  t.mock.method(globalThis,"fetch",async()=>{sent++;throw Error("unexpected fetch");});
  const signal=AbortSignal.abort();
  await assert.rejects(loadPeer({eventId,signal}),/cancelled/i);
  await assert.rejects(runAgent({eventId,apiKey:"test",signal}),/cancelled/i);
  assert.equal(sent,0);
});
