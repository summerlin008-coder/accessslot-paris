// Derived from Ville de Paris, Que Faire à Paris ? (ODbL 1.0). See docs/audience.md.
// Build-only. No network access, HTML, contact details or verbatim programmes.
import {createHash} from 'node:crypto';
import {fields,proof} from './eligibility-proof.mjs';

const split = {
  76279: [['17:30','18:00'],['18:30','19:30'],['20:00','21:00']],
  127493: [['10:30','11:00'],['11:00','11:30']],
  128205: [['10:30','11:15'],['11:30','12:15']]
};

function eventId(row) {
  const id=String(row?.id??row);
  if(!Object.hasOwn(proof,id)) throw Error('Unreviewed Paris event ID');
  return id;
}

export function slotsFor(row) {
  return split[eventId(row)]?.map(([start,end])=>({start,end,split:true}))??null;
}

export function evidenceDigest(row) {
  if(!fields.every(k=>Object.hasOwn(row,k)))throw Error('Incomplete admission evidence');
  return createHash('sha256').update(JSON.stringify(fields.map(k=>row[k]))).digest('hex');
}

const registry = {};
const all=['all',0,null], adult=['adult',null,null], unknown=['unknown',null,null];
const range=(min,max=null)=>['range',min,max];
const child=(min,max=null)=>['child',min,max];
const family=(min,max=null,months)=>['family',min,max,months];
const fact=(en,fr,source='description')=>({en,fr,source});
const verify=(...args)=>({...fact(...args),check:true});
const gap=(...args)=>({...fact(...args),gap:true});
const capacity=fact('Admission depends on available space.','Entrée dans la limite des places disponibles.','price_detail');
const childAdmission=verify('Check whether an accompanying adult needs a separate place.','Vérifier si la personne accompagnante doit aussi avoir une place.','audience');
const youthAdmission=verify('Youth and adults. Check the minimum age for a minor.','Jeunes et adultes. Vérifier l’âge minimum pour un mineur.','audience');
const minInDetails=new Set([76279,124890,126902,127464,127471,127493,127661,127757,127835,127899,127955,127969,128205,128229,128405,128408,128506,128866]);

function slot(id,start,slug,profile,booking,...notes) {
  const key=id+'-'+start.replace(':','');
  if(registry[key])throw Error('Duplicate admission rule for '+key);
  const [audienceType,minAge,maxAge,months] = profile;
  const childOnly = audienceType==='child'||audienceType==='family';
  if(audienceType==='child')notes.push(childAdmission);
  const info=notes.filter(x=>!x.gap),missing=notes.filter(x=>x.gap);
  const basis=new Set(['audience','access_type']);
  if(minInDetails.has(Number(id)))basis.add('description');
  if(Number(id)===128518)basis.add('lead_text');
  if(Number(id)===49961 || Number(id)===126896)basis.add('date_description');
  for(const note of notes)basis.add(note.source);
  const record={
    slug,audienceType,minAge,maxAge,childOnly,adultOnly:audienceType==='adult',
    minMonths:months??(minAge===null?null:minAge*12),
    maxMonthsInclusive:maxAge===null?null:(maxAge+1)*12-1,
    booking,bookingRequired:booking==='unknown'?null:booking==='required',
    conditions:info.map(x=>x.en),conditionsFr:info.map(x=>x.fr),
    gaps:missing.map(x=>x.en),gapsFr:missing.map(x=>x.fr),basis:[...basis],
    requiresConfirmation:info.some(x=>x.check),
    eligibleForPlanning:!missing.length,sourceDigest:proof[id][1]
  };
  for(const value of Object.values(record))if(Array.isArray(value))Object.freeze(value);
  registry[key]=Object.freeze(record);
}
function event(id,...args) {
  if(split[id]) throw Error('A split programme must be reviewed session by session');
  for(const start of proof[id][0])slot(id,start,...args);
}

