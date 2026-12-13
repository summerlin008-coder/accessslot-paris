import { CATALOG as data, DEFAULTS, evaluate, calendar, verifyEvent } from './engine/schedule.js';
const $=s=>document.querySelector(s), sheet=$('#sheet'), sessions=data.sessions;
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
let modalSlot=null;
let zh=false,p={...DEFAULTS}, plan=null, audit=null, controller, restoreFocus;
const status=new Map(), t=(en,cn)=>zh?cn:en, label=s=>zh?s.titleZh:s.title, age=s=>s.minAge+(s.maxAge===null?'+':'–'+s.maxAge);
const link=(url,txt)=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(txt)} ↗</a>`;
const book=s=>s.bookingRequired?t('Reservation required','需预约'):t('Reservation recommended','建议预约');
const access=v=>v===true?t('Listed','有'):v===false?t('Unavailable','无'):t('Unknown','未知');
const lookup=id=>sessions.find(s=>s.id===id);
const clock=v=>new Date(v).toLocaleTimeString('en-GB',{timeZone:'Europe/Paris'})+' CET';
const allFor=id=>sessions.filter(s=>s.eventId===id);
const num=time=>Number(time.slice(0,2))*60+Number(time.slice(3));
function outcome(s){
  const result=evaluate(s,p);
  const live=status.get(s.eventId);
  if(live&&!live.ok){
    result.eligible=false;
    result.reasons.unshift({code:'source',message:live.message});
  }
  return result;
}
function why(s,r=outcome(s)){
  if(r.eligible&&s.childOnly)return t(`${r.gapMinutes} min clear · Children ${age(s)} with an adult`,`空档 ${r.gapMinutes} 分钟 · ${age(s)} 岁儿童须有成人陪同`);
  if(r.eligible)return t(`${r.gapMinutes} min clear · Ages ${age(s)}`,`空档 ${r.gapMinutes} 分钟 · ${age(s)} 岁`);
  const text={overlap:`与日程冲突 ${r.overlapMinutes} 分钟`,buffer:`仅有 ${r.gapMinutes} 分钟，需 ${p.bufferMinutes} 分钟`,age:`仅限 ${age(s)} 岁`,pmr:'活动页标注不支持行动不便者进入',pmr_unknown:'行动便利性未知',sign_language:'无手语接待',sign_language_unknown:'手语接待未知',child_required:`仅限 ${age(s)} 岁儿童及陪同成人`,invalid:'请检查当天时段、间隔和年龄',expired:'场次已开始',source:'请重新核查市政资料'};
  return r.reasons.map(x=>(zh&&text[x.code])||x.message).join(' · ');
}
function field(id,en,cn,type='number',attrs=''){
  return `<label>${t(en,cn)}<input type="${type}" id="${id}" value="${Number.isNaN(p[id])?'':p[id]??''}" required ${attrs}></label>`;
}
function controls(){
  return `<div class="spread"><h2>${t('Your evening','你的晚间安排')}</h2><button class="text" id="reset">${t('Reset','重置')}</button></div>
  <div class="switch"><button id="solo" aria-pressed="${p.childAge===null}">${t('Solo adult','成人独自前往')}</button>
  <button id="family" aria-pressed="${p.childAge!==null}">${t('With a child','带孩子同行')}</button></div><button class="jump" id="jump"></button>
  <div class="pair">${field('adultAge','Adult age','成人年龄','number','min="18" max="125"')}
  ${p.childAge!==null?field('childAge','Child age','孩子年龄','number','min="0" max="17"'):'<div class="muted">'+t('Ages 18–125','18–125 岁')+'</div>'}</div>
  <div class="group"><div class="pair">${field('busyStart','Busy from','已有安排开始','time')}${field('busyEnd','Until','结束','time')}</div>
  <label style="margin-top:10px">${t('Time needed between plans','所需间隔')}<select id="bufferMinutes">${[0,10,15,20,30,45,60,90,120].map(n=>`<option value="${n}" ${p.bufferMinutes===n?'selected':''}>${n} ${t('minutes','分钟')}</option>`).join('')}</select></label></div>
  <div class="group"><b>${t('Required at the venue','场馆必须提供')}</b>
  <label class="tick"><input type="checkbox" id="pmr" ${p.pmr?'checked':''}>${t('Reduced-mobility access','行动不便者可进入')}</label>
  <label class="tick"><input type="checkbox" id="signLanguage" ${p.signLanguage?'checked':''}>${t('Sign language reception','手语接待')}</label></div>
  <p class="fine group">${t('Your ages and plans stay in this tab. Travel time is your estimate.','年龄和日程仅保存在本标签页。交通用时由你估算。')}</p>`;
}
function render(){
  document.documentElement.lang=zh?'zh-CN':'en';
  $('#app').innerHTML=`<div class="wrap"><header><div class="brand"><img src="book.svg" alt=""><span>AccessSlot <em>Paris</em></span></div>
  <div class="tools"><button id="privacy" class="text">${t('How it works','如何使用')}</button><button class="text" id="lang">${t('中文','English')}</button></div></header>
  <section class="hero"><p class="date">${t('Saturday, 23 January 2027 · Paris time','2027 年 1 月 23 日，周六 · 巴黎时间')}</p><h1>${t('Reading Night in Paris','巴黎阅读之夜')}</h1>
  <p>${t('Find a library session that fits your time, age and access needs.','按时间、年龄和无障碍需求，找到合适的图书馆场次。')}</p></section>
  <main><aside>${controls()}</aside><section id="planner" aria-label="${t('Session results','场次核对结果')}"></section></main>
  <footer><p>${t('Derived from Ville de Paris, Que Faire à Paris ? · Snapshot 13 Dec 2026 · 5 sessions at 4 libraries.','来源为巴黎市活动目录 · 2026 年 12 月 13 日资料 · 4 家图书馆共 5 场。')}</p>
  ${link(data.dataset,t('Source dataset','原始数据'))} ${link('engine/catalog.json',t('Reviewed data','已核实资料'))} ${link(data.license,'ODbL 1.0')} ${link('agent-manifest.json',t('Agent manifest','代理清单'))}<button id="how" class="text">${t('Privacy & method','隐私与核查方法')}</button></footer></div>`;
  update();
}
function track(a,b,css,text){
  a=Math.max(1080,a);b=Math.min(1260,b);
  if(!(b>a))return '';
  return `<div class="bar ${css}" title="${esc(text)}" style="left:${(a-1080)/1.8}%;width:${(b-a)/1.8}%">${b-a>=24?text:''}</div>`;
}
function diagram(){
  const a=num(p.busyStart),b=num(p.busyEnd),gap=p.bufferMinutes;
  return `<div class="chart"><div class="axis">${['18:00','18:30','19:00','19:30','20:00','20:30','21:00'].map(v=>'<span>'+v+'</span>').join('')}</div>
  <div aria-hidden="true"><div class="track">${a<b?track(a-gap,a,'space',t('Buffer','缓冲'))+track(a,b,'busy',t('Busy','已有安排'))+track(b,b+gap,'space',t('Buffer','缓冲')):''}</div>
  <div class="track">${sessions.slice(0,2).map(s=>track(num(s.start),num(s.end),outcome(s).eligible?'yes':'no',s.start+' '+(outcome(s).eligible?'✓':'×'))).join('')}</div></div>
  <p class="fine" style="margin-top:7px">${t('Busy','已有安排')} ${esc(p.busyStart)}–${esc(p.busyEnd)} · ${p.bufferMinutes} ${t('min on either side','分钟前后缓冲')} · CET</p></div>`;
}
function line(s){
  const r=outcome(s);
  return `<article class="spread listing"><div><div class="row"><b class="time">${s.start}–${s.end}</b><h3>${label(s)}</h3></div>
  ${s.eventId!=='127757'?'<p class="muted">'+s.venue+'</p>':''}<p class="${r.eligible?'yes':'no'}">${r.eligible?'✓ ':'× '}${esc(why(s,r))}</p></div>
  <button data-detail="${s.id}" aria-label="${s.start} ${label(s)} ${t('details','详情')}">${t('Details','详情')}</button></article>`;
}
function alternatives(){
  const valid=s=>outcome(s);
  const candidates=sessions.flatMap(s=>{
    const r=valid(s);
    if(r.reasons.length!==1||r.reasons[0].code!=='buffer'||num(s.start)<num(p.busyEnd))return [];
    const end=num(s.start)-p.bufferMinutes;
    const time=n=>String(n).padStart(2,'0');
    const busyEnd=time(Math.floor(end/60))+':'+time(end%60);
    if(!evaluate(s,{...p,busyEnd}).eligible)return [];
    return [{s,busyEnd,delta:num(p.busyEnd)-end}];
  }).sort((a,b)=>a.delta-b.delta);
  const best=candidates[0];
  if(!best)return '';
  return `<details class="alternative"><summary>${t('What if I finish '+best.delta+' minutes earlier?','如果能提前 '+best.delta+' 分钟结束呢？')}</summary>
  <p>${best.s.venue} · ${best.s.start} · ${label(best.s)}</p>
  <p>${t('Finishing by '+best.busyEnd+' would preserve your '+p.bufferMinutes+' min buffer and all access requirements. Your times are unchanged.','若 '+best.busyEnd+' 前结束，可保留 '+p.bufferMinutes+' 分钟间隔与所有无障碍要求。当前设置未变。')}</p>
  <button data-detail="${best.s.id}">${t('See current constraint','查看当前限制')}</button></details>`;
}
function decision(){
  const failed=sessions.find(s=>status.has(s.eventId)&&!status.get(s.eventId).ok);
  if(failed&&!plan){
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
    <p>${best.eventId==='127757'?t('Free entry', '免费入场'):best.venue} · ${book(best)}</p></div>
    <button class="primary" id="review" data-detail="${best.id}">${t('Review session','核对场次')}</button></div>`:
    `<div class="verdict none"><h3>${t('None of these five sessions fits','这五场均不符合条件')}</h3><p>${t('Your plan stays empty. Check the reasons below.','未添加任何行程。请查看下方原因。')}</p>${alternatives()}</div>`;
}
function update(){
  const expanded=$('#more')?.open||sessions.slice(2).some(s=>outcome(s).eligible);
  $('#planner').innerHTML=`<div class="spread"><div><h2>Bibliothèque Georges Brassens</h2>
    <p class="muted">${t('14th arrondissement · Different ages for each reading','巴黎十四区 · 两场年龄要求不同')} · ${link(sessions[0].sourceUrl,t('City listing','活动原文'))}</p></div></div>
    ${diagram()}<div class="tools"><button id="peer">${t('Check partner site','核对合作站资料')}</button>
    <button id="agent">${t('Run with agents','使用代理核查')}</button><button class="text" id="trace">${t('See a recorded run','查看实测记录')}</button><span class="fine">${t('Snapshot · 13 Dec 2026','快照 · 2026 年 12 月 13 日')}</span></div>
    <div id="receipt" role="status">${audit||''}</div>${decision()}
    <div class="spread"><h3>${t('At Georges Brassens','乔治·布拉桑馆的场次')}</h3><span class="fine">${t('Local rules · No ticket inventory','本地规则 · 不含余票')}</span></div>
    ${sessions.slice(0,2).map(line).join('')}
    <details id="more" ${expanded?'open':''}><summary>${t('Three more libraries','另外三家图书馆')} · ${sessions.slice(2).filter(s=>outcome(s).eligible).length} ${t('matched','场符合')}</summary>${sessions.slice(2).map(line).join('')}</details>`;
  $('#announce').textContent=$('.verdict').innerText;
  $('#jump').classList.toggle('none',$('.verdict').classList.contains('none'));
  $('#jump').textContent=$('.verdict h3').textContent+' ↓';
}
render();

