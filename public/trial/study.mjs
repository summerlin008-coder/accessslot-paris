// This fixed schema never contains a calendar, URL, name, free text or wall-clock time.
export const protocol='accessslot-family-v1';
export const tasks=[
 {id:'age',options:['seven','eleven','all','unsure'],correct:'eleven'},
 {id:'change',options:['reserved','source','local','unsure'],correct:'local'},
 {id:'sign',options:['unknown','available','unavailable','unsure'],correct:'unknown'}
];
const matches=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join('|')===keys.split(' ').sort().join('|');
const okTime=n=>Number.isInteger(n)&&n>=0&&n<=3600;
const okId=id=>typeof id==='string'&&/^[0-9a-f]{16}$/.test(id);
const newId=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>n.toString(16).padStart(2,'0')).join('');
export function createRun(locale,automated,id=newId()){
 if(!['en','fr'].includes(locale)||!okId(id))throw Error('Invalid trial setup');
 return {protocol,run:id,mode:automated?'automation':'practice',locale,status:'active',
  tasks:tasks.map(({id},i)=>({id,status:i?'unseen':'active',answer:null,observed:false,seconds:null}))};
}
export function activeClock(read=()=>performance.now()){
 let from=null,elapsed=0;
 return {
  start(){elapsed=0;from=read();},
  resume(){if(from===null)from=read();},
  pause(){if(from!==null)elapsed+=Math.max(0,read()-from);from=null;},
  seconds(){return Math.min(3600,Math.round((elapsed+(from===null?0:Math.max(0,read()-from)))/1000));}
 };
}
function complete(r,status,answer,observed,seconds){
 const i=r.tasks.findIndex(t=>t.status==='active');
 if(r.status!=='active'||i<0||typeof observed!=='boolean'||!okTime(seconds)||
    !(answer===null||tasks[i].options.includes(answer)))throw Error('Invalid trial action');
 Object.assign(r.tasks[i],{status,answer,observed,seconds});
 if(status==='stopped')r.status='stopped';
 else if(i===tasks.length-1)r.status='finished';
}
export function record(r,answer,observed,seconds){
 complete(r,answer===null?'skipped':'answered',answer,observed,seconds);
}
export function stop(r,observed,seconds){ complete(r,'stopped',null,observed,seconds); }
export function beginNext(r){
 const next=r.tasks.find(t=>t.status==='unseen');
 if(!next||r.status!=='active'||r.tasks.some(t=>t.status==='active'))throw Error('No next task');
 next.status='active';
}
export const demonstrated=t=>t.status==='answered'&&t.observed&&tasks.find(task=>task.id===t.id)?.correct===t.answer;
export function validate(r){
 if(!matches(r,'protocol run mode locale status tasks')||r.protocol!==protocol||!okId(r.run)||
  !['en','fr'].includes(r.locale)||!['practice','automation','self-report'].includes(r.mode)||
  !Array.isArray(r.tasks)||r.tasks.length!==tasks.length||Object.keys(r.tasks).length!==tasks.length)return false;
 let stopped=false;
 for(let i=0;i<tasks.length;i++){
  const t=r.tasks[i];
  if(!matches(t,'id status answer observed seconds')||t.id!==tasks[i].id||typeof t.observed!=='boolean')return false;
  if(stopped){
   if(t.status!=='unseen'||t.answer!==null||t.observed||t.seconds!==null)return false;
   continue;
  }
  if(!okTime(t.seconds))return false;
  if(t.status==='answered'){
   if(!tasks[i].options.includes(t.answer))return false;
  }else if(t.answer!==null||!['skipped','stopped'].includes(t.status))return false;
  if(t.status==='stopped')stopped=true;
 }
 return r.status===(stopped?'stopped':'finished');
}
export function classify(r,selfReport){
 if(!validate(r))throw Error('Incomplete trial');
 if(r.mode!=='automation')r.mode=selfReport===true?'self-report':'practice';
}
export function allowedToShare(r,consent,open){
 return validate(r)&&r.mode==='self-report'&&consent===true&&open===true;
}
export function issueDraft(r){
 if(!validate(r)||r.mode!=='self-report')throw Error('Only voluntary self-reports may be shared');
 const url=new URL('https://github.com/summerlin008-coder/accessslot-paris/issues/new');
 url.searchParams.set('title','Family planner trial · feedback');
 url.searchParams.set('body','Voluntary self-report from the family planner trial. No personal information is required.\n\n```json\n'+JSON.stringify(r)+'\n```');
 return url.href;
}