// Each of these 33 source descriptions explicitly says under six. The nearby
// schoolyard programme has a different supervision rule and is outside the review.
const nurseries = {
  11050:'louis-blanc',11117:'la-garenne',11206:'laure-diebold',11207:'saint-charles',11208:'chanzy',
  11209:'versailles',11212:'bichat',11214:'montera',11215:'pereire',11234:'fontaine-mulard',
  11236:'marguerite-long',11398:'bassompierre',11427:'monplaisir',11516:'cite-lepage',19842:'rambuteau',
  19844:'pretres-saint-severin',19846:'folie-regnault',19847:'villiot',19848:'cabanis',41823:'baptiste-renard',
  41829:'la-vieuville',41834:'madeleine-reberioux',70430:'dagorno',70952:'mariniers',70954:'lefebvre',
  70955:'aubervilliers',70956:'crimee',90006:'garanciere',90007:'popincourt',91388:'la-rochefoucauld',
  91390:'schloesing',98053:'pixerecourt',118301:'convention'
};
for(const [id,slug] of Object.entries(nurseries))event(id,'family-'+slug,family(0,5),'none',
  fact('Family session with a child under six.','Accueil en famille avec un enfant de moins de six ans.'),capacity);

event(34183,'digital-podcast',range(15),'required',
  gap('Likely the same workshop as 49961. The general Saturday hours end an hour earlier.','Probable doublon de 49961. Les horaires généraux du samedi se terminent une heure plus tôt.'));
event(49961,'podcast-studio',range(15),'required',
  fact('Registration opens 26 December.','Inscriptions à partir du 26 décembre.','description'),
  verify('The workshop involves recording and online distribution. Check participation terms.','L’atelier prévoit un enregistrement et une diffusion en ligne. Vérifier les modalités de participation.'));
event(57965,'bike-repair',all,'recommended',
  fact('Free entry. Optional spare parts are payable by card only.','Entrée libre. Les pièces éventuelles se règlent uniquement par carte.'));
slot(76279,'17:30','acted-stories',child(4,7),'none');
slot(76279,'18:30','illustrated-stories',child(8),'none',
  fact('The listing says older than seven for this segment.','Cette partie s’adresse aux plus de sept ans.'));
slot(76279,'20:00','evening-extract',unknown,'none',
  gap('Only the overall closing time is given. This reading has no separate age or end time.','Seule la fin de soirée est indiquée. Âge et heure de fin de cette lecture à vérifier.'));
event(77626,'climopoly',child(12,18),'required',
  fact('Ages 12–18 are suggested. Registration closes 6 January.','Âges conseillés de 12 à 18 ans. Fin des inscriptions le 6 janvier.'),
  gap('All five Saturdays in the same time slot are required. A single day cannot establish attendance.','Présence obligatoire les cinq samedis au même créneau. Une seule journée ne suffit pas.'));
event(92346,'conservatoire',range(null),'none',youthAdmission,capacity);
event(103262,'board-games',range(null),'none',
  verify('Children and adults. Check the minimum age for the selected game.','Enfants et adultes. Vérifier l’âge minimum du jeu choisi.','audience'));
event(108693,'french-conversation',range(null),'none',youthAdmission,
  verify('Intermediate French is required.','Un niveau intermédiaire en français est requis.'));
event(109294,'climate-cafe',all,'none',fact('No purchase required to enter.','Accès sans obligation de consommer.','description'));
event(111062,'iranica',all,'none');
event(115876,'spectres',all,'recommended',fact('Voluntary contribution.','Participation au montant libre.','price_detail'));
event(116632,'virtual-reality',range(12),'none',capacity,
  fact('Individual turns last 20 minutes within the listed window.','Les passages individuels durent 20 minutes pendant la plage indiquée.'));
event(116801,'act-of-attention',all,'none');
event(117197,'ogresses',all,'none',fact('Exhibition admission is free.','Accès libre à l’exposition.','price_detail'));
event(117608,'culture-cafe',range(15,132),'none');
event(117942,'visionnaires',all,'none');
event(117992,'semons-nos-resistances',all,'none');
event(118002,'cassini-map',all,'none');
event(118193,'retraite-papa',all,'none');
event(124350,'open-art',range(null),'none',youthAdmission,
  fact('Bring art materials if possible.','Apporter du matériel si possible.'));
event(124353,'story-crafts',child(4,10),'required');
event(124890,'maison-des-petits',family(0,5),'none',
  fact('Parent and child, birth through age five. The venue confirms this range.','Parents et enfants de la naissance à cinq ans révolus. Tranche confirmée par le lieu.'),
  fact('Last admission at 17:00. Capacity 30.','Dernière entrée à 17 h. Capacité de 30 personnes.'));
