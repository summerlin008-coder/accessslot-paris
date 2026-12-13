import {defaults,assess,validate,suggest,calendarFile,mins,allowsVisit,visitInside} from './plan.mjs';
import {verifyRecords} from './proof.mjs';
import {parseBusyICS,MAX_ICS_BYTES,MAX_BUSY} from '../engine/busy-calendar.js';
const $=s=>document.querySelector(s),panel=$('#panel'),root=$('#workspace');
const html=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const query=new URLSearchParams(location.search),demo=query.get('example')==='months';
let fr=query.get('lang')==='fr',p=defaults(),selected=[],page=0,mode='fits',area='',search='',menuOpen=false;
let catalogue,checks=new Map(),confirmed=new Set(),currentOp=null,proposed=[],loaded=null,focusId='',sample=demo,lastAudit='';
const t=(en,french)=>fr?french:en;
const external=(url,label)=>`<a href="${html(url)}" target="_blank" rel="noopener noreferrer">${html(label)} ↗</a>`;
const item=id=>catalogue.sessions.find(s=>s.id===id);
const has=id=>selected.some(s=>s.id===id);
const terms=s=>fr?s.conditionsFr:s.conditions;
const gaps=s=>fr?s.gapsFr:s.gaps;
const byTime=(a,b)=>a.start.localeCompare(b.start)||a.end.localeCompare(b.end)||a.id.localeCompare(b.id);
const number=(id,name,v,min,max)=>`<label>${name}<input id="${id}" type="number" min="${min}" max="${max}" value="${Number.isFinite(v)?v:''}" required></label>`;
const toggle=(id,name)=>`<label class="tick"><input id="${id}" type="checkbox" ${p[id]?'checked':''}>${name}</label>`;
const btn=(id,txt,cls='')=>`<button type="button" id="${id}" class="${cls}">${txt}</button>`;
const labelAge=s=>{
 if(s.adultOnly)return t('Adults','Adultes');
 if(s.minMonths===null)return t('Check ages','Âges à vérifier');
 if(s.minMonths%12!==0)return s.minMonths+t(' months to ',' mois à ')+s.maxAge+t(' years',' ans');
 if(s.minAge===0&&s.maxAge===null&&!s.childOnly)return t('All ages','Tout public');
 return (s.childOnly?t('Child ','Enfant '):t('Ages ','Âge '))+s.minAge+(s.maxAge===null?'+':'–'+s.maxAge)+(fr?' ans':'');
};
const booking=s=>({required:t('Booking required','Sur réservation'),recommended:t('Booking advised','Réservation conseillée'),none:t('No booking listed','Sans réservation indiquée'),unknown:t('Check reservation','Réservation à vérifier')})[s.booking];
const reason=k=>({
 group:t('Reconfirm group','Reconfirmer le groupe'),age:t('Outside the age range','Hors tranche d’âge'),adult:t('Adults only','Adultes uniquement'),child:t('Child with adult','Enfant accompagné'),
 pmr:t('Mobility access unavailable','Accès PMR indisponible'),'pmr?':t('Mobility access unclear','Accès PMR non confirmé'),
 signLanguage:t('No sign reception','Sans accueil en LSF'),'signLanguage?':t('Sign reception unclear','Accueil en LSF non confirmé'),
 deaf:t('Hearing support unavailable','Aide auditive indisponible'),'deaf?':t('Hearing support unclear','Aide auditive non confirmée'),
 blind:t('Visual support unavailable','Aide visuelle indisponible'),'blind?':t('Visual support unclear','Aide visuelle non confirmée'),
 reserve:t('Booking required','Sur réservation'),busy:t('Too close to a commitment','Trop proche d’une indisponibilité'),
 clash:t('Conflicts with your plan','Conflit avec votre programme'),hold:t('Needs review','À vérifier'),input:t('Check times and ages','Vérifiez les horaires et les âges'),
 past:t('Already started','Déjà commencé'),changed:t('City record changed','Fiche modifiée'),unavailable:t('City check unavailable','Vérification indisponible'),
 missing:t('City record missing','Fiche introuvable'),verified:t('City record matched','Fiche confirmée')
})[k]||t('Review required','Vérification requise');
function assessment(s){
 const result=assess(selected.find(x=>x.id===s.id)||s,p,selected);
 if(has(s.id)&&s.requiresConfirmation&&!confirmed.has(s.id)){result.reasons.unshift('group');result.fits=false}
 const proof=checks.get(s.eventId);
 if(proof&&proof.status!=='verified'){result.fits=false;result.reasons.unshift(proof.status)}
 return result;
}
function note(text){$('#notice').textContent=text}
function setExample(){
 p={...defaults(),childAge:2,months:11};search='127493';mode='all';area='';page=0;sample=true;
}
function shell(){
 document.documentElement.lang=fr?'fr':'en';
 const c=catalogue.summary;
 const msg=fr?`${c.eligibleSlots} créneaux planifiables sur ${c.slots} · ${c.postcodes} arrondissements`:`${c.eligibleSlots} of ${c.slots} time slots open to planning · ${c.postcodes} districts`;
 root.innerHTML=`<header><a class="brand" href="../"><img src="../book.svg" alt=""><span>AccessSlot <em>Paris</em></span></a>
 <div class="tools"><a href="../">${t('Reading night','Nuit de la lecture')}</a><a href="../listing/">${t('Listing desk','Vérifier les fiches')}</a>
 <a href="../trial/${fr?'?lang=fr':''}">${t('User trial','Test utilisateur')}</a>${btn('locale',fr?'English':'Français')}</div></header>
 <section class="cityHero"><p>${t('Saturday, 23 January 2027 · Paris time','Samedi 23 janvier 2027 · Heure de Paris')}</p>
 <h1>${t('A Saturday in Paris','Un samedi à Paris')}</h1><div class="story">${msg}</div></section>
 <div id="source"><span id="sourceText" aria-live="polite"></span>${btn('verifyAll',t('Check city data','Vérifier les fiches'),'text')}</div>
 <main><aside id="filters"></aside><section id="results"><div id="route" tabindex="-1"></div>
 <div id="finder"><input type="search" id="search" aria-label="${t('Search by event, venue or ID','Recherche par activité, lieu ou numéro')}" placeholder="${t('Event, library or public ID','Activité, lieu ou numéro')}" value="${html(search)}">
 <select id="postcode" aria-label="${t('District','Arrondissement')}"><option value="">${t('All districts','Tout Paris')}</option>${[...new Set(catalogue.sessions.map(s=>s.postcode))].sort().map(x=>`<option ${area===x?'selected':''}>${x}</option>`).join('')}</select></div>
 <div id="tabs" role="group" aria-label="${t('Filter sessions','Filtrer les créneaux')}"></div>
 <div id="summary" tabindex="-1" aria-live="polite"></div>
 <div id="events"></div><div class="spread" id="pager"></div></section></main>
 <footer><p>${t('Free Paris listings · City snapshot 13 Dec 2026. Access labels do not establish an accessible route or availability.','Activités gratuites à Paris · Données du 13 décembre 2026. Les mentions d’accessibilité ne garantissent ni le trajet ni les places.')}</p>
 <div class="cityNav"><a href="../">${t('Reading night','Nuit de la lecture')}</a><a href="../trial/${fr?'?lang=fr':''}">${t('User trial','Test utilisateur')}</a>
 <a href="../listing/">${t('Review flags','Fiches à vérifier')}</a><a href="data.json" download>${t('Full catalogue','Catalogue complet')}</a>
 <a href="../accessslot-mcp.zip" download>${t('MCP tools','Outils MCP')}</a>${external('../connect/',t('Integration guide','Guide d’intégration'))}</div>
 <p>Ville de Paris · ${external(catalogue.source,'Que Faire à Paris ?')} ${external(catalogue.license,'ODbL 1.0')}</p></footer>`;
 controls();render();
}
function controls(){
 const typed=p.busy.filter(b=>!b.locked),locked=p.busy.filter(b=>b.locked);
 $('#filters').innerHTML=`<div class="spread"><h2>${t('Your group','Votre groupe')}</h2>${btn('reset',t('Reset','Réinitialiser'),'text')}</div>
 <div class="switch">${['solo','family'].map((k,i)=>`<button id="${k}" aria-pressed="${i?p.childAge!==null:p.childAge===null}">${i?t('With a child','Avec enfant'):t('One adult','Un adulte')}</button>`).join('')}</div>
 <div class="pair">${number('adultAge',t('Adult age','Âge adulte'),p.adultAge,18,125)}
 ${p.childAge===null?'':number('childAge',t('Child years','Enfant, ans'),p.childAge,0,17)+number('months',t('+ months','+ mois'),p.months,0,11)}</div>
 <div class="group">${toggle('pmr',t('Reduced-mobility access','Accès PMR'))}${toggle('signLanguage',t('Sign language reception','Accueil en langue des signes'))}
 ${toggle('noBooking',t('Skip mandatory booking','Sans réservation obligatoire'))}</div>
 <details id="other" ${menuOpen?'open':''}><summary>${t('Access & busy times','Accès et indisponibilités')}${p.busy.length?' · '+p.busy.length:''}</summary>
 ${toggle('deaf',t('Hearing support','Accessibilité auditive'))}${toggle('blind',t('Visual support','Accessibilité visuelle'))}
 ${typed.map((b,i)=>`<div class="man">${['start','end'].map(k=>`<label>${k==='start'?t('Busy from','De'):t('Until','À')}<input type="time" data-n="${i}" data-edge="${k}" value="${html(b[k])}"></label>`).join('')}<button class="text" data-delete="${i}" aria-label="${t('Remove interval','Supprimer')} ${i+1}">×</button></div>`).join('')}
 ${locked.length?`<div class="imported">${t('Imported · Locked','Importé · Verrouillé')}<br>${locked.map(x=>x.start+'–'+x.end).join(' · ')} ${btn('clearFile',t('Clear','Effacer'),'text')}</div>`:''}
 <div class="tools">${typed.length<5?btn('addTime',t('+ Busy time','+ Indisponibilité'),'text'):''}${btn('import',t('Import .ics','Importer .ics'),'text')}</div></details>
 <label class="buffer">${t('Time between visits','Temps de trajet')}<select id="buffer">${[0,15,30,45,60,90,120].map(n=>`<option value="${n}" ${p.buffer===n?'selected':''}>${n} min</option>`).join('')}</select></label>
 <button id="mobileHits"></button>
 <p class="group smallText">${t('Ages and busy times stay in this tab. Allow enough time for travel.','Les âges et les horaires restent dans cet onglet. Prévoyez le temps de trajet.')}</p>
 <button id="demo" class="text">${t('Try the age example','Exemple par âge')}</button>`;
 $('#other').ontoggle=()=>{menuOpen=$('#other').open};
}
function normalized(v){return v.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()}
function visible(){
 const q=normalized(search);
 return catalogue.sessions.filter(s=>(!area||s.postcode===area)&&(!q||normalized([s.title,s.address,s.venue,s.id,s.postcode].join(' ')).includes(q)));
}
function name(s){return s.start+' · '+s.title}
function row(s){
 s=selected.find(x=>x.id===s.id)||s;
 const r=assessment(s),picked=has(s.id),fit=r.fits;
 const result=fit?(picked?t('In your day','Ajouté'):s.requiresConfirmation?t('Confirm conditions','Conditions à confirmer'):t('Fits your group','Compatible')):reason(r.reasons[0]);
 return `<article class="event ${fit?(s.requiresConfirmation?'conditional':''):'blocked'}" data-slot="${s.id}">
 <time>${s.start}<small>${t('to ','à ')}${s.end}</small></time>
 <section><h3 lang="fr">${html(s.title)}</h3><p class="where" lang="fr">${html(s.venue)} · ${s.postcode}</p>
 <p>${labelAge(s)} · ${booking(s)}${s.opening?t(' · Personal visit',' · Visite personnelle'):allowsVisit(s)?t(' · Opening hours',' · Horaires'):''}</p>
 <span class="flag ${fit?(s.requiresConfirmation?'warn':''):'no'}">${result}${r.reasons.length>1?' +'+(r.reasons.length-1):''}</span></section>
 <button id="slot-${s.id}" data-open="${s.id}" aria-label="${html(name(s))} · ${result}">${picked?t('View','Voir'):fit?t('Review','Vérifier'):t('Why?','Pourquoi ?')} ›</button></article>`;
}
function render(){
 const filtered=visible(),fits=filtered.filter(s=>assessment(s).fits),held=filtered.filter(s=>!s.ready);
 const list=mode==='fits'?fits:mode==='hold'?held:filtered;
 const invalid=selected.filter(s=>!assessment(s).fits||s.requiresConfirmation&&!confirmed.has(s.id));
 const size=9,pages=Math.ceil(list.length/size);page=Math.max(0,Math.min(pages-1,page));
 const count=catalogue.summary;
 $('#sourceText').textContent=lastAudit||t(`${count.listings} free listings · 13 Dec 2026 snapshot · ${count.flaggedSlots} slots held for review`,`${count.listings} fiches gratuites · 13 déc. 2026 · ${count.flaggedSlots} créneaux à vérifier`);
 $('#route').innerHTML=`<div class="routeTop"><div><h2>${selected.length?t('Your day','Votre journée')+' · '+selected.length:t('Plan your day','Votre programme')}</h2><p>${selected.length?t('Tentative · No reservations made','Provisoire · Aucune réservation'):t('Use current filters or choose visits below.','Utilisez les filtres ou choisissez ci-dessous.')}</p></div><div class="tools">
 ${selected.length<8?btn('suggest',t('Suggest a day','Suggérer un parcours'),selected.length?'':'primary'):''}
 ${selected.length&&!invalid.length?btn('export',t('Export .ics','Exporter .ics'),'primary'):''}</div></div>
 ${selected.length?`<div id="rail">${selected.map((s,i)=>`${i?'<small>'+Math.max(0,mins(s.start)-mins(selected[i-1].end))+' min</small>':''}<button id="picked-${s.id}" data-open="${s.id}" class="${invalid.includes(s)?'issue':''}">${s.start}<span>${html(s.title)}</span></button>`).join('')}</div>
 ${invalid.length?`<p class="no note">${t('Review the marked visits before exporting.','Vérifiez les visites signalées avant d’exporter.')}</p>`:''}${btn('clearPlan',t('Clear day','Vider la journée'),'text')}`:''}
 ${sample?`<p class="note">${t('Example · At 2 years 11 months, try 10:30. Change the child’s age to 3 years 0 months and compare.','Exemple · À 2 ans et 11 mois, essayez 10 h 30. Passez à 3 ans et 0 mois et comparez.')} ${btn('showAll',t('All listings','Toutes les fiches'),'text')}</p>`:''}`;
 $('#tabs').innerHTML=[['fits',t('Matches','Compatibles'),fits.length],['all',t('All slots','Tous'),filtered.length],['hold',t('On hold','À vérifier'),held.length]].map(([k,v,n])=>`<button id="tab-${k}" data-mode="${k}" aria-pressed="${mode===k}">${v} <em>${n}</em></button>`).join('');
 $('#summary').textContent=!validate(p)?t('Check ages and busy times. Each start must be earlier than its end.','Vérifiez les âges et les heures de début et de fin.'):mode==='hold'?t('Select a slot to see what still needs verification.','Sélectionnez un créneau pour voir les points à vérifier.'):t('Select a result for age, access and source details.','Sélectionnez une fiche pour vérifier les conditions et les sources.');
 $('#events').innerHTML=list.slice(page*size,(page+1)*size).map(row).join('')||`<p class="note">${t('No results. Check your search or inspect all slots for reasons.','Aucun résultat. Modifiez la recherche ou consultez tous les créneaux.')}</p>`;
 $('#pager').innerHTML=pages>1?`<button id="prev" ${page?'':'disabled'}>${t('Previous','Précédent')}</button><span>${page+1} / ${pages}</span><button id="next" ${page+1<pages?'':'disabled'}>${t('Next','Suivant')}</button>`:'';
 $('#mobileHits').textContent=t('See matches','Voir les résultats')+' · '+fits.length+' ↓';
}

