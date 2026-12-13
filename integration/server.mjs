#!/usr/bin/env node
// A client starts this child process. It only reads local, fixed public snapshots.
import {once} from "node:events";
import {tools,call} from "./tools.mjs";

const modern="2026-07-28";
const legacy=["2025-11-25","2025-06-18"];
const protocolKey="io.modelcontextprotocol/protocolVersion";
const capabilitiesKey="io.modelcontextprotocol/clientCapabilities";
const implementation={name:"accessslot-paris",version:"1.0.0"};
const capabilities={tools:{listChanged:false}};
const instructions="Dated public evidence for Paris on 23 January 2027. Never supply names, personal schedules, ages, contacts or keys. Check the city source and reserve with the venue separately.";
const cache={ttlMs:60000,cacheScope:"public"};
const record=o=>o!==null && typeof o==="object" && !Array.isArray(o);
const only=(obj,keys)=>Object.keys(obj).every(key=>keys.includes(key));
const error=(id,code,message,data)=>({jsonrpc:"2.0",id,error:{code,message,...(data?{data}:{})}});
const invalid=id=>error(id,-32602,"Invalid parameters.");
let initialized=false,ready=false,windowStart=performance.now(),requests=0;

function handle(message){
  if(!record(message) || message.jsonrpc!=="2.0" || typeof message.method!=="string") {
    return error(null,-32600,"Invalid request.");
  }
  if(!Object.hasOwn(message,"id")){
    if(message.method==="notifications/initialized" && initialized)ready=true;
    return; // JSON-RPC notifications do not get replies.
  }
  const {id,method,params={}}=message;
  if(!(Number.isSafeInteger(id) || typeof id==="string" && id.length<=256))return error(null,-32600,"Invalid request ID.");
  if(!only(message,["jsonrpc","id","method","params"]) || !record(params))return invalid(id);
  const metadata=params._meta;
  if(metadata!==undefined && !record(metadata))return invalid(id);
  const version=metadata?.[protocolKey];
  const isModern=version!==undefined;
  const reply=result=>({jsonrpc:"2.0",id,result:isModern?{
    resultType:"complete",_meta:{"io.modelcontextprotocol/serverInfo":implementation},...result,
  }:result});
  if(isModern){
    if(typeof version!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(version) || !record(metadata[capabilitiesKey]))return invalid(id);
    if(version!==modern)return error(id,-32022,"Unsupported protocol version",{supported:[modern,...legacy],requested:version});
  } else if(method==="initialize"){
    if(!record(params.capabilities) || !record(params.clientInfo) || typeof params.protocolVersion!=="string")return invalid(id);
    initialized=true;
    ready=false;
    return reply({protocolVersion:legacy.includes(params.protocolVersion)?params.protocolVersion:legacy[0],serverInfo:implementation,capabilities,instructions});
  } else if(!initialized || !ready && method!=="ping")return invalid(id);
  if(method==="server/discover" && isModern) {
    if(!only(params,["_meta"]))return invalid(id);
    return reply({supportedVersions:[modern,...legacy],capabilities,instructions,...cache});
  }
  if(method==="ping")return reply({});
  if(method==="tools/list"){
    if(!only(params,["_meta","cursor"]) || params.cursor!=null && params.cursor!=="")return invalid(id);
    return reply({tools,...(isModern?cache:{})});
  }
  if(method==="tools/call"){
    if(!only(params,["name","arguments","_meta"]) || !tools.some(t=>t.name===params.name))return invalid(id);
    if(performance.now()-windowStart>60000){windowStart=performance.now();requests=0;}
    if(++requests>240)return reply({isError:true,content:[{type:"text",text:"Local request limit reached. Retry in one minute."}]});
    return reply(call(params.name,params.arguments===undefined?{}:params.arguments));
  }
  return error(id,-32601,"Method not found.");
}

const maxLine=65536;
const decoder=new TextDecoder("utf-8",{fatal:true});
function parse(bytes) {
  try {
    const line=decoder.decode(bytes);
    const message=JSON.parse(line);
    const tokens=s=>(s.match(/"(?:[^"\\]|\\.)*"/g)||[]).length;
    if(tokens(line)!==tokens(JSON.stringify(message)))return error(null,-32600,"Duplicate properties are not accepted.");
    return handle(message);
  } catch {return error(null,-32700,"Invalid JSON.");}
}
async function write(message) {
  if(message && !process.stdout.write(JSON.stringify(message)+"\n"))await once(process.stdout,"drain");
}
// Enforce the byte limit before parsing and discard the rest of oversized lines.
let pending=Buffer.alloc(0),overflow=false;
for await (const chunk of process.stdin) {
  let offset=0;
  while(offset<chunk.length){
    const newline=chunk.indexOf(10,offset);
    const part=chunk.subarray(offset,newline===-1?chunk.length:newline);
    if(pending.length+part.length>maxLine)overflow=true;
    if(!overflow)pending=Buffer.concat([pending,part]);
    if(newline===-1)break;
    await write(overflow?error(null,-32600,"Message too large."):parse(pending));
    pending=Buffer.alloc(0); overflow=false;
    offset=newline+1;
  }
}
if(pending.length || overflow)await write(overflow?error(null,-32600,"Message too large."):parse(pending));