event(125276,'from-rasht',all,'none');
event(125750,'glyphmaker',all,'none');
event(125931,'wingspan',all,'none');
event(126553,'dream-read-grow',all,'none');
event(126834,'filigranes',range(null),'none',youthAdmission);
event(126867,'jean-marquis',all,'none');
event(126896,'creative-residency',unknown,'unknown',
  gap('The series lists age 7+ and a noon finish. The dedicated podcast listing 49961 gives 15+ and a 13:00 finish.','Le cycle indique dès 7 ans et une fin à midi. La fiche podcast 49961 indique dès 15 ans et une fin à 13 h.'));
event(126898,'see-of-sadness',all,'recommended');
event(126902,'literary-performance',range(15),'none');
event(127125,'painting-and-literature',all,'none');
event(127131,'friday-person',all,'none',fact('Separate morning and afternoon opening periods.','Deux plages de visite distinctes, matin et après-midi.','date_description'));
event(127326,'mimi-cracra',all,'none');
event(127396,'musical-stories',range(6),'recommended',fact('Registration opens 26 December.','Inscriptions à partir du 26 décembre.','description'));
event(127412,'james-barnor',all,'none');
event(127464,'signed-stories',family(4),'required',
  fact('Family performance in French and French Sign Language.','Spectacle familial bilingue français et langue des signes française.'),
  fact('Registration opens one month before the performance.','Inscriptions un mois avant le spectacle.','access_link_text'));
event(127471,'pepito',family(3,6),'required',
  fact('Family show. Registration opens 23 December.','Spectacle en famille. Inscriptions à partir du 23 décembre.'));
const margotines=fact('Registration opens 23 December.','Inscriptions à partir du 23 décembre.','price_detail');
slot(127493,'10:30','margotines-babies',family(0,2,6),'required',margotines,
  fact('For babies aged six months through two years.','Pour les bébés de six mois à deux ans.'));
slot(127493,'11:00','margotines-children',family(3,6),'required',margotines);
event(127504,'ensemble',all,'none');
event(127579,'living-library',range(10),'none');
event(127661,'pop-up-symphony',child(3),'required');
event(127665,'youth-reading-space',unknown,'none',
  gap('Children’s area. No specific age band is stated for the readings.','Espace jeunesse. Les lectures ne précisent pas de tranche d’âge.'));
event(127749,'enfances',adult,'none',capacity);
event(127756,'cineponti',child(5),'recommended');
slot(127757,'18:30','family-stories',range(7,107),'required');
slot(127757,'20:00','teen-adult-stories',range(11,111),'required');
event(127772,'literary-ball',adult,'none',
  fact('The ball is open to adults. Registration applies to the earlier workshop.','Bal en entrée libre pour les adultes. L’inscription concerne l’atelier précédent.','price_detail'));
event(127775,'story-cabin',family(5,11),'required',
  fact('An adult must accompany each child.','Les enfants doivent être accompagnés d’un adulte.','price_detail'));
event(127835,'writing-before-ball',range(15),'required',
  fact('Registration is compulsory from age 15.','Atelier dès 15 ans sur réservation.','price_detail'),
  gap('Participants must also be available after 18:00 for the ball. Confirm the extra hours.','Une disponibilité après 18 h est également demandée pour le bal. Vérifier la durée supplémentaire.'));
event(127870,'illumination',child(8),'required',
  fact('Registration opens 20 December.','Inscriptions à partir du 20 décembre.'));
event(127878,'ascending-gravity',all,'none');
event(127899,'reading-party',range(10),'required');
event(127915,'family-photography',all,'none');
event(127955,'illustrated-reading',range(10),'recommended',
  verify('Registration opens 23 December. Confirm walk-in entry because the text asks visitors to sign up.','Inscriptions dès le 23 décembre. Vérifier les entrées sans réservation car le texte demande une inscription.','price_detail'));
event(127969,'childhood-readings',unknown,'unknown',
  gap('The header gives 14+ and no booking. The programme says 9+ and registration from 9 January.','La fiche indique dès 14 ans sans réservation. Le programme indique dès 9 ans avec inscription à partir du 9 janvier.'));