function modal(title,body){
 if(!panel.open)focusId=document.activeElement?.id||'';
 panel.innerHTML=`<div class="spread"><h2 id="headline">${html(title)}</h2>${btn('close','✕','text')}</div>${body}`;
 $('#close').setAttribute('aria-label',t('Close','Fermer'));
 if(!panel.open)panel.showModal();
 $('#close').focus({preventScroll:true});panel.scrollTop=0;
}
function close(restore=true){
 currentOp?.abort();currentOp=null;proposed=[];loaded=null;panel.close();panel.replaceChildren();
 if(restore)(document.getElementById(focusId)||$('#route'))?.focus({preventScroll:true});
}
panel.addEventListener('cancel',e=>{e.preventDefault();close()});
function proofHint(slots){
 const ids=[...new Set(slots.map(s=>s.eventId))];
 return `<div class="note smallText">${t('Compare public event IDs with Paris Data','Comparer les numéros publics à Paris Data')} · ${ids.length>8?ids.length+' IDs':ids.join(', ')}
 <p>${t('Only public IDs and field names go to opendata.paris.fr with standard network information. Ages and busy times stay here. This does not reserve a place.','Seuls les numéros et les noms de champs publics sont envoyés à opendata.paris.fr avec les informations de connexion habituelles. Vos âges et horaires restent ici. Aucune place ne sera réservée.')}</p></div>`;
}
function commit(action,text){return `<div class="tools dialogFoot"><button id="commit" data-action="${action}" class="primary">${text}</button>${btn('cancel',t('Cancel','Annuler'))}</div>`}
function lists(items){return items.length?'<ul>'+items.map(s=>'<li>'+html(s)+'</li>').join('')+'</ul>':''}
function windowPicker(s,picked){
 if(picked||!allowsVisit(s))return '';
 const base=item(s.id);
 const value=s.opening?s.end:String(Math.min(23,Math.floor(mins(base.start)/60)+1)).padStart(2,'0')+base.start.slice(2);
 return `<details id="chooseWindow"><summary>${t('Plan a shorter exhibition visit','Prévoir une visite plus courte')}</summary>
 <p>${t('Choose your own time within the listed hours. Confirm last entry with the venue.','Choisissez votre créneau pendant les heures indiquées. Vérifiez l’heure de dernière entrée auprès du lieu.')} ${base.start}–${base.end}</p>
 <div class="pair"><label>${t('Arrive','Arrivée')}<input type="time" id="arrive" value="${s.start}"></label><label>${t('Leave','Départ')}<input type="time" id="leave" value="${value}"></label></div>
 <p id="invalidVisit" class="no" role="alert"></p>${btn('proposeVisit',t('Preview these times','Vérifier cet horaire'))}</details>`;
}
function detail(s){
 const r=assess(s,p,selected),stamp=checks.get(s.eventId),picked=has(s.id);
 const info=[[t('Age','Âge'),labelAge(s)],[t('Mobility','Accès PMR'),s.pmr],[t('Sign language reception','Accueil en LSF'),s.signLanguage],[t('Hearing support','Accessibilité auditive'),s.deaf],[t('Visual support','Accessibilité visuelle'),s.blind]];
 const access=x=>x===true?t('Listed','Indiqué'):x===false?t('Unavailable','Non proposé'):x===null?t('Unknown','Non confirmé'):x;
 const full=selected.length>=8;
 proposed=[s];
 modal(s.title,`<p><b>${s.start}–${s.end} CET · ${booking(s)}</b></p><p>${html(s.venue)}<br>${html(s.address)}, ${s.postcode} Paris</p>
 <p>${external(s.sourceUrl,t('City programme','Fiche de la Ville'))} · ${s.eventId} ${s.split?'· '+t('Session-specific hours','Horaires par séance'):''}</p>
 ${!r.fits?`<p class="no">${r.reasons.map(reason).join(' · ')}</p>`:''}
 ${s.opening?`<p class="note">${t('Personal visit within published hours','Visite personnelle pendant les horaires publiés')} · ${s.opening.join('–')}</p>`:''}
 ${windowPicker(s,picked)}
 ${lists(gaps(s))}${lists(terms(s))}
 <dl>${info.map(([k,v])=>`<dt>${k}</dt><dd>${access(v)}</dd>`).join('')}</dl>
 ${stamp?`<p class="${stamp.status==='verified'?'yes':'no'}">${reason(stamp.status)} · ${fmt(stamp.at)}</p>`:''}
 ${picked?btn('remove',t('Remove this visit','Retirer la visite')):''}
 ${r.fits&&(!full||picked)?`${s.requiresConfirmation?`<label class="tick"><input type="checkbox" id="agree">${t('I have checked the conditions above for my group.','J’ai vérifié les conditions ci-dessus pour mon groupe.')}</label>`:''}
 ${proofHint([s])}${commit(picked?'recheck':'add',picked?t('Recheck','Revérifier'):t('Verify & add','Vérifier et ajouter'))}`
 :full&&!picked?' <p>'+t('Eight visits selected. Remove one before adding another.','Huit visites sélectionnées. Retirez-en une avant un ajout.')+'</p>':''}`);
 const win=$('#chooseWindow');
 if(win)win.ontoggle=()=>{
   const save=$('#commit');if(!save||!win.isConnected)return;
   save.disabled=win.open||!!win.dataset.dirty;
   if(win.dataset.dirty&&!win.open){win.querySelector('summary').textContent=t('Reopen and preview your edited visit','Rouvrez et vérifiez le créneau modifié')}
 };
}
function displayPlan(action){
 const adding=action==='suggest';
 const scope=visible().filter(s=>!checks.has(s.eventId)||checks.get(s.eventId).status==='verified');
 proposed=adding?suggest(scope,p,selected):[...selected];
 if(!proposed.length){
  modal(t('No compatible addition','Aucun ajout compatible'),`<p>${t('Check your filters and times. Activities with extra conditions can only be added from their own review screen.','Vérifiez vos filtres et horaires. Les activités sous conditions doivent être ajoutées depuis leur fiche.')}</p>`);
  return;
 }
 modal(adding?t('Suggested visits','Visites proposées'):t('Export your day','Exporter la journée'),`<p>${adding?t('Earlier finishes come first. This uses your filters and existing plan, skips special conditions and keeps your chosen gap. Check the journey yourself.','Les activités qui finissent tôt sont privilégiées. Vos filtres, votre programme et vos temps de trajet sont respectés. Les cas à confirmer sont exclus. Vérifiez les trajets.'):t('The calendar contains only your chosen outings, marked tentative. It excludes imported events and ages.','Le calendrier contient uniquement vos visites, indiquées comme provisoires. Les âges et événements importés sont exclus.')}</p>
 ${proposed.map(s=>`<div class="previewRow"><time>${s.start}–${s.end}</time> · ${s.postcode} · ${booking(s)}<strong>${html(s.title)}</strong>${html(s.venue)}${lists(terms(s))}</div>`).join('')}
 ${proofHint(proposed)}${commit(action,adding?t('Verify & add these visits','Vérifier et ajouter'):t('Verify & download','Vérifier et télécharger'))}`);
}
function allRecords(){
 proposed=[...catalogue.sessions];
 modal(t('Check the full catalogue','Vérifier tout le catalogue'),`<p>${t('Three read-only requests compare 121 published events. A changed or missing listing is held back until reviewed. This check cannot confirm seat availability.','Trois lectures comparent les 121 fiches publiées. Toute modification ou absence bloque la visite concernée. La disponibilité des places reste à vérifier.')}</p>
 ${proofHint(proposed)}${commit('all',t('Check public records','Vérifier les fiches'))}`);
}
const fmt=at=>new Date(at).toLocaleTimeString('en-GB',{timeZone:'Europe/Paris'})+' CET';
async function complete(action){
 if(currentOp||!proposed.length)return;
 if($('#chooseWindow')?.open||$('#chooseWindow')?.dataset.dirty){$('#invalidVisit').textContent=t('Preview the visit first or close the time option.','Vérifiez le créneau ou fermez cette option.');$('#proposeVisit').focus();return}
 const visits=[...proposed],op=new AbortController();
 const ack=$('#agree')?.checked===true;
 if(action!=='all'&&action!=='export'&&visits.some(v=>v.requiresConfirmation)&&!ack){
    $('#agree')?.focus();$('#agree')?.setCustomValidity(t('Review these conditions first.','Vérifiez les conditions.'));$('#agree')?.reportValidity();$('#agree')?.setCustomValidity('');return;
 }
 currentOp=op;
 const ids=[...new Set(visits.map(s=>s.eventId))];
 modal(t('Checking Paris Data','Vérification Paris Data'),`<p id="progress" role="status">0 / ${ids.length}</p>${btn('cancel',t('Cancel','Annuler'))}`);
 try{
  const checked=await verifyRecords(catalogue,ids,{signal:op.signal,onPage:(done,total)=>{$('#progress').textContent=done+' / '+total}});
  if(op.signal.aborted)return;
  currentOp=null;
  const errors=[...checked].filter(([,v])=>v.status!=='verified');
  for(const [id,record] of checked)checks.set(id,record);
  lastAudit=t('Last check','Dernière vérification')+' · '+(action==='all'?t('full catalogue','catalogue entier'):t('selection','sélection'))+' · '+(ids.length-errors.length)+'/'+ids.length+' · '+fmt(new Date());
  if(errors.length||action==='all'){
   render();
   modal(errors.length?t('Some records need review','Fiches à vérifier'):t('All records matched','Toutes les fiches concordent'),`<p>${lastAudit}</p>
   <p>${t('Only the published fields were checked. No visit has been added and no tickets were reserved.','Seuls les champs publiés ont été vérifiés. Aucune visite ajoutée ni place réservée.')}</p>
   ${errors.length?`<p class="no">${t('No file exported. Check the affected records before continuing.','Aucun fichier exporté. Vérifiez les fiches avant de continuer.')}</p>`:''}
   ${lists(errors.slice(0,12).map(([id,v])=>id+' · '+reason(v.status)+' '+v.reason))}
   ${errors.length?btn('retryAll',t('Recheck all 121','Revérifier les 121 fiches')):''}${btn('cancel',t('Back to planner','Retour au programme'),'primary')}`);
   return;
  }
  if(action==='export'){
   const body=calendarFile(catalogue,visits,p,checked,confirmed);
   const href=URL.createObjectURL(new Blob([body],{type:'text/calendar;charset=utf-8'}));
   const a=document.createElement('a');a.href=href;a.download='Paris-2027-01-23.ics';a.click();
   setTimeout(()=>URL.revokeObjectURL(href),15000);
  }else{
   const candidate=[...selected];
   for(const s of visits){
     if(!assess(s,p,candidate).fits)throw Error(t('Your plan needs review.','Votre programme doit être vérifié.'));
     if(!candidate.some(v=>v.id===s.id))candidate.push(s);
   }
   if(candidate.length>8)throw Error('Plan limit');
   for(const s of visits)if(ack&&s.requiresConfirmation)confirmed.add(s.id);
   selected=candidate.sort(byTime);
  }
  close(false);page=0;render();$('#route').focus();note(lastAudit);
 }catch(e){
   if(op.signal.aborted)return;
   currentOp=null;render();
   modal(t('Review needed','À vérifier'),`<p class="no">${html(e.message)}</p><p>${t('Nothing added or exported.','Aucun ajout ni export.')}</p>`);
 }
}
function importFile(){
 loaded=null;
 modal(t('Local calendar import','Importer un calendrier local'),`<p>${t('Read busy times on 23 January only. No file is uploaded. Use individual events, up to 1 MB. Recurring series and embedded time zones require a single-event UTC export.','Seules les disponibilités du 23 janvier sont lues sur cet appareil. Aucun envoi. Événements uniques, 1 Mo maximum. Pour les séries et fuseaux intégrés, exportez un événement en UTC.')}</p>
 <input id="calendarInput" aria-label="iCalendar" type="file" accept=".ics,text/calendar">
 <div id="fileResult" aria-live="polite"></div>`);
}
async function parse(input){
 const f=input.files[0];if(!f)return;
 input.value='';loaded=null;const out=$('#fileResult');out.textContent='…';input.disabled=true;
 try{
  if(f.size>MAX_ICS_BYTES)throw Error('1 MB maximum');
  const x=parseBusyICS(new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer()));
  if(!out.isConnected)return;
  const times=x.busy.filter(b=>!p.busy.some(r=>r.locked&&r.start<=b.start&&b.end<=r.end));
  if(!times.length||times.length+p.busy.length>MAX_BUSY)throw Error(t('No new hours or too many events.','Aucun nouvel horaire ou trop d’événements.'));
  loaded=times;
  out.innerHTML=`<p class="criteria">${times.map(b=>b.start+'–'+b.end).join(' · ')}</p>${btn('applyFile',t('Add locked hours','Ajouter les indisponibilités'),'primary')}`;
 }catch(e){if(out.isConnected)out.innerHTML=`<p class="no">${html(e.message)}</p>`}
 finally{input.disabled=false}
}

