import {test} from "node:test";
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {readFileSync,mkdirSync,writeFileSync,mkdtempSync,rmSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {inflateRawSync,crc32} from "node:zlib";
import {join,resolve,dirname,sep} from "node:path";
const root=fileURLToPath(new URL("../",import.meta.url));
test("deterministic ZIP is standalone, contains only allowlisted files and detects changed data",()=>{
  const scratch=join(root,".checks","integration");
  mkdirSync(scratch,{recursive:true});
  const temp=mkdtempSync(join(scratch,"unpack test "));
  try {
    const file=join(temp,"accessslot-mcp.zip");
    const build=()=>{
      execFileSync(process.execPath,[join(root,"integration","pack.mjs"),"--out",file],{cwd:temp,stdio:"pipe"});
      return readFileSync(file);
    };
    const data=build();
    assert.ok(data.equals(build()));
    const names=[];
    let pos=0;
    while(data.readUInt32LE(pos)===0x04034b50){
      const end=pos+30+data.readUInt16LE(pos+26);
      const name=data.subarray(pos+30,end).toString();
      const file=resolve(temp,name);
      assert.ok(file.startsWith(temp+sep));
      const size=data.readUInt32LE(pos+18);
      const payload=inflateRawSync(data.subarray(end,end+size));
      assert.equal(crc32(payload),data.readUInt32LE(pos+14));
      mkdirSync(dirname(file),{recursive:true});
      writeFileSync(file,payload);
      names.push(name);
      pos=end+size;
    }
    assert.equal(data.readUInt32LE(pos),0x02014b50);
    const required=["server.mjs","tools.mjs","client.py","config.mjs","check.mjs","NOTICE.md","README.md","checksums.json",
      "data/listing/index.json","data/partner/events.json","data/city/data.json"];
    assert.deepEqual(names.sort(),required.map(s=>"accessslot-mcp/"+s).sort());
    const folder=join(temp,"accessslot-mcp");
    const start=filename=>spawnSync(process.execPath,[join(folder,filename)],{cwd:temp,encoding:"utf8",timeout:8000});
    assert.equal(start("check.mjs").status,0);
    assert.deepEqual(JSON.parse(start("config.mjs").stdout).mcpServers["accessslot-paris"].args,[join(folder,"server.mjs")]);
    writeFileSync(join(folder,"data/city/data.json"),"{}");
    const refused=start("check.mjs");
    assert.equal(refused.status,1);
    assert.match(refused.stderr,/missing|failed/i);
  } finally {
    rmSync(temp,{recursive:true,force:true});
  }
});