event(128124,'bedside-books',range(16),'none');
const rimbaud=fact('Reserve with the library from 5 January.','Réserver auprès de la bibliothèque à partir du 5 janvier.');
slot(128205,'10:30','story-mat-younger',child(2,4),'required',rimbaud);
slot(128205,'11:30','story-mat-older',child(5,7),'required',rimbaud);
event(128227,'childhood-excerpts',all,'none',
  fact('Listening is open. Contact the library to read an excerpt, up to five minutes.','Écoute en accès libre. Contacter la bibliothèque pour lire un extrait de cinq minutes maximum.'));
event(128229,'pyjama-evening',unknown,'required',
  gap('Stories at 17:00 for ages 1–4 and dancing at 19:30 for 4+. The individual end times are missing.','Histoires à 17 h pour les 1–4 ans et danse à 19 h 30 dès 4 ans. Les heures de fin manquent.'));
event(128246,'silent-metamorphoses',all,'none');
event(128327,'family-story-hour',family(2),'none');
event(128342,'story-hour',child(5),'recommended');
event(128405,'heure-joyeuse',unknown,'required',
  gap('Age conflict. The header gives 1–3 and the programme gives 4+.','Âges contradictoires. L’en-tête indique 1–3 ans et le programme dès 4 ans.'));
event(128408,'machinations',child(7),'required',
  fact('Registration opens 29 December.','Inscriptions à partir du 29 décembre.'));
event(128430,'farm-reading-room',range(3),'none');
event(128464,'forney-reading',range(16),'required');
event(128489,'crime-fiction',adult,'recommended',
  fact('Booking is advised from 5 January.','Réservation conseillée à partir du 5 janvier.'));
event(128506,'read-aloud',range(12),'required',
  fact('Bring a text about childhood to read in five minutes or less.','Apporter un texte sur l’enfance à lire en cinq minutes au maximum.'));
event(128518,'musical-tales',range(9),'required');
event(128521,'cello-reading',all,'required',
  fact('Book through Bibliocité.','Réserver auprès de Bibliocité.','price_detail'));
event(128530,'city-opening',all,'none');
event(128533,'theatre-workshop',child(8,12),'required',
  fact('Bookings open in late December.','Ouverture des réservations fin décembre.','price_detail'));
event(128559,'new-horizon',all,'none');
event(128581,'edo-tokyo',all,'none');
event(128740,'participatory-budget',all,'none');
event(128750,'urbex-graffiti',all,'none');
event(128801,'digital-youth',unknown,'required',
  gap('The programme describes 16 January and 13 February. No age or activity is specified for 23 January.','Le programme détaille le 16 janvier et le 13 février. Ni âge ni activité précisés pour le 23 janvier.'));
event(128852,'photo-graphics',all,'none');
event(128866,'saturday-stories',family(0,6),'none');
event(128874,'baby-story-hour',family(0,3),'none',
  fact('The title specifies ages 0–3 despite a negative age field.','Le titre indique 0–3 ans malgré un minimum négatif dans la fiche.','title'),
  fact('Groups must contact the library at least a week in advance.','Les groupes doivent prévenir la bibliothèque au moins une semaine avant.'));
event(128875,'young-story-hour',child(4,7),'none');
event(128889,'le-select',all,'none');
event(128899,'ink-and-gold',all,'none');
event(128983,'summer-memories',all,'none');
event(129216,'farm-keeper',range(2),'required',
  verify('Each participant needs a separate form. Children must have an adult. Check when the form opens.','Un formulaire par personne. Présence d’un adulte exigée pour les enfants. Vérifier l’ouverture du formulaire.'));
event(129275,'write-a-story',child(5),'required',
  fact('Reading and writing skills are not required.','Savoir lire ou écrire n’est pas nécessaire.'));
event(129314,'la-pepite',all,'recommended');
event(129315,'fifty-texts',all,'none');

export const ELIGIBILITY=Object.freeze(registry);

/** Supply the raw row for source-change protection. ID alone reads the frozen review. */
export function eligibility(row,start) {
  const id=eventId(row);
  if(row && typeof row==='object' && ['description','lead_text','price_detail'].some(k=>Object.hasOwn(row,k))) {
    if(evidenceDigest(row)!==proof[id][1]) throw Error('Review changed admission evidence for event '+id);
  }
  const time=/^(?:2027-01-23T)?(\d\d):(\d\d)(?::00(?:\+\d\d:\d\d|Z)?)?$/.exec(start);
  const record=time && ELIGIBILITY[id+'-'+time[1]+time[2]];
  if(!record)throw Error('Unreviewed session start for event '+id);
  return record;
}