function redraw(id){controls();render();if(id)$('#'+id)?.focus({preventScroll:true})}
document.addEventListener('input',e=>{
 const f=e.target;
 if(f.id==='calendarInput'){parse(f);return}
 if(['arrive','leave'].includes(f.id)){const win=$('#chooseWindow');win.dataset.dirty='true';if($('#commit'))$('#commit').disabled=true;$('#invalidVisit').textContent=t('Preview these times before adding.','Vérifiez d’abord cet horaire.');return}
 if(['adultAge','childAge','months'].includes(f.id))confirmed.clear();
 if(f.id==='search'){search=f.value;sample=false}
 else if(f.id==='postcode'){area=f.value;sample=false}
 else if(f.dataset.edge)p.busy[Number(f.dataset.n)][f.dataset.edge]=f.value;
 else if(Object.hasOwn(p,f.id)&&f.id!=='busy')p[f.id]=f.type==='checkbox'?f.checked:f.value===''?NaN:Number(f.value);
 else return;
 page=0;render();
});
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.mode){mode=b.dataset.mode;page=0;render();$('#'+b.id).focus({preventScroll:true});return}
 if(b.dataset.open){detail(selected.find(s=>s.id===b.dataset.open)||item(b.dataset.open));return}
 if(b.dataset.delete!==undefined){p.busy.splice(Number(b.dataset.delete),1);redraw('addTime');return}
 switch(b.id){
  case 'locale':fr=!fr;lastAudit='';shell();$('#locale').focus();break;
  case 'reset':confirmed.clear();p=defaults();mode='fits';page=0;search=area='';sample=false;menuOpen=false;shell();$('#reset').focus();break;
  case 'family':case 'solo':if((b.id==='solo')!==(p.childAge===null))confirmed.clear();p.childAge=b.id==='family'?(p.childAge??8):null;if(b.id==='solo')p.months=0;page=0;redraw(b.id);break;
  case 'mobileHits':$('#route').scrollIntoView();$('#route').focus({preventScroll:true});break;
  case 'prev':case 'next':page+=b.id==='next'?1:-1;render();$('#summary').focus();break;
  case 'proposeVisit':{
   try{detail(visitInside(item(proposed[0].id),$('#arrive').value,$('#leave').value))}
   catch{$('#invalidVisit').textContent=t('Use increasing times inside opening hours.','Respectez les horaires et l’ordre des heures.')}
   break;
  }
  case 'suggest':case 'export':displayPlan(b.id);break;
  case 'verifyAll':case 'retryAll':allRecords();break;
  case 'commit':complete(b.dataset.action);break;
  case 'close':case 'cancel':close();break;
  case 'clearPlan':modal(t('Clear all selected visits?','Vider les visites choisies ?'),`<p>${t('This affects this tab only. Files already downloaded remain unchanged.','Seul cet onglet est concerné. Les fichiers téléchargés restent inchangés.')}</p>${btn('doClear',t('Clear visits','Effacer les visites'),'primary')} ${btn('cancel',t('Cancel','Annuler'))}`);break;
  case 'doClear':selected=[];confirmed.clear();close(false);render();$('#route').focus();break;
  case 'remove':{const id=proposed[0].id;selected=selected.filter(s=>s.id!==id);confirmed.delete(id);close(false);render();$('#route').focus();break}
  case 'showAll':sample=false;search=area='';mode='fits';page=0;$('#search').value='';$('#postcode').value='';render();$('#search').focus();break;
  case 'demo':window.open('?example=months'+(fr?'&lang=fr':''),'_blank','noopener,noreferrer');break;
  case 'addTime':{const n=p.busy.filter(x=>!x.locked).length;if(n<5&&p.busy.length<MAX_BUSY){p.busy.splice(n,0,{start:'',end:''});menuOpen=true;redraw();document.querySelector('[data-n="'+n+'"]')?.focus()}break}
  case 'import':importFile();break;
  case 'applyFile':if(loaded){p.busy.push(...loaded);close(false);menuOpen=true;redraw('import')}break;
  case 'clearFile':p.busy=p.busy.filter(x=>!x.locked);redraw('import');break;
 }
});
async function start(){
 try{
   const res=await fetch('./data.json',{credentials:'omit',redirect:'error'});
   if(!res.ok)throw Error('HTTP '+res.status);
   catalogue=await res.json();
   if(!catalogue?.sessions?.length||catalogue.date!=='2027-01-23')throw Error('Invalid publication');
   if(demo)setExample();
   else if(/^\d{1,10}$/.test(query.get('event')||'')){search=query.get('event');mode='all'}
   shell();
 }catch(e){
   root.innerHTML=`<p class="note no">${t('Programme unavailable. Reload or visit the source.','Programme indisponible. Rechargez la page ou consultez la source.')} ${html(e.message)} ${external('https://opendata.paris.fr/explore/assets/que-faire-a-paris-/','Paris Data')}</p>`;
 }
}
start();
