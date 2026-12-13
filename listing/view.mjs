import { reviewListing } from './desk.mjs';
const $=s=>document.querySelector(s);
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const conditions=[
 ['Time offset to review',r=>r.offsetConflict],
 ['Hearing support, sign language unclear',r=>r.hearingWithoutSign],
 ['Multiple starts, one all-ages tag',r=>r.multipleAllAges]
];
let index,rows=[],selected='127757',page=0,group=0;
function display(r){
 const out=reviewListing(index,{eventId:r.id});
 const flags=[];
 if(out.offsetConflict)flags.push('The recorded offset differs from Paris winter time. Check the programme before converting to UTC.');
 if(out.hearingWithoutSign)flags.push('Hearing support is listed. Sign language is not confirmed by this record.');
 if(out.multipleAllAges)flags.push('One all-ages tag covers multiple starts. Check the age limit for each performance.');
 const el=$('#detail');
 el.innerHTML=`<div class="spread"><h2 tabindex="-1">Event ${r.id}</h2><a href="${escape(r.url)}" target="_blank" rel="noreferrer">City listing ↗</a></div>
 <p>${escape(name(r))}</p><p><a class="action" href="../city/?event=${r.id}">Check times &amp; plan</a></p><small>Source audience · ${escape(r.audience||'Unspecified')}</small>
 <h3>Raw starts on 23 January</h3><p>${r.starts.map(x=>escape(x.slice(11,16)+' UTC'+x.slice(-6))).join('　/　')}</p>
 <ul>${flags.map(x=>'<li>'+x+'</li>').join('')}</ul>
 <p class="fine">These are review prompts. A source field alone cannot establish suitability.</p>
 <details><summary>Public tool input and result</summary><pre></pre><a href="#api">Integration notes</a></details>`;
 el.querySelector('pre').textContent=JSON.stringify({action:'inspect_listing',input:{eventId:r.id},result:out},null,2);
}
function name(r){return r.title||decodeURI(new URL(r.url).pathname.split('/').pop()).split('-').slice(0,-1).join(' ')}
function render(){
 const q=$('#q').value.trim().toLowerCase(),filtered=rows.filter(r=>conditions[group][1](r)&&(!q||r.id.includes(q)||r.url.includes(q)||name(r).toLowerCase().includes(q)));
 const size=7,start=page*size,portion=filtered.slice(start,start+size);
 if(!portion.some(r=>r.id===selected))selected=portion[0]?.id;
 $('#count').textContent=portion.length?`${start+1}–${start+portion.length} of ${filtered.length} listings`:'No match in this filter';
 $('#next').disabled=start+size>=filtered.length;$('#prev').disabled=!page;
 $('#filters').innerHTML=conditions.map(([label,p],i)=>`<button data-filter="${i}" aria-pressed="${group===i}"><b>${rows.filter(p).length}</b>${label}</button>`).join('');
 $('#rows').innerHTML=portion.map(r=>`<button data-id="${r.id}" aria-pressed="${r.id===selected}">${r.id}<span>${escape(name(r))}</span></button>`).join('');
 const item=portion.find(r=>r.id===selected);
 if(item)display(item);else $('#detail').textContent='Choose the first filter or clear your search. Unlisted events have no assessment.';
}
try{
 const res=await fetch('./index.json',{credentials:'omit',redirect:'error'});
 if(!res.ok)throw Error('HTTP '+res.status);
 index=await res.json();
 rows=index.rows.map(r=>({...r,hearingWithoutSign:r.deaf===true&&r.signLanguage!==true})).sort((a,b)=>Number(b.id==='127757')-Number(a.id==='127757')||Number(b.multipleAllAges)-Number(a.multipleAllAges)||Number(a.id)-Number(b.id));
 const s=index.summary;
 $('#summary').textContent=`${s.listed} free listings · ${s.starts} distinct starts across listings · ${s.screened} records screened · Snapshot ${index.retrievedAt.slice(0,10)}`;
 $('#q').oninput=()=>{page=0;render()};
 $('#prev').onclick=()=>{page--;render()};$('#next').onclick=()=>{page++;render()};
 $('#filters').onclick=e=>{const btn=e.target.closest('button');if(btn){group=Number(btn.dataset.filter);page=0;$('#q').value='';render();$('button[data-filter="'+group+'"]').focus({preventScroll:true})}};
 $('#rows').onclick=e=>{const b=e.target.closest('button');if(b){selected=b.dataset.id;render();$('#detail h2').focus({preventScroll:innerWidth>800})}};
 render();
}catch(e){$('#summary').textContent='Could not load the publication. Refresh to retry. '+e.message}