function modal(title,html){
  sheet.innerHTML=`<div class="spread"><h2 id="modalTitle">${esc(title)}</h2><button type="button" id="close" class="text" aria-label="${t('Close','关闭')}">✕</button></div>${html}`;
  if(!sheet.open){restoreFocus=document.activeElement;sheet.showModal();}else $('#close')?.focus({preventScroll:true});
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
let pending;
function closeModal(){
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
  <div class="note fine">${t('A fresh check sends the public event number to Paris Data. Saving affects only this tab. No place will be reserved.','实时复核会向巴黎市公开数据平台发送活动编号。保存只影响本标签页，不会代你预约。')}</div>
  <p id="live" tabindex="-1" class="fine" role="status">${prior?esc(prior.message)+' '+clock(prior.checkedAt):t('City snapshot · 13 Dec 2026','市政资料快照 · 2026 年 12 月 13 日')}</p>
  <div class="tools">${r.eligible&&!plan?`<button class="primary" id="confirm" data-session="${s.id}">${t('Verify & add to plan','核实并加入行程')}</button>`:''}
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
  status.set(s.eventId,{...result,slotId:s.id});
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
  controller=null;status.set(s.eventId,{...result,slotId:s.id});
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
  if(!Object.hasOwn(DEFAULTS,f.id))return;
  p[f.id]=f.type==='checkbox'?f.checked:f.type==='time'?f.value:f.value===''?NaN:Number(f.value);
  update();
});
document.addEventListener('click',e=>{
  const btn=e.target.closest('button');if(!btn)return;
  if(btn.dataset.detail)return details(lookup(btn.dataset.detail));
  switch(btn.id){
    case 'close':case 'stop':closeModal();break;
    case 'solo':case 'family':case 'reset':
      if(btn.id==='reset')p={...DEFAULTS};else p.childAge=btn.id==='solo'?null:(p.childAge??8);
      $('aside').innerHTML=controls();update();$('#'+btn.id).focus({preventScroll:true});break;
    case 'jump':$('#planner').scrollIntoView();($('#review')||$('#peer')).focus({preventScroll:true});break;
    case 'lang':zh=!zh;audit=null;render();$('#lang').focus();break;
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
