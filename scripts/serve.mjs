import {createServer} from 'node:http';
import {readFile,realpath} from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
const base=await realpath(process.argv[2]==='dist'?'dist':'public');
const port=process.argv.includes('--port')?Number(process.argv[process.argv.indexOf('--port')+1]):52186;
const types={'.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.html':'text/html','.json':'application/json','.png':'image/png'};
for(const p of [port,port+1])createServer(async(req,res)=>{
  try {
    const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const file=await realpath(resolve(base,'.'+path+(path.endsWith('/')?'index.html':'')));
    if(!file.startsWith(base+sep)) throw Error();
    const body=await readFile(file);
    res.writeHead(200,{'Access-Control-Allow-Origin':'*','Content-Type':(types[extname(file)]||'text/plain')+';charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
    res.end(body);
  }catch{res.writeHead(404);res.end('Not found');}
}).listen(p,'127.0.0.1',()=>console.log('http://127.0.0.1:'+p+'/'));
