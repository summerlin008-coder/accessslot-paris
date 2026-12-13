import {cp,rm,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
await rm('dist',{recursive:true,force:true});
await cp('public','dist',{recursive:true});
execFileSync(process.execPath,['scripts/agent-build.mjs','--out','dist'],{stdio:'inherit'});
await writeFile('dist/.nojekyll','');
execFileSync(process.execPath,['integration/pack.mjs','--out','dist/accessslot-mcp.zip'],{stdio:'inherit'});
