import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {ActionRegistry} from "../public/runtime/actions.js";
import {registerActions} from "../public/bridge/bridge-actions.js";
const json=async path=>JSON.parse(await readFile(new URL("../public/"+path,import.meta.url),"utf8"));
test("public listing action is declared by the main planner and its bridge",async()=>{
  const [m,n,b]=await Promise.all(["agent-manifest.json","accessslot_paris.network.json","bridge/agent-manifest.json"].map(json));
  assert.deepEqual(m.actions.agentTools,["prepare_review","inspect_listing"]);
  assert.ok(n.tools[0].tools.includes("website_inspect_listing"));
  assert.ok(n.tools.some(x=>x.toolbox==="website_inspect_listing"));
  assert.equal(b.actions.module,"./bridge-actions.js");
});
test("caller has only a read-only listing operation with no private fields",async ()=>{
  const list=[];
  registerActions({register:v=>list.push(v)});
  assert.equal(list.length,1);
  const [read]=list;
  assert.equal(read.effect,"read");
  assert.equal(read.availability,"bridge");
  assert.equal(read.name,"inspect_listing");
  assert.deepEqual(read.callerOrigins,["*"]);
  const registry=new ActionRegistry();
  const action=registry.register({base:"https://planner.invalid",network:"accessslot_paris"},read);
  for(const args of [{eventId:"127757",age:7},{eventId:""},{eventId:"12345678901"},{eventId:127757}]) {
    assert.throws(()=>registry.prepare({kind:"action",action,arguments:args}));
  }
  for (const eventId of ["127757?name","-1","127757\n","12.34","1 2","1e5","１２"]) {
    await assert.rejects(read.execute({eventId}),/public event ID/i);
  }
});
