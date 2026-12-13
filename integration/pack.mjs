// Deterministic, allowlisted ZIP. No package-manager hooks or external binaries.
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {parseArgs} from "node:util";
import {deflateRawSync,crc32} from "node:zlib";
import {createHash} from "node:crypto";
import {call,paths} from "./tools.mjs";
const {values}=parseArgs({options:{out:{type:"string"}}});
const root=fileURLToPath(new URL("../",import.meta.url));
const dest=resolve(root,values.out || ".checks/integration/accessslot-mcp.zip");
if(!dest.endsWith(".zip"))throw Error("Supply a .zip output path.");
const sha=buffer=>createHash("sha256").update(buffer).digest("hex");
const files=new Map();
const hashList={};
for(const name of ["server.mjs","tools.mjs","check.mjs","config.mjs","client.py","README.md","NOTICE.md"]) {
  files.set(name,readFileSync(new URL(name,import.meta.url)));
}
for(const path of paths){
  const data=readFileSync(new URL("../public/"+path,import.meta.url));
  hashList[path]=sha(data);
  files.set("data/"+path,data);
}
for(const [tool,args] of [["inspect_listing",{eventId:"127757"}],["read_sessions",{eventId:"127757"}],["find_sessions",{limit:10}]]){
  const result=call(tool,args);
  if(result.isError || tool==="find_sessions" && !result.structuredContent.total)throw Error("Public data validation failed: "+tool);
}
files.set("checksums.json",Buffer.from(JSON.stringify(hashList,null,2)+"\n"));
function u16(n){const b=Buffer.alloc(2);b.writeUInt16LE(n);return b;}
function u32(n){const b=Buffer.alloc(4);b.writeUInt32LE(n);return b;}
const body=[],directory=[];
let offset=0;
for(const [path,data] of files){
  const name=Buffer.from("accessslot-mcp/"+path);
  const compressed=deflateRawSync(data,{level:9});
  const metadata=[u16(20),u16(0x800),u16(8),u16(0),u16(33),u32(crc32(data)),u32(compressed.length),u32(data.length),u16(name.length),u16(0)];
  const local=Buffer.concat([u32(0x04034b50),...metadata,name]);
  body.push(local,compressed);
  directory.push(Buffer.concat([u32(0x02014b50),u16(20),...metadata,u16(0),u16(0),u16(0),u32(0),u32(offset),name]));
  offset+=local.length+compressed.length;
}
const central=Buffer.concat(directory);
const zip=Buffer.concat([...body,central,u32(0x06054b50),u16(0),u16(0),u16(files.size),u16(files.size),u32(central.length),u32(offset),u16(0)]);
mkdirSync(dirname(dest),{recursive:true});
writeFileSync(dest,zip);
console.log(JSON.stringify({artifact:"accessslot-mcp.zip",files:files.size,bytes:zip.length,sha256:sha(zip)}));
