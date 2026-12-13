import { copy } from './words.mjs';
import { createRun, activeClock, tasks, beginNext, record, stop, classify, validate, issueDraft, allowedToShare } from './study.mjs';

const $=s=>document.querySelector(s);
const root=$('#root');
const locale=new URL(location.href).searchParams.get('lang');
let lang=['fr','en'].includes(locale)?locale:navigator.language?.startsWith('fr')?'fr':'en';
let run, frame, ui, started, step, observed, view, sampleWait;
const clock=activeClock();
const listen=(id,fn)=>{const el=document.getElementById(id);if(el)el.addEventListener('click',fn);};
const focus=id=>document.getElementById(id)?.focus({preventScroll:true});
function top(active=false){
 ui=copy[lang];
 document.title=ui.name+' · AccessSlot Paris';document.documentElement.lang=lang;
 return `<header><div class="brand"><img src="../book.svg" width="32" height="32" alt="">AccessSlot <em>Paris</em></div>
 ${active?`<button type="button" class="plain" id="exit">${ui.delete}</button>`:
 `<nav aria-label="Language / Langue"><button id="en" lang="en" aria-pressed="${lang==='en'}">English</button><button id="fr" lang="fr" aria-pressed="${lang==='fr'}">Français</button></nav>`}</header>`;
}
function cleanup(){
 clearTimeout(sampleWait);clock.pause();started=false;
 frame?.remove();frame=null;run=null;observed=false;
}
function welcome(erased=false){
 cleanup();root.className='intro';
 root.innerHTML=top()+`<main id="intro"><section class="night"><p>${ui.kicker}</p>
 <h1 tabindex="-1" id="title">${ui.welcome}</h1><p class="lead">${ui.lead}</p></section>
 <section class="introCols"><div><h2>${ui.agenda}</h2><ol>${ui.steps.map(text=>'<li>'+text+'</li>').join('')}</ol></div>
 <div class="invite">${erased?`<p role="status" class="ok">${ui.gone}</p>`:''}
 <h2>${ui.invite}</h2><p>${ui.guide}</p><p class="subtle">${ui.local}</p>
 ${lang==='fr'?'<p class="subtle">'+ui.help+'</p>':''}
 <div class="actions"><button class="primary" id="start">${ui.start}</button><a href="../">${ui.back}</a></div></div></section></main>`;
 for(const code of ['en','fr'])listen(code,()=>{lang=code;welcome();focus(code);});
 listen('start',start);
 if(erased)focus('title');
}
function viewPlanner(show){
 view=show;root.classList.toggle('showPlanner',show);
 const previous=frame.contentDocument?.querySelector('#sheet[open]')&&!observed;
 const instruction=(previous?ui.close+' ':'')+ui.questions[step].path;
 $('#mobileHelp').textContent=instruction;
 $('#mobileAction').textContent=show?ui.return:ui.open;
 if(show){window.scrollTo(0,0);frame.focus({preventScroll:true});}else focus('taskName');
}
function reportAction(done){
 if(!started||observed||!done)return;
 observed=true;
 $('#progressNote').textContent='✓ '+ui.recorded;
 $('#progressNote').classList.add('ok');
 $('#mobileStatus').textContent='✓ '+ui.recorded;
 $('#closeHint').hidden=true;$('#mobileHelp').textContent=ui.questions[step].path;
}
function watch(frameDoc){
 // Observe the displayed outcome after a visitor opens a real session, without
 // copying input values into the record or changing the planner.
 frameDoc.addEventListener('close',()=>{
  if(!started)return;
  $('#closeHint').hidden=true;$('#mobileHelp').textContent=ui.questions[step].path;
 },true);
 frameDoc.addEventListener('click',event=>{
  if(!started||observed||!event.isTrusted)return;
  const slot=event.target.closest('button[data-detail]')?.dataset.detail;
  if(!slot)return;
  const current=run,task=step;
  setTimeout(()=>{
   if(!started||current!==run||task!==step)return;
   const query=s=>frameDoc.querySelector(s);
   const sheet=query('#sheet[open]');
   if(!sheet?.querySelector('dl'))return;
   const readField=name=>Array.from(sheet.querySelectorAll('dt')).find(n=>n.textContent===name)?.nextElementSibling?.textContent;
   const family=query('#childAge')?.value==='8'&&query('#pmr')?.checked&&query('#bufferMinutes')?.value==='30'&&query('.fixed')?.textContent.includes('21:05');
   if(!family)return;
   if(step===0)reportAction(slot==='127757-2000'&&readField('Age range')==='11–111');
   if(step===1)reportAction(slot==='127396-1930'&&query('#revertShift')&&query('#busyEnd')?.value==='19:00'&&!!sheet.querySelector('.yes'));
   if(step===2)reportAction(slot==='127396-1930'&&query('#signLanguage')?.checked&&readField('Sign language')==='Unknown');
  },0);
 },true);
}
function loadError(){
 cleanup();root.className='intro';root.innerHTML=top(true)+`<main><p role="alert">${ui.error}</p><button class="primary" id="restart">${ui.retry}</button></main>`;
 listen('restart',start);listen('exit',()=>welcome(true));
}
function start(){
 cleanup();root.className='live';
 root.innerHTML=top(true)+`<main class="workspace"><aside id="panel"><p role="status">${ui.wait}</p></aside>
 <section class="viewer" aria-label="${ui.planner}"><div class="mobileGuide"><p id="mobileHelp"></p><span id="mobileStatus" class="ok" role="status"></span></div></section>
 <button id="mobileAction" class="secondary" type="button" disabled></button></main>`;
 listen('exit',()=>welcome(true));listen('mobileAction',()=>viewPlanner(!view));
 const el=frame=document.createElement('iframe');
 el.id="planner";el.title=ui.planner;el.referrerPolicy='no-referrer';
 el.addEventListener('load',()=>{
  if(el!==frame)return;
  const doc=el.contentDocument;
  if(!doc)return loadError();
  const poll=()=>{
   if(el!==frame)return;
   if(doc.querySelector('#childAge')?.value==='8'&&doc.querySelector('.fixed')&&doc.querySelector('button[data-detail="127757-2000"]')){
    clearTimeout(sampleWait);
    watch(doc);
    run=createRun(lang,navigator.webdriver===true);
    step=0;started=true;question();return;
   }
   setTimeout(poll,90);
  };
  poll();
 },{once:true});
 sampleWait=setTimeout(()=>{if(frame===el&&!started)loadError();},14000);
 el.src='../?case=family&trial=1';
 $('.viewer').append(el);
}
function question(){
 const q=ui.questions[step],task=tasks[step]; observed=false;
 const panel=$('#panel');
 const previous=!!frame.contentDocument?.querySelector('#sheet[open]');
 panel.innerHTML=`<div class="count"><span>${ui.step} ${step+1} ${ui.of} 3</span><span id="progressNote" role="status">${ui.pending}</span></div>
 <h1 tabindex="-1" id="taskName">${q.title}</h1><p class="instruction">${q.path}</p>
 <p id="closeHint" class="hint" ${previous?'':'hidden'}>${ui.close}</p><p class="hint">${q.hint}</p>
 <fieldset><legend>${q.prompt}</legend>
 ${task.options.map((key,i)=>`<label class="choice"><input type="radio" name="choice" value="${key}"><span>${q.options[i]}</span></label>`).join('')}</fieldset>
 <p class="hint">${ui.answer}</p>
 <div class="taskActions"><button id="next" class="primary" disabled>${step===2?ui.finish:ui.continue}</button><button class="plain" id="skip">${ui.skip}</button>
 <button class="plain stop" id="stop">${ui.stop}</button></div>`;
 $('#mobileAction').disabled=false;$('#mobileStatus').textContent='';
 viewPlanner(false);
 panel.scrollTop=0;window.scrollTo(0,0);
 clock.start();if(document.hidden)clock.pause();
 $('fieldset').addEventListener('change',()=>{$('#next').disabled=!$('input:checked');});
 listen('next',()=>advance('answer'));listen('skip',()=>advance('skip'));listen('stop',()=>advance('stop'));
}
function advance(action){
 const answer=$('input:checked')?.value;
 if(action==='answer'&&!answer)return;
 clock.pause();
 if(action==='stop')stop(run,observed,clock.seconds());
 else record(run,action==='answer'?answer:null,observed,clock.seconds());
 if(run.status!=='active')return results();
 // A participant may still be reading a modal. Leave the planner unchanged.
 beginNext(run);step++;question();
}
function results(){
 if(!validate(run))return loadError();
 started=false;frame.remove();frame=null;root.className='summary';
 root.innerHTML=top(true)+`<main><h1 tabindex="-1" id="done">${run.status==='finished'?ui.results:ui.partial}</h1><p>${ui.overview}</p>
 <div class="resultCols"><section>${run.tasks.map((t,i)=>{
 const q=ui.questions[i],answer=q.options[tasks[i].options.indexOf(t.answer)];
 return `<article><div class="count"><b>${i+1} · ${ui.steps[i]}</b><span>${t.seconds===null?'':t.seconds+' '+ui.seconds}</span></div>
 <p>${answer?ui.choices+' · '+answer:ui.status[t.status]}</p>
 ${t.status==='unseen'?'':`<span class="${t.observed?'ok':'subtle'}">${t.observed?'✓ '+ui.recorded:ui.pending}</span><p class="hint">${q.why}</p>`}</article>`;
 }).join('')}</section>
 <section class="output"><h2>${ui.optional}</h2><p>${ui.explain}</p>
 ${run.mode==='automation'?`<p>${ui.auto}</p>`:`<label class="tick"><input type="checkbox" id="attest"><span>${ui.attest}</span></label>`}
 <p id="mode" role="status"></p>
 <details><summary>${ui.preview}</summary><pre id="json"></pre></details>
 <div class="actions"><button class="primary" id="download">${ui.download}</button><button id="restart" class="plain">${ui.again}</button></div>
 <details id="sharing" hidden><summary>${ui.public}</summary><p>${ui.privacy}</p><label class="tick"><input type="checkbox" id="consent"><span>${ui.check}</span></label>
 <button type="button" id="draft" class="secondary" disabled>${ui.draft}</button></details>
 </section></div></main>`;
 function update(){
  classify(run,$('#attest')?.checked===true);
  $('#mode').textContent=ui.mode[run.mode];
  $('#json').textContent=JSON.stringify(run,null,2);
  $('#sharing').hidden=run.mode!=='self-report';$('#sharing').open=false;
  $('#consent').checked=false;$('#draft').disabled=true;
 }
 $('#attest')?.addEventListener('change',update);update();
 $('#consent').addEventListener('change',()=>{$('#draft').disabled=!$('#consent').checked;});
 listen('draft',event=>{
  if(!event.isTrusted||!allowedToShare(run,$('#consent').checked,$('#sharing').open))return;
  window.open(issueDraft(run),'_blank','noopener,noreferrer');
 });
 listen('download',()=>{
  if(!validate(run))return;
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(run)+'\n'],{type:'application/json'}));
  a.download='family-trial-'+run.run+'.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 });
 listen('restart',start);listen('exit',()=>welcome(true));window.scrollTo(0,0);focus('done');
}
document.addEventListener('visibilitychange',()=>{
 if(!started)return;
 if(document.hidden)clock.pause();else clock.resume();
});
window.addEventListener('pagehide',()=>{if(run||frame)welcome(true);});
welcome();
