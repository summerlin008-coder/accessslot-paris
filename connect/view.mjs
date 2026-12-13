import {inspectListing} from '../listing/desk.mjs';
const $=s=>document.querySelector(s);
const node=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n};
const format=v=>JSON.stringify(v,null,2);
async function run(){
 const input=$('#id').value;
 const output=$('#linkResult');output.replaceChildren();
 try{
  const result=await inspectListing({eventId:input});
  if($('#id').value!==input)return;
  const link=new URL('../city/',import.meta.url);link.searchParams.set('event',result.eventId);
  const a=node('a','Plan this visit ↗');a.href=link.href;
  output.append(node('p',result.slotCount+' start(s) in the city feed before programme splits.'),node('pre',link.href),a);
 }catch{if(input===$('#id').value)output.append(node('p','No result. Use a published numeric event ID or reload the index.'))}
}
$('#read').onclick=run;
$('#id').onkeydown=e=>{if(e.key==='Enter')run()};
$('#id').oninput=()=>$('#linkResult').replaceChildren();
async function demo(){
 const data=await (await fetch('./record.json',{credentials:'omit'})).json();
 function show(index){
  const list=$('#toolmenu');list.replaceChildren();
  data.calls.forEach(({request},i)=>{const b=node('button',request.name);b.setAttribute('aria-pressed',i===index);b.onclick=()=>{show(i);$('#toolmenu [aria-pressed=true]').focus({preventScroll:true})};list.append(b)});
  const {request,result}=data.calls[index],area=$('#example');
  area.replaceChildren(node('h3','Recorded input'),node('pre',format(request)));
  if(request.name==='inspect_listing')area.append(node('p',result.multipleAllAges?'One all-ages label spans several starts. Check each performance.':'Consult the published programme.'));
  else for(const s of result.sessions){
   const age=s.minMonths!=null?s.minMonths+'–'+s.maxMonthsInclusive+' months':'ages '+s.minAge+'–'+s.maxAge;
   area.append(node('p',s.start+'–'+s.end+' · '+age+' · '+s.venue));
  }
  const detail=node('details','');detail.append(node('summary','Read the full response'),node('pre',format(result)));area.append(detail);
 }
 show(2);
}
demo().catch(()=>$('#example').textContent='The captured example is unavailable. Reload this page to retry.');
run();
