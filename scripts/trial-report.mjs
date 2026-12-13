// Local, read-only. A participant's checkbox is a self-report, never proof of a person.
import {readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {validate,demonstrated,tasks,protocol} from '../public/trial/study.mjs';

export function fingerprint(row){
 if(!validate(row))throw Error('Invalid response, check the trial schema');
 const data=[row.protocol,row.run,row.mode,row.locale,row.status,
  row.tasks.map(t=>[t.id,t.status,t.answer,t.observed,t.seconds])];
 return createHash('sha256').update(JSON.stringify(data)).digest('hex');
}
const median=values=>{
 const a=[...values].sort((x,y)=>x-y);
 return a.length?(a[Math.floor(a.length/2)]+a[Math.floor((a.length-1)/2)])/2:null;
};
export function aggregate(rows,witnessed=new Set()){
 const unique=new Map(),conflicts=new Set();
 const report={protocol,received:rows.length,duplicates:0,conflicts:0,practice:0,automation:0,unverified:0,
  observedRuns:0,finished:0,allDemonstrated:0,tasks:[],
  note:'Counts refer to runs. Only self-reports with a separate witness record enter task totals. Files cannot establish a unique human or prove attendance.'};
 for(const row of rows){
  const digest=fingerprint(row);
  if(unique.has(row.run)){
   if(unique.get(row.run).digest===digest)report.duplicates++;
   else conflicts.add(row.run);
  }else unique.set(row.run,{digest,row});
 }
 report.conflicts=conflicts.size;
 const included=[];
 for(const [id,{digest,row}] of unique){
  if(conflicts.has(id))continue;
  if(row.mode!=='self-report'){report[row.mode]++;continue;}
  if(!witnessed.has(digest)){report.unverified++;continue;}
  included.push(row);
 }
 report.observedRuns=included.length;
 report.finished=included.filter(r=>r.status==='finished').length;
 report.allDemonstrated=included.filter(r=>r.tasks.every(demonstrated)).length;
 report.tasks=tasks.map((task,i)=>{
  const attempts=included.map(r=>r.tasks[i]);
  const count=status=>attempts.filter(t=>t.status===status).length;
  return {id:task.id,started:attempts.length-count('unseen'),answered:count('answered'),
   skipped:count('skipped'),stopped:count('stopped'),unseen:count('unseen'),
   observed:attempts.filter(t=>t.observed).length,correct:attempts.filter(t=>t.answer===task.correct).length,
   demonstrated:attempts.filter(demonstrated).length,
   choices:Object.fromEntries(task.options.map(k=>[k,attempts.filter(t=>t.answer===k).length])),
   medianSeconds:median(attempts.filter(t=>t.status==='answered').map(t=>t.seconds))};
 });
 return report;
}
function read(path){
 const stat=statSync(path);
 if(!stat.isFile()||stat.size>65536)throw Error('Expected a small local result file');
 try{return JSON.parse(readFileSync(path,'utf8'));}catch{throw Error('Expected a valid JSON record');}
}
function cli(args){
 const files=[],witnessed=new Set();
 let hashes=false;
 for(let i=0;i<args.length;i++){
  if(args[i]==='--fingerprints')hashes=true;
  else if(args[i]==='--witnessed'){
   if(!args[i+1])throw Error('Pass a local array of independently witnessed digests');
   const list=read(args[++i]);
   if(!Array.isArray(list)||list.some(x=>typeof x!=='string'||!/^[a-f0-9]{64}$/.test(x)))throw Error('Invalid witness list');
   for(const digest of list)witnessed.add(digest);
  }else if(args[i].startsWith('--'))throw Error('See docs/trial.md for supported options');
  else files.push(args[i]);
 }
 const rows=files.map(read);
 const report=aggregate(rows,witnessed);
 if(hashes)report.inputs=rows.map((r,i)=>({input:i+1,mode:r.mode,digest:fingerprint(r)}));
 console.log(JSON.stringify(report,null,2));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{cli(process.argv.slice(2));}
 catch(e){console.error(e.code?'Unable to open a local input file':e.message);process.exitCode=1;}
}
