import { CATALOG as data, DEFAULTS, calendar, verifyEvent } from './engine/schedule.js';
import {evaluatePlan,analyzePlan,parseBusyICS,MAX_BUSY,MAX_ICS_BYTES} from './engine/planning.js';
import {reconcile,publicReceipt} from './reconcile.js';
const $=s=>document.querySelector(s), sheet=$('#sheet'), sessions=data.sessions;
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const trialMode=new URLSearchParams(location.search).get('trial')==='1';
if(trialMode)document.documentElement.classList.add('trialMode');
let pending;
let modalSlot=null, lastShift=null, proposal=null, imported=null, stageImport=0, batch=null;
const initial=()=>({...DEFAULTS,allowReservation:true,busy:[{start:DEFAULTS.busyStart,end:DEFAULTS.busyEnd}]});
const timeId=(i,k)=>'busy'+(k==='start'?'Start':'End')+(i||'');
let zh=false,p=initial(), plan=null, audit=null, controller, restoreFocus;
const status=new Map(), t=(en,cn)=>zh?cn:en, label=s=>zh?s.titleZh:s.title, age=s=>s.minAge+(s.maxAge===null?'+':'–'+s.maxAge);
const link=(url,txt)=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(txt)} ↗</a>`;
const book=s=>s.bookingRequired?t('Reservation required','需预约'):t('Reservation recommended','建议预约');
const access=v=>v===true?t('Listed','有'):v===false?t('Unavailable','无'):t('Unknown','未知');
const lookup=id=>sessions.find(s=>s.id===id);
const clock=v=>new Date(v).toLocaleTimeString('en-GB',{timeZone:'Europe/Paris'})+' CET';
const allFor=id=>sessions.filter(s=>s.eventId===id);
const num=time=>Number(time.slice(0,2))*60+Number(time.slice(3));
function outcome(s){
  const result=evaluatePlan(s,p);
  const live=status.get(s.eventId);
  if(live&&!live.ok){
    result.eligible=false;
    result.reasons.unshift({code:'source',message:live.message});
  }
  return result;
}
function why(s,r=outcome(s)){
  if(r.eligible&&r.gapMinutes===null)return t('No time conflict · ','无日程冲突 · ')+(s.childOnly?t('Children '+age(s)+' with an adult',age(s)+' 岁儿童须有成人陪同'):t('Ages '+age(s),age(s)+' 岁'));
  if(r.eligible&&s.childOnly)return t(`${r.gapMinutes} min clear · Children ${age(s)} with an adult`,`空档 ${r.gapMinutes} 分钟 · ${age(s)} 岁儿童须有成人陪同`);
  if(r.eligible)return t(`${r.gapMinutes} min clear · Ages ${age(s)}`,`空档 ${r.gapMinutes} 分钟 · ${age(s)} 岁`);
  const text={booking:'此场次要求预约',overlap:`与日程冲突 ${r.overlapMinutes} 分钟`,buffer:`仅有 ${r.gapMinutes} 分钟，需 ${p.bufferMinutes} 分钟`,age:`仅限 ${age(s)} 岁`,pmr:'活动页标注不支持行动不便者进入',pmr_unknown:'行动便利性未知',sign_language:'无手语接待',sign_language_unknown:'手语接待未知',child_required:`仅限 ${age(s)} 岁儿童及陪同成人`,invalid:'请检查当天时段、间隔和年龄',expired:'场次已开始',source:'请重新核查市政资料'};
  return r.reasons.map(x=>(zh&&text[x.code])||x.message).join(' · ');
}
function field(id,en,cn,type='number',attrs=''){
  return `<label>${t(en,cn)}<input type="${type}" id="${id}" value="${Number.isNaN(p[id])?'':p[id]??''}" required ${attrs}></label>`;
}
function hours(){
 const manual=p.busy.filter(x=>!x.locked),fixed=p.busy.filter(x=>x.locked);
 const field=(item,i,k)=>`<label>${k==='start'?t('Busy from','已有安排开始'):t('Until','结束')}<input type="time" id="${timeId(i,k)}" data-edge="${k}" data-index="${i}" aria-label="${t('Busy window ','已有安排 ')+(i+1)+' '+k}" value="${esc(item[k])}"></label>`;
 return `<div class="periods">${manual.map((item,i)=>`<div class="editTime">${field(item,i,'start')}${field(item,i,'end')}<button data-remove="${i}" aria-label="${t('Remove busy time ','移除时段 ')+(i+1)}" class="text">×</button></div>`).join('')}
 ${fixed.length?`<div class="fixed"><div class="spread"><b>${t('Imported · Locked','已导入 · 锁定')} (${fixed.length})</b><button class="text" id="clearImport">${t('Clear','清除')}</button></div><div>${fixed.map(x=>x.start+'–'+x.end).join(' · ')}</div></div>`:''}
 ${!p.busy.length?`<p>${t('No busy times','没有已有安排')}</p>`:''}</div>
 <div class="spread timeTools">${manual.length<5&&p.busy.length<MAX_BUSY?`<button class="text" id="addTime">＋ ${t('Busy time','时段')}</button>`:''}<button class="text" id="import">${t('Import calendar','导入日历')}</button></div>`;
}
function controls(){
  return `<div class="spread"><h2>${t('Your evening','你的晚间安排')}</h2><button class="text" id="reset">${t('Reset','重置')}</button></div>
  <div class="switch"><button id="solo" aria-pressed="${p.childAge===null}">${t('Solo adult','成人独自前往')}</button>
  <button id="family" aria-pressed="${p.childAge!==null}">${t('With a child','带孩子同行')}</button></div><button class="jump" id="jump"></button>
  <div class="pair">${field('adultAge','Adult age','成人年龄','number','min="18" max="125"')}
  ${p.childAge!==null?field('childAge','Child age','孩子年龄','number','min="0" max="17"'):'<div class="muted">'+t('One visitor','一位访客')+'</div>'}</div>
  <div class="group">${hours()}
  <label class="buffer">${t('Time between plans','所需间隔')}<select id="bufferMinutes">${[0,10,15,20,30,45,60,90,120].map(n=>`<option value="${n}" ${p.bufferMinutes===n?'selected':''}>${n} ${t('minutes','分钟')}</option>`).join('')}</select></label></div>
  <div class="group"><b>${t('Must have','必要条件')}</b>
  <label class="tick"><input type="checkbox" id="pmr" ${p.pmr?'checked':''}>${t('Reduced-mobility access','行动不便者可进入')}</label>
  <label class="tick"><input type="checkbox" id="signLanguage" ${p.signLanguage?'checked':''}>${t('Sign language reception','手语接待')}</label>
  <label class="tick"><input type="checkbox" id="noBooking" ${!p.allowReservation?'checked':''}>${t('Reservation optional','不强制预约')}</label></div>
  <p class="fine group">${t('Ages and busy times stay in this tab. You decide how much travel time you need.','年龄及忙闲信息仅留在此页。交通用时由你估算。')}</p>`;
}
function refresh(target){
 $('aside').innerHTML=controls();update();
 if(target)($(target)||$('#jump'))?.focus({preventScroll:true});
}
function importBusy(){
 imported=null;
 modal(t('Read busy times privately','在本机读取忙闲'),`<p>${t('Select a calendar file for 23 January. The browser keeps only busy times in Paris. Titles, locations and filenames stay out of the plan.','选择包括 1 月 23 日的日历文件。浏览器仅保留换算至巴黎的占用时段，标题、地点和文件名不进入行程。')}</p>
 <div class="tools"><button id="choose">${t('Open .ics file','打开 .ics 文件')}</button><button id="sample" class="primary">${t('Try sample calendar','试用示例日历')}</button></div>
 <input id="file" type="file" accept=".ics,text/calendar" hidden>
 <p class="fine">${t('One-off events up to 1 MB. Recurrences and embedded timezone definitions stop the import. Use a single-event UTC export if needed.','仅支持单次事件，文件上限 1 MB。遇到重复事件或内嵌时区定义将停止导入，可改用 UTC 单次事件。')}</p>
 <div id="importResult" role="status"></div><p>${link('./engine/example.ics',t('Synthetic sample file','合成示例文件'))}</p>`);
}
async function parseFile(file=null){
 const area=$('#importResult'),id=++stageImport;
 imported=null;
 area.textContent=t('Reading…','读取中…');
 try{
   if(file?.size>MAX_ICS_BYTES)throw Error(t('File exceeds 1 MB.','文件超过 1 MB。'));
   const source=file||await fetch('./engine/example.ics',{credentials:'omit'});
   if(!file&&!source.ok)throw Error('Sample unavailable. Retry.');
   const bytes=await source.arrayBuffer();
   const parsed=parseBusyICS(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
   if(id!==stageImport||!area.isConnected)return;
   if(!parsed.busy.length)throw Error(t('No busy time on this date. Nothing changed.','当日无已占用时间。未做更改。'));
   const incoming=parsed.busy.filter(a=>!p.busy.some(b=>b.locked&&b.start<=a.start&&b.end>=a.end));
   if(!incoming.length)throw Error(t('Nothing new to import. This time is already locked.','这些时段已锁定，无新增时段。'));
   if(incoming.length+p.busy.length>MAX_BUSY)throw Error(t('Too many intervals. Clear earlier imports.','时段过多。请先清除以往导入。'));
   imported=incoming;
   area.innerHTML=`<div class="note"><b>${file?t('Your file','你的文件'):t('Synthetic example','合成示例')} · ${t('Paris time','巴黎时间')}</b>
   <p class="lockedTimes">${imported.map(b=>b.start+'–'+b.end).join(' · ')}</p>
   <p>${parsed.total} ${t('events read','条记录')} · ${parsed.ignored} ${t('skipped','条跳过')}</p>
   <p class="fine">${t('Cancelled, transparent and out-of-day events do not block time. Imported times are locked. Existing blocks stay in place.','取消、透明、当日以外的事件不占时段。导入后锁定，不覆盖原有安排。')}</p></div>
   <button class="primary" id="useBusy">${t('Add locked time','加入锁定时段')}</button>`;
 }catch(e){
  if(id===stageImport&&area.isConnected)area.innerHTML=`<p class="no">${esc(e.message)} ${t('No data imported.','没有导入数据。')}</p>`;
 }
}
function suggest(){
 return analyzePlan(p,{blockedEventIds:[...status].filter(([,v])=>!v.ok).map(([id])=>id)}).changes;
}
function surrounding(s,busy){
 const start=num(s.start),end=num(s.end);
 const earlier=busy.map(b=>num(b.end)).filter(x=>x<=start),later=busy.map(b=>num(b.start)).filter(x=>x>=end);
 const before=earlier.length?start-Math.max(...earlier):null,after=later.length?Math.min(...later)-end:null;
 return `<div class="gaps"><span>${t('Before','之前')}<b>${before===null?'—':before+' min'}</b></span>
 <span>${t('Reading','阅读时间')}<b>${s.start}–${s.end}</b></span>
 <span>${t('After','之后')}<b>${after===null?'—':after+' min'}</b></span></div>`;
}
function previewChange(){
 proposal=suggest()[0];if(!proposal)return update();
 const {index,edge,session:s,from,to,after,before,minutes}=proposal;
 modal(t('Preview a time change','预览时间调整'),`<p>${label(s)} · ${s.start}–${s.end}<br>${s.venue}</p>
 <div class="timeMove"><span>${t('Busy time ','手动时段 ')}${index+1} · ${edge==='end'?t('Finish earlier','提前结束'):t('Start later','推迟开始')}</span>
 <div><s>${from}</s>　<b>${to}</b></div></div>
 <p>${t('This is the smallest change to one editable time. The group needs '+p.bufferMinutes+' minutes on either side.','一个可编辑端点的最小改动量为 '+minutes+' 分钟。')}</p>
 ${surrounding(s,proposal.busy)}<dl><dt>${t('Session ages','场次年龄')}</dt><dd>${s.childOnly?t('Child ','儿童 '):''}${age(s)}</dd>
 <dt>${t('Ages and access','年龄与无障碍要求')}</dt><dd>${t('Unchanged','保留')}</dd><dt>${t('Imported blocks','导入时段')}</dt><dd>${t('Unchanged','保留')}</dd></dl>
 <p class="fine">${t('Only the example in this tab will change. Decide whether the change is possible before planning a visit. Your calendar file will stay untouched.','只调整当前标签页的假设，出行前请确认能否调整。不会改写原日历文件。')}</p>
 <div class="tools"><button id="applyChange" class="primary">${t('Try this change','试用此调整')}</button><button id="keep">${t('Keep my times','保留原时间')}</button></div>`);
}
function render(){
  document.documentElement.lang=zh?'zh-CN':'en';
  $('#app').innerHTML=`<div class="wrap"><header><div class="brand"><img src="book.svg" alt=""><span>AccessSlot <em>Paris</em></span></div>
  <div class="tools"><a class="navCity" href="./city/">${t('Plan across Paris','全城规划')}</a><a class="deskLink" href="./trial/">${t('User trial','试用反馈')}</a><a class="deskLink" href="./listing/" target="_blank" rel="noopener">${t('Listing desk','活动筛查台')} ↗</a><button id="privacy" class="text">${t('How it works','如何使用')}</button><button class="text" id="lang">${t('中文','English')}</button></div></header>
  <section class="hero"><p class="date">${t('Saturday, 23 January 2027 · Paris time','2027 年 1 月 23 日，周六 · 巴黎时间')}</p><h1>${t('Reading Night in Paris','巴黎阅读之夜')}</h1>
  <p class="storyLead">${t('Can an eight-year-old join the late reading?','8 岁的孩子能听晚场吗？')} <a href="?case=family" target="_blank" rel="noopener">${t('Try the family example','试用亲子案例')} ↗</a></p></section>
  <nav class="mobileNav"><a href="./city/">${t('Plan across Paris','全城规划')}</a><a href="./trial/">${t('User trial','试用反馈')}</a><a href="./listing/">${t('Listing desk','活动筛查台')}</a></nav><main><aside>${controls()}</aside><section id="planner" aria-label="${t('Session results','场次核对结果')}"></section></main>
  <footer><p>${t('Derived from Ville de Paris, Que Faire à Paris ? · Snapshot 13 Dec 2026 · 5 sessions at 4 libraries.','来源为巴黎市活动目录 · 2026 年 12 月 13 日资料 · 4 家图书馆共 5 场。')}</p>
  ${link('./connect/',t('Use in another app','其他应用接入'))} ${link('./listing/',t('Listing desk · 121 events','活动筛查台 · 121 条记录'))} ${link(data.dataset,t('Source dataset','原始数据'))} ${link('engine/catalog.json',t('Reviewed data','已核实资料'))} ${link(data.license,'ODbL 1.0')} ${link('agent-manifest.json',t('Agent manifest','代理清单'))}<button id="how" class="text">${t('Privacy & method','隐私与核查方法')}</button></footer></div>`;
  update();
}
function track(a,b,css,text=''){
  a=Math.max(1080,a);b=Math.min(1320,b);
  if(!(b>a))return '';
  return `<span class="band ${css}" style="left:${(a-1080)/2.4}%;width:${(b-a)/2.4}%">${b-a>=30?text:''}</span>`;
}
function busyBands(){
 const parts=p.busy.map(b=>[num(b.start),num(b.end),b.locked]).filter(([a,b])=>a<b);
 const gaps=parts.map(([a,b])=>track(a-p.bufferMinutes,a,'space')+track(b,b+p.bufferMinutes,'space')).join('');
 return gaps+parts.map(([a,b,locked])=>track(a,b,'busy',locked?t('Locked','锁定'):t('Busy','已占用'))).join('');
}
function diagram(){
 return `<div class="scale" aria-hidden="true"><b>${t('Programme','活动清单')}</b><div class="ruler">${['18','19','20','21','22'].map(x=>'<span>'+x+':00</span>').join('')}</div><b>${t('Your result','核查结果')}</b></div>
 <div class="timeRow"><span>${t('Your calendar','你的日历')}</span><div class="lane" aria-hidden="true">${busyBands()}</div><span class="fine">${p.bufferMinutes} ${t('min buffer','分钟间隔')}</span></div>`;
}
const shortName=s=>s.venue.replace(/^Bibliothèque |^Médiathèque /,'');
function line(s){
 const r=outcome(s),a=num(s.start),b=num(s.end);
 const cuts=p.busy.flatMap(x=>num(x.start)<num(x.end)?[track(Math.max(a,num(x.start)),Math.min(b,num(x.end)),'cut')]:[]).join('');
 const first=(r.reasons.find(x=>!['overlap','buffer'].includes(x.code))||r.reasons[0])?.code;
 const compact={buffer:t('Short by '+(p.bufferMinutes-r.gapMinutes)+' min','还差 '+(p.bufferMinutes-r.gapMinutes)+' 分钟'),age:t('Ages ','年龄 ')+age(s),overlap:t(r.overlapMinutes+' min clash','冲突 '+r.overlapMinutes+' 分钟'),pmr:t('Mobility access','行动条件不符'),sign_language:t('No sign support','不提供手语'),sign_language_unknown:t('Sign language?','手语未知'),child_required:t('Child needed','须儿童同行'),source:t('Check source','资料待查'),invalid:t('Check inputs','输入待核'),expired:t('Started','已开始'),booking:t('Must reserve','须预约')};
 const verdict=r.eligible?t('Fits','符合')+(r.gapMinutes===null?'':' · '+r.gapMinutes+' min'):(compact[first]||t('Check','核对'))+(r.reasons.length>1?'  +'+(r.reasons.length-1):'');
 return `<article class="listing ${r.eligible?'fits':''}"><div class="identity"><h3>${esc(label(s))}</h3><span>${esc(shortName(s))}</span></div>
 <div class="timeBox"><div class="lane" aria-hidden="true">${track(a,b,r.eligible?'slot good':first==='buffer'?'slot amber':'slot locked')+cuts}</div>
 <span class="slotTime" style="--mid:${Math.min(84,Math.max(16,((a+b)/2-1080)/2.4))}%">${s.start}–${s.end}</span></div>
 <button data-detail="${s.id}" aria-label="${s.start} ${esc(label(s))} · ${esc(why(s,r))}"><span class="${r.eligible?'yes':first==='buffer'?'warn':'no'}">${r.eligible?'✓ ':''}${esc(verdict)}</span><span class="chev" aria-hidden="true">›</span></button>
 <p class="rowReason">${esc(why(s,r))}</p></article>`;
}
function alternatives(){
 const c=suggest()[0];
 if(!c)return `<p class="fine">${t('No single edit within 30 minutes preserves all requirements.','30 分钟内调整单个端点不足以满足全部要求。')}</p>`;
 return `<div class="recommend"><div><b>${t('One change could work','一处调整即可')} · ${c.minutes} ${t('min','分钟')}</b>
 <p>${t('Busy time ','手动时段 ')}${c.index+1} ${c.edge==='end'?t('ends at ','提前结束于 '):t('starts at ','推迟开始于 ')}${c.to} · ${c.session.start} ${label(c.session)}</p></div>
 <button id="previewChange">${t('Preview change','预览调整')}</button></div>
 <details class="alternative"><summary>${t('Why this change?','为什么这样调整？')}</summary>
 <p>${c.session.venue} · ${c.to} · ${t('Preserves your buffer, ages, locked events and access needs.','所有年龄、时间间隔、锁定时段和无障碍要求保持不变。')}</p>
 <button data-detail="${c.session.id}">${t('See current constraint','查看当前限制')}</button></details>`;
}
function decision(){
  const invalid=outcome(sessions[0]).reasons.some(x=>x.code==='invalid');
  if(invalid&&!plan)return `<div class="verdict none"><h3>${t('Check your inputs','请核查输入')}</h3><p>${t('Use valid ages and a start earlier than each end time.','年龄需有效，时段开始须早于结束。')}</p></div>`;
  const failed=sessions.find(s=>status.has(s.eventId)&&!status.get(s.eventId).ok);
  if(failed&&!plan&&!sessions.some(s=>outcome(s).eligible)){
    const issue=status.get(failed.eventId);
    return `<div class="verdict none"><h3>${t('City check needs attention','市政资料待复核')} · ${failed.venue}</h3><p>${esc(issue.message)}</p>
    <p class="fine">${t('Saving is paused for this listing. Other libraries can still be reviewed in Details.','此活动暂停保存。其他图书馆仍可通过详情核对。')}</p>
    <button data-detail="${issue.slotId}">${t('Review & retry','查看并重试')}</button></div>`;
  }
  if(plan){
    const s=lookup(plan.id), valid=outcome(s).eligible;
    return `<div class="verdict ${valid?'':'none'}"><h3>${valid?t('In your plan','已加入行程'):t('Your saved session needs review','已保存的场次需要复核')} · ${s.start}–${s.end}</h3><p>${label(s)} · ${s.venue}</p>
    <p>${valid?book(s)+' · '+t('No booking made','尚未预约'):esc(why(s))}</p>
    <p class="fine">${t('Checked with Paris Data at save','保存时已核实市政记录')} ${clock(plan.checkedAt)} · ${plan.ref}</p>
    <div class="tools" style="margin-top:10px">${valid?`<button id="export" class="primary">${t('Export calendar','导出日历')}</button>`:''}${!valid?`<button data-detail="${s.id}">${t('Review again','重新核查')}</button>`:''}<button id="undo">${t('Undo','撤销')}</button>${link(s.sourceUrl,t('Reservation info','预约说明'))}</div></div>`;
  }
  const fit=sessions.filter(s=>outcome(s).eligible),best=fit[0];
  return best?`<div class="verdict spread"><div><h3>${best.start} ${t('fits','符合条件')} · ${label(best)}</h3>
    <p>${best.eventId==='127757'?t('Georges Brassens','乔治·布拉桑馆'):best.venue} · ${book(best)}</p></div>
    <button class="primary" id="review" data-detail="${best.id}">${t('Review session','核对场次')}</button></div>`:
    `<div class="verdict none"><h3>${t('None of these five sessions fits','这五场均不符合条件')}</h3><p>${t('Your plan stays empty. Select a result for all reasons.','未添加行程。点击每场结果查看全部原因。')}</p>${alternatives()}</div>`;
}
function recordCity(s,result){
  const earlier=batch?.city.find(x=>x.eventId===s.eventId);
  if(earlier&&earlier.status!==result.status)batch=null;
  status.set(s.eventId,{...result,slotId:s.id});
}
function batchBanner(){
 if(!batch)return '';
 const {peer,city,count,ok}=batch;
 return `<div id="batchResult" class="${ok?'goodResult':'badResult'}">
 <div><b>${ok?t('✓ Four libraries checked','✓ 四馆已核实'):t('Incomplete check','核查不完整')} · ${count}/4</b>
 <p>${t('Partner reads','合作站相符')} ${peer.matched}/4 · ${t('Paris Data matches','市政记录相符')} ${city.filter(x=>x.ok).length}/4 · ${clock(city.at(-1)?.checkedAt||peer.finishedAt)}</p></div>
 <button id="evidence">${t('View evidence','查看依据')}</button></div>`;
}
function batchConsent({origin,networkUrl,eventIds}){
 return new Promise(resolve=>{
   pending=resolve;
   modal(t('Check four libraries?','核对四馆资料？'),`<p>${t('One permission for four public event numbers. These checks do not call a model.','本次授权仅限这四个公开活动编号，不调用模型。')}</p>
   <div class="note"><b>${eventIds.join(' · ')}</b>
   <p>${t('Read five sessions from the partner','从合作站读取五个场次')}<br><strong>${esc(origin)}</strong></p>
   <p>${t('Compare four city records','比对四份市政活动记录')}<br><strong>opendata.paris.fr</strong></p></div>
   <p>${t('Your calendar, ages and access needs stay here. The sites receive public identifiers and ordinary connection information.','日历、年龄和无障碍需求留在本机。站点只会收到公开编号和网络连接信息。')}</p>
   <details><summary>${t('Destination and fields','目的地与字段')}</summary><p class="fine">${esc(networkUrl)}<br>read_sessions · eventId<br>Paris Data · id, select</p></details>
   <div class="tools"><button id="deny">${t('Decline','拒绝')}</button><button class="primary" id="allow">${t('Allow once','允许一次')}</button></div>`);
   $('#deny').focus();
 });
}
async function scan(){
 if(controller)return;
 const op=controller=new AbortController();
 batch=null;audit=null;update();
 modal(t('Checking four libraries','核对四馆'),`<p>${t('Preparing the public request…','准备公开请求…')}</p>`);restoreFocus=$('#scan');
 const onStep=({phase,completed,total})=>{
   if(op.signal.aborted||phase==='consent')return;
   const city=phase==='city';
   if(!$('#progress')){
     modal(t('Checking four libraries','核对四馆'),`<div class="note"><p id="progressLabel" role="status"></p><progress id="progress" max="8"></progress></div><p class="muted">${t('Only public event numbers. No model calls.','仅核查公开活动编号，不调用模型。')}</p><button id="stop">${t('Cancel','取消')}</button>`);
   }
   $('#progress').value=completed+(city?4:0);
   $('#progressLabel').textContent=(city?t('Paris Data comparison','市政数据比对'):t('Partner checks','合作站核查'))+' · '+completed+'/'+total;
 };
 try{
   const result=await reconcile({consent:batchConsent,signal:op.signal,onStep});
   if(op.signal.aborted)return;
   if(!result.city.length){
     audit=`<span class="no">${esc(result.peer.message||result.peer.status)}</span> · ${t('Showing local rules.','当前显示本地规则结果。')}`;
   }else{
     batch=result;
     for(const item of result.city){
        const slot=allFor(item.eventId).find(s=>s.id===plan?.id)||allFor(item.eventId).find(s=>evaluatePlan(s,p).eligible)||allFor(item.eventId)[0];
        status.set(item.eventId,{...item,slotId:slot.id});
     }
   }
 }catch(error){if(!op.signal.aborted)audit=`<span class="no">${esc(error.message)} · ${t('Check the sources and retry.','请检查来源并重试。')}</span>`}
 finally{if(controller===op){controller=null;closeModal();update();($('#evidence')||$('#scan')).focus({preventScroll:true})}}
}
function evidence(){
 if(!batch)return;
 const {peer,city,ok}=batch;
 modal(t('Public evidence','公开核查记录'),`<p>${t('Partner snapshot compared with the published files. City records checked independently.','比对合作站快照与发布版本，并独立核对市政记录。')}</p>
 ${peer.ok?'':`<p class="no">${esc(peer.message||peer.status)}</p>`}
 <div class="reportList">${peer.entries.map(x=>{
   const live=city.find(c=>c.eventId===x.eventId), rows=allFor(x.eventId);
   const passed=live?.ok&&x.status==='matched';
   return `<section class="${passed?'passRow':'failedRow'}">
   <div class="spread"><b>${shortName(rows[0])}</b>${link(rows[0].sourceUrl,x.eventId)}</div>
   <span>${rows.map(s=>s.start).join(' / ')} · ${t('Partner','合作站')} ${x.status} · ${t('City','市政')} ${live?.status||'—'}</span>
   ${passed||(!peer.ok&&x.status==='skipped'&&live?.ok)?'':`<p class="no">${esc(live?.ok?x.message:live?.message||x.status)}</p>`}</section>`;
 }).join('')}</div>
 <p class="fine">${esc(peer.origin)} · ${t('Snapshot','快照')} ${data.retrievedAt.slice(0,10)}<br>${t('Release digest','版本摘要')} · ${esc(peer.version?.slice(0,16)||'—')}…</p>
 <p class="fine">${t('This receipt covers the last batch. It excludes personal inputs and booking information.','回执只记录上一次批量检查，不含个人输入或预约资料。')}</p>
 <div class="tools"><button id="report" class="primary">${t('Download receipt','下载回执')}</button>${link('./listing/',t('Inspect city listings','查看活动筛查台'))}</div>`);
}
function saveReport(){
 if(!batch)return;
 const url=URL.createObjectURL(new Blob([JSON.stringify(publicReceipt(batch),null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='AccessSlot-public-check.json';a.click();
 setTimeout(()=>URL.revokeObjectURL(url),8000);
}
function update(){

  $('#planner').innerHTML=`<div class="spread boardHeading"><div><h2>${t('Five sessions, four libraries','四家图书馆，五个场次')}</h2>
  <p class="muted">${t('Paris time · City snapshot from 13 Dec 2026','巴黎时间 · 市政快照 · 2026 年 12 月 13 日')}</p></div>
  <div class="tools"><button id="scan">${t('Check all four','核对四馆')}</button><button id="agent">${t('Run with agents','使用代理核查')}</button></div></div>
  ${batchBanner()}
  <div id="receipt" role="status">${audit||''}</div>
  ${lastShift?`<div class="undoShift"><span>${t('Local trial','本地假设')} · ${lastShift.from} → ${lastShift.to}</span><button id="revertShift" class="text">${t('Restore times','还原时间')}</button></div>`:''}${decision()}
  <div class="board">${diagram()}${sessions.slice(0,2).map(line).join('')}
  <details id="more" open><summary>${t('Other libraries','其他图书馆')} · ${sessions.slice(2).filter(s=>outcome(s).eligible).length} ${t('matched','场符合')}</summary>${sessions.slice(2).map(line).join('')}</details></div>
  <div class="tools under"><button class="text" id="peer">${t('Read Brassens only','只查乔治·布拉桑馆')}</button><button class="text" id="trace">${t('See a recorded run','查看代理记录')}</button><span class="fine">${t('Local rules · No ticket inventory','本地核查 · 不含余票')}</span></div>`;
  $('#announce').textContent=$('.verdict').innerText;
  $('#jump').classList.toggle('none',$('.verdict').classList.contains('none'));
  $('#jump').textContent=$('.verdict h3').textContent+' ↓';
}
render();
async function loadFamilyExample(){
  const id=++stageImport;
  modal('Family example','<p>Reading the local example calendar…</p>');
  try{
    const file=await fetch('./engine/example.ics',{credentials:'omit',signal:AbortSignal.timeout(9000)});
    if(!file.ok)throw Error();
    const prepared=parseBusyICS(await file.text());
    if(id===stageImport){
      p.childAge=8;p.busy.push(...prepared.busy);closeModal();refresh();
      audit=trialMode?'<b>Synthetic calendar · Age 8</b>':'<b>Synthetic calendar · Age 8</b><p>Two busy times. Keep a 30-minute gap. Choose Check all four, then preview the smallest change.</p>';
      update();
    }
  }catch{if(id===stageImport){closeModal();audit='<span class="no">Example failed to load. Use Import calendar to try again.</span>';update()}}
}

function modal(title,html){
  sheet.innerHTML=`<div class="spread"><h2 id="modalTitle">${esc(title)}</h2><button type="button" id="close" class="text" aria-label="${t('Close','关闭')}">✕</button></div>${html}`;
  if(!sheet.open){restoreFocus=document.activeElement===document.body?($('#scan')||$('#peer')):document.activeElement;sheet.showModal();}else $('#close')?.focus({preventScroll:true});
  sheet.scrollTop=0;
}
async function showTrace(){
  try{
    const response=await fetch('./example-run.json',{credentials:'omit'});
    if(!response.ok)throw Error();
    const run=await response.json();
    modal(t('Recorded agent run','代理实测记录'),`<p>${esc(run.model)} · ${run.date} · ${t('Saved local test','已保存的本机测试')}</p>
    <p class="note">${t('Event 127757 · This example does not run a model or change your plan.','活动 127757 · 这份记录不会调用模型或改动你的日程。')}</p>
    <ol class="steps">${run.steps.map(x=>'<li>'+esc(x)+'</li>').join('')}</ol>
    <p><strong>${run.modelCalls} ${t('model calls','次模型调用')} · ${esc(run.focus)}</strong></p>
    <p>${esc(run.answer)}</p><p class="fine">${t('Model chose a focus. The browser rendered verified facts from the read receipt.','模型选择核查重点，浏览器按回执展示已经核对的事实。')}</p>
    <button class="primary" id="tryRead">${t('Check partner site','核对合作站资料')}</button>`);
  }catch{modal(t('Example unavailable','记录不可用'),'<p>'+t('Reload and try again.','请刷新后重新尝试。')+'</p>')}
}

function closeModal(){
  stageImport++; imported=null; proposal=null;
  const interrupted=Boolean(controller);
  if(pending) pending(false);
  pending=null;
  controller?.abort(); controller=null;
  sheet.close();sheet.replaceChildren();
  if(interrupted){
    audit='<span class="no">'+t('Cancelled. No change was saved.','已取消，没有保存改动。')+'</span>';update();
  }
  const fallback=modalSlot||restoreFocus?.dataset.detail||plan?.id;
  const old=restoreFocus?.isConnected?restoreFocus:document.getElementById(restoreFocus?.id);
  const same=fallback?document.querySelector('article button[data-detail="'+fallback+'"]'):null;
  (old||same||$('#undo')||$('#peer'))?.focus({preventScroll:true});modalSlot=null;
}
sheet.addEventListener('cancel',e=>{e.preventDefault();closeModal()});
function details(s){
  modalSlot=s.id;
  const r=outcome(s), prior=status.get(s.eventId);
  const fields=[[t('Age range','年龄范围'),(s.childOnly?t('Child ','儿童 '):'')+age(s)],[t('Reduced mobility','行动不便者可进入'),access(s.pmr)],[t('Sign language','手语接待'),access(s.signLanguage)],[t('Hearing support','听障支持'),access(s.deaf)],[t('Visual support','视障支持'),access(s.blind)]];
  modal(label(s),`<p><strong>${t('23 Jan 2027','2027 年 1 月 23 日')} · ${s.start}–${s.end} CET</strong><br>${s.venue}<br>${s.address}</p>
  <p class="${r.eligible?'yes':'no'}">${esc(why(s))}</p><dl>${fields.map(([a,b])=>`<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>
  ${s.eventId==='127757'?`<p class="muted">${t('The listing says “all ages”. Its session notes set different limits for each reading.','活动总标签为全年龄，单场详情另有两组年龄限制。')}</p>`:''}
  <p>${s.free?t('Free admission','免费'):t('Check price','请核实价格')} · ${book(s)} · ${link(s.sourceUrl,t('City listing','活动原文'))}</p>
  ${trialMode?'<p class="fine">Saving affects only this tab. No place will be reserved.</p>':''}<div class="note fine">${t('A fresh check sends the public event number to Paris Data. Saving affects only this tab. No place will be reserved.','实时复核会向巴黎市公开数据平台发送活动编号。保存只影响本标签页，不会代你预约。')}</div>
  <p id="live" tabindex="-1" class="fine" role="status">${prior?esc(prior.message)+' '+clock(prior.checkedAt):t('City snapshot · 13 Dec 2026','市政资料快照 · 2026 年 12 月 13 日')}</p>
  <div class="tools actionRow">${r.eligible&&!plan?`<button class="primary" id="confirm" data-session="${s.id}">${t('Verify & add to plan','核实并加入行程')}</button>`:''}
  <button id="check" data-session="${s.id}">${t('Check city data','核对市政数据')}</button></div>
  ${plan?`<p class="fine">${t('Undo your current choice before adding another.','如想换场，请先撤销当前行程。')}</p>`:''}`);
}
async function checkCity(s,save){
  if(controller)return;
  const op=controller=new AbortController();
  $('#live').textContent=t('Checking the city record…','正在核对市政记录…');
  for(const el of sheet.querySelectorAll('[data-session]'))el.disabled=true;
  const result=await verifyEvent(s.eventId,{signal:op.signal});
  if(op.signal.aborted)return;
  controller=null;
  recordCity(s,result);
  if(save&&result.ok&&outcome(s).eligible&&!plan){
    plan={id:s.id,checkedAt:result.checkedAt,ref:'AS-'+crypto.randomUUID().slice(0,8)};
    closeModal();update();$('#undo').focus();
  }else{update();details(s);$('#live').focus();}
}
async function download(){
  if(!plan||controller)return;
  const ref=plan.ref,s=lookup(plan.id);
  if(!outcome(s).eligible)return update();
  const op=controller=new AbortController();
  modal(t('Calendar export','导出日历'),`<p role="status">${t('Rechecking the public listing before download…','正在重新核对市政资料…')}</p>`);
  const result=await verifyEvent(s.eventId,{signal:op.signal});
  if(op.signal.aborted||ref!==plan?.ref)return;
  controller=null;recordCity(s,result);
  if(!outcome(s).eligible){update();details(s);$('#live').focus();return}
  const href=URL.createObjectURL(new Blob([calendar(s)],{type:'text/calendar;charset=utf-8'}));
  const a=document.createElement('a');a.href=href;a.download='Paris-'+s.id+'.ics';a.click();
  setTimeout(()=>URL.revokeObjectURL(href),8000);closeModal();
}
function consent({origin,eventId,provider,networkUrl}){
  return new Promise(resolve=>{
    pending=resolve;
    modal(t('Allow this one check?','仅允许本次核查？'),`<p><strong>${esc(origin)}</strong>${networkUrl?.startsWith('https:')?'<br><span class="fine">'+esc(new URL(networkUrl).pathname)+'</span>':''}</p>
    <p>${t('Read the public programme for event','读取公开活动资料，编号')} <b>${esc(eventId)}</b> · ${allFor(eventId)[0].venue}</p>
    <p>${t('The other site gets the public event number and standard connection information. Ages, access needs and busy times stay in this tab.','对端只收到公开活动编号及标准网络连接信息。年龄、无障碍需求和已有安排仅留在本标签页。')}</p>
    <div class="note">${provider?t('Your provider may charge for up to 7 model calls. It receives the key, public event facts and agent instructions.','推理服务可能对最多 7 次调用收费。它会收到密钥、公开活动信息和代理指令。')+'<br><strong>'+esc(provider)+'</strong>':t('Direct read · No model key or model calls','直接读取 · 无需密钥，不调用模型')}</div>
    <div class="tools"><button id="deny">${t('Decline','拒绝')}</button><button id="allow" class="primary">${t('Allow once','允许一次')}</button></div>`);
    $('#deny').focus();
  });
}
async function setupAgent(){
  try{
    const cfg=await (await import('./agent/adapter.mjs')).agentInfo();
    modal(t('Run with agents','使用代理核查'),`<p>${t('The planner asks a second agent to consult the public programme on another site. Only you can add a session.','排程代理委托核查代理访问另一站点的公开资料。只有你能添加行程。')}</p>
    <label>${t('Library','图书馆')}<select id="event">${sessions.filter((s,i)=>sessions.findIndex(r=>r.eventId===s.eventId)===i).map(s=>`<option value="${s.eventId}">${s.venue}</option>`).join('')}</select></label>
    <label>${t('OpenAI-compatible provider URL','兼容 OpenAI 的服务网址')}<input type="url" id="router" autocomplete="off" value="${esc(cfg.router)}"></label>
    <label>${t('Model with streaming tool calls','支持流式工具调用的模型')}<input id="model" autocapitalize="off" value="${esc(cfg.model)}"></label>
    <label>${t('Your provider key','你的模型密钥')}<input id="key" type="password" autocomplete="off"></label>
    <p class="fine">${t('Use a trusted endpoint. Your key is cleared after this run. Your provider may bill you. No key? Use the direct partner check.','请使用可信端点。密钥在本次运行后清除，服务方可能收费。无密钥时可直接核对合作站资料。')}</p>
    <div class="tools"><button id="start" class="primary">${t('Review request','查看请求')}</button><button id="direct">${t('Direct check','直接核查')}</button></div>
    <p class="fine">${link('agent-manifest.json',t('Network manifest','代理清单'))} · ${link(new URL('index.html',cfg.peerUrl).href,t('Partner catalogue','对端目录'))}</p>`);
  }catch(e){modal(t('Agent setup','代理配置'),'<p>'+esc(e.message)+'</p>')}
}
async function connect(eventId='127757',settings=null){
  if(controller)return;
  const op=controller=new AbortController();
  let answer,prepared=false,steps=[];
  audit=null;$('#receipt').replaceChildren();
  const onStep=text=>{steps.push(text);if(!op.signal.aborted)modal(t('Checking sessions','核对中'),`<p>${steps.map(esc).join('<br>')}</p><button id="stop">${t('Cancel','取消')}</button>`)};
  try{
    const api=await import('./agent/adapter.mjs'),args={eventId,consent,signal:op.signal};
    if(settings) answer=await api.runAgent({...args,...settings,onStep,onReview:v=>{prepared=v.eventId===eventId}});
    const peer=settings?answer.peer:await api.loadPeer(args);
    const local=allFor(eventId);
    if(!peer.ok||peer.retrievedAt!==data.retrievedAt||local.length!==peer.sessions.length||local.some(s=>{
      const other=peer.sessions.find(x=>x.id===s.id);
      return !other||['eventId','date','start','end','minAge','maxAge','pmr','signLanguage','booking','venue','title','titleFr','titleZh','address','startUtc','endUtc','childOnly','deaf','blind','free','bookingRequired','sourceUrl','updatedAt'].some(k=>other[k]!==s[k]);
    }))throw Error(t('Partner data differs from this edition. Check city records.','对端信息与本地版本不符，请核对市政资料。'));
    if(op.signal.aborted)return;
    audit=`<b class="yes">✓ ${settings?t('Agent review ready','代理核查完成'):t('Partner matched','对端资料相符')}</b> · ${esc(peer.origin)} · ${t('event','活动')} ${eventId}
    <p>${local.map(s=>`<b>${s.start}</b> · ${t('Ages','年龄')} ${age(s)}`).join('　 /　 ')} · ${t('Snapshot','资料快照')} ${peer.retrievedAt.slice(0,10)}</p>
    <details><summary>${settings?t('Agent steps and summary','代理步骤和摘要'):t('Read receipt · No model used','读取回执 · 未调用模型')}</summary>
    <p>${esc(peer.network)} · read_sessions · ${t('Public number only','仅公开编号')}</p>
    ${settings?`<p>${esc(steps.join(' '))}</p><p>${answer.modelCalls} ${t('model calls · The model can select a focus. Facts come from the checked programme.','次模型调用 · 模型可选择核查重点，事实来自已核对的资料。')}</p><p>${esc(answer.answer)}</p>`:''}
    ${local.map(s=>`<button data-detail="${s.id}">${label(s)} ${s.start}</button>`).join(' ')}</details>`;
  }catch(e){
    audit=`<span class="no">${esc(op.signal.aborted?t('Cancelled','已取消'):e.message)}</span> · ${t('Local rules only. Retry above.','仅本地核查，可在上方重试。')}`;
  }finally{
    if(settings)settings.apiKey='';
    if(controller===op){controller=null;closeModal();update();$('#peer').focus({preventScroll:true});
      if(prepared&&answer?.ok&&audit.includes('class="yes"'))details(allFor(eventId).find(s=>outcome(s).eligible)||allFor(eventId)[0]);
    }
  }
}
document.addEventListener('input',e=>{
  const f=e.target;
  if(trialMode&&f.id==='file')return;
  if(f.id==='file'){const file=f.files[0];if(file)parseFile(file);f.value='';return}
  if(f.dataset.edge){p.busy[Number(f.dataset.index)][f.dataset.edge]=f.value;lastShift=null;update();return}
  if(f.id==='noBooking'){p.allowReservation=!f.checked;update();return}
  if(!Object.hasOwn(DEFAULTS,f.id))return;
  p[f.id]=f.type==='checkbox'?f.checked:f.type==='time'?f.value:f.value===''?NaN:Number(f.value);
  update();
});
document.addEventListener('click',e=>{
  const btn=e.target.closest('button');if(!btn)return;
  if(trialMode&&['import','scan','agent','peer','trace','check','confirm','export','start','allow','direct','tryRead'].includes(btn.id))return;
  if(btn.dataset.remove!==undefined){p.busy.splice(Number(btn.dataset.remove),1);lastShift=null;refresh('#addTime');return}
  if(btn.dataset.detail)return details(lookup(btn.dataset.detail));
  switch(btn.id){
    case 'close':case 'stop':closeModal();break;
    case 'solo':case 'family':case 'reset':
      if(btn.id==='reset'){p=initial();lastShift=null;audit=null}else p.childAge=btn.id==='solo'?null:(p.childAge??8);
      refresh('#'+btn.id);break;
    case 'addTime':{
      const index=p.busy.filter(b=>!b.locked).length;
      if(index<5&&p.busy.length<MAX_BUSY){p.busy.splice(index,0,{start:'',end:''});lastShift=null;refresh('#'+timeId(index,'start'))}break;
    }
    case 'clearImport':p.busy=p.busy.filter(x=>!x.locked);lastShift=null;refresh('#import');break;
    case 'import':importBusy();break;
    case 'choose':$('#file').click();break;
    case 'sample':parseFile();break;
    case 'useBusy':if(imported){p.busy.push(...imported);lastShift=null;closeModal();refresh('#import')}break;
    case 'previewChange':previewChange();break;
    case 'keep':closeModal();break;
    case 'applyChange':{
      const check=suggest()[0];
      if(proposal&&check&&check.session.id===proposal.session.id&&check.to===proposal.to){
        lastShift={busy:p.busy,from:check.from,to:check.to};p.busy=check.busy;
        closeModal();refresh('#review');
      }else{closeModal();update()}break;
    }
    case 'revertShift':if(lastShift){p.busy=lastShift.busy;lastShift=null;refresh('#previewChange')}break;
    case 'jump':$('#planner').scrollIntoView();($('#review')||$('#peer')).focus({preventScroll:true});break;
    case 'lang':zh=!zh;audit=null;render();$('#lang').focus();break;
    case 'scan':scan();break;
    case 'evidence':evidence();break;
    case 'report':saveReport();break;
    case 'peer':connect();break;
    case 'trace':showTrace();break;
    case 'tryRead':closeModal();connect();break;
    case 'agent':setupAgent();break;
    case 'direct':{const id=$('#event').value;closeModal();connect(id);break}
    case 'start':{
      if(!$('#key').value.trim()){ $('#key').setCustomValidity(t('Use your provider key or choose Direct check.','请填写密钥或直接核查。'));$('#key').reportValidity();$('#key').setCustomValidity('');return}
      const settings={router:$('#router').value,model:$('#model').value,apiKey:$('#key').value};
      if(!settings.router.trim()||!settings.model.trim()){const el=$(settings.router.trim()?'#model':'#router');el.setCustomValidity(t('Required for a model run.','请填写此项。'));el.reportValidity();el.setCustomValidity('');return}
      const id=$('#event').value;$('#key').value='';closeModal();connect(id,settings);break
    }
    case 'allow':case 'deny':{
      const cb=pending;pending=null;
      modal(t('Checking programme…','正在核查资料…'),`<button id="stop">${t('Cancel','取消')}</button>`);
      cb?.(btn.id==='allow');break
    }
    case 'check':case 'confirm':checkCity(lookup(btn.dataset.session),btn.id==='confirm');break;
    case 'undo':plan=null;update();($('#review')||$('#peer')).focus();break;
    case 'export':download();break;
    case 'how':case 'privacy':modal(t('How it works','如何使用'),`<p>${t('Adjust the example evening. We compare five city sessions with your group, time buffer and access requirements here in your browser. Missing evidence cannot satisfy a requirement.','请调整示例行程。本机比对五个真实场次的时间、年龄和无障碍要求。缺失证据不会被视为符合。')}</p>
    <p>${t('The partner is another AccessSlot site serving the same reviewed snapshot. A match verifies that both sites agree. A fresh city check is required before adding or exporting.','合作站是另一个提供同一份资料快照的 AccessSlot 站点。跨站比对用于检查两端是否一致。添加和导出前须实时核对市政数据。')}</p>
    <p>${t('Nothing is booked. Closing this tab clears your plan. Exported files stay on your device. Check routes and availability with the library.','不会代你预约。关闭标签页即清除行程，已导出的文件仍在本机。请联系图书馆确认路线和余位。')}</p>${link(data.dataset,t('City source','市政来源'))}`);break;
  }
});
if(new URLSearchParams(location.search).get('case')==='family')void loadFamilyExample();
