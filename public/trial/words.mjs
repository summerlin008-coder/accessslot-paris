export const copy={
 en:{
  name:'Family trial', back:'Back to planner', delete:'Discard & exit', welcome:'Can we make reading night?',
  kicker:'Paris · 23 January 2027',lead:'Try planning an evening for an adult and an eight-year-old. Their sample calendar is ready.',
  agenda:'Three short tasks',steps:['Check the late reading','Try a different time','Check sign language access'],
  invite:'Optional · About 3 minutes',start:'Start the trial',guide:'Use the sample only. No account or personal calendar is needed. Skip or stop at any time.',
  local:'Your choices, completed actions and active seconds stay in this tab. A random code identifies this attempt. You choose whether to download or share it.',
  planner:'Example planner',gloss:'Planner labels',wait:'Loading the sample calendar…',error:'The sample did not load. No result was recorded.',retry:'Restart',
  step:'Task',of:'of',skip:'Skip',stop:'Stop & review',continue:'Next task',finish:'Review results',open:'Use planner',return:'Answer question',recorded:'Action observed',pending:'Action not seen yet',answer:'Choose one answer or skip.',
  questions:[
   {title:'Check the age limit',path:'Find Teen & adult stories at 20:00. Open its result and check the age range.',hint:'On a small screen, scroll below the calendar to the programme.',
    prompt:'What is the minimum age for this reading?',options:['7 years','11 years','No minimum age','I couldn’t tell'],
    why:'The session starts at age 11. The broader event label covers more than one reading.'},
   {title:'Try a time change',path:'Keep the 30-minute gap. Preview the suggested change, try it and open the review of Musical stories.',hint:'Look for Preview change, Try this change and Review session. Saving is disabled in the trial.',
    prompt:'What would adding this session to your plan do?',options:['Reserve a seat','Edit the original calendar','Keep a local plan only','I couldn’t tell'],
    why:'The library recommends a reservation. Saving a plan would neither book a place nor change the original calendar.'},
   {title:'Check sign language',path:'Turn on Sign language reception under Must have. Open the 19:30 Musical stories result at François Villon.',hint:'Look in Other libraries and select the result on the right of Musical stories.',
    prompt:'What does the listing say about sign language?',options:['It isn’t confirmed','It is provided','It is explicitly unavailable','I couldn’t tell'],
    why:'The venue has no confirmed sign language information for this session. Ask before relying on it.'}
  ],
  results:'Your trial, in this tab',partial:'You stopped early',overview:'Here are your submitted choices and actions. Only active time in this tab counts, up to an hour per task.',
  choices:'Your choice',seconds:'s',status:{skipped:'Skipped',stopped:'Stopped',unseen:'Not started',answered:'Answered'},
  mode:{practice:'Practice',automation:'Automated test','self-report':'Self-report · unverified'},
  attest:'I personally tried the planner as a participant. This was not an automated test, rehearsal or project-team run.',
  optional:'Optional feedback',explain:'For practice, leave the box empty. You can download your own result. Sharing on GitHub is optional and public.',
  preview:'View exact JSON',download:'Download JSON',again:'Start over',public:'Share publicly on GitHub',privacy:'GitHub will receive the result if you open a draft. Posting it makes your GitHub username and the result public. Never add personal details. You can close the draft without posting.',
  check:'I understand and want to open a draft on GitHub.',draft:'Open GitHub draft ↗',auto:'This browser reports automation. This practice result cannot be shared here as participant feedback.',
  gone:'Your local answers have been discarded.',restart:'Try again',help:'The planner is in English.',close:'Close the previous session with × to continue.'
 },
 fr:{
  name:'Essai en famille',back:'Retour au planning',delete:'Effacer et quitter',welcome:'On va à la Nuit de la lecture ?',
  kicker:'Paris · 23 janvier 2027',lead:'Préparez la soirée d’un adulte et d’un enfant de huit ans. Un agenda fictif est fourni.',
  agenda:'Trois courtes étapes',steps:['Vérifier l’âge minimum','Essayer un autre horaire','Vérifier l’accueil en langue des signes'],
  invite:'Facultatif · Environ 3 minutes',start:'Commencer l’essai',guide:'Utilisez l’exemple, sans compte ni agenda personnel. Passez une étape ou arrêtez quand vous voulez.',
  local:'Réponses, actions et temps actif restent dans cet onglet. Un code aléatoire distingue cet essai. Le téléchargement et le partage sont facultatifs.',
  planner:'Planning fictif',gloss:'Repères en anglais',wait:'Chargement de l’agenda fictif…',error:'Impossible de charger l’exemple. Aucun résultat enregistré.',retry:'Réessayer',
  step:'Étape',of:'sur',skip:'Passer',stop:'Arrêter et voir le bilan',continue:'Étape suivante',finish:'Voir le bilan',open:'Ouvrir le planning',return:'Répondre',recorded:'Action observée',pending:'Action non observée',answer:'Répondez ou passez cette étape.',
  questions:[
   {title:'Vérifier l’âge minimum',path:'Ouvrez le résultat de Teen & adult stories, la séance de 20 h, et vérifiez la tranche d’âge.',hint:'Age range signifie « tranche d’âge ». Sur mobile, descendez jusqu’aux séances.',
    prompt:'À partir de quel âge peut-on venir à cette séance ?',options:['7 ans','11 ans','Sans limite d’âge','Je n’ai pas trouvé'],
    why:'La séance est accessible à partir de 11 ans. La mention « tout public » concerne plusieurs séances.'},
   {title:'Essayer un autre horaire',path:'Gardez les 30 minutes de battement. Essayez la modification proposée puis ouvrez le détail de Musical stories.',hint:'Preview change = aperçu. Try this change = essayer. Review session = voir le détail. Sauvegarde désactivée.',
    prompt:'Que ferait l’ajout de cette séance au planning ?',options:['Réserver une place','Modifier l’agenda d’origine','Le garder dans cet onglet','Je n’ai pas trouvé'],
    why:'La bibliothèque recommande de réserver. Ajouter une séance au planning ne réserve aucune place et ne modifie pas le fichier d’origine.'},
   {title:'Vérifier l’accueil',path:'Cochez Sign language reception dans Must have, puis ouvrez Musical stories à 19 h 30 à la bibliothèque François Villon.',hint:'C’est le critère obligatoire « accueil en langue des signes ». Other libraries signifie « autres bibliothèques ».',
    prompt:'Que dit la fiche sur l’accueil en langue des signes ?',options:['Il reste à confirmer','Il est assuré','Il est explicitement indisponible','Je n’ai pas trouvé'],
    why:'La fiche ne confirme pas l’accueil en langue des signes. Renseignez-vous auprès de la bibliothèque.'}
  ],
  results:'Votre bilan dans cet onglet',partial:'Essai interrompu',overview:'Voici vos réponses et vos actions. Seul le temps actif dans cet onglet est compté, dans la limite d’une heure par étape.',
  choices:'Votre réponse',seconds:'s',status:{skipped:'Passée',stopped:'Interrompue',unseen:'Non commencée',answered:'Répondue'},
  mode:{practice:'Entraînement',automation:'Test automatisé','self-report':'Retour déclaré · non vérifié'},
  attest:'J’ai personnellement essayé le planning en tant que participant. Il ne s’agit ni d’un test automatisé, ni d’une répétition, ni d’un essai de l’équipe du projet.',
  optional:'Retour facultatif',explain:'Pour un entraînement, laissez la case vide. Vous pouvez télécharger votre résultat. Le partage sur GitHub est facultatif et public.',
  preview:'Voir les données JSON',download:'Télécharger le JSON',again:'Recommencer',public:'Partager publiquement sur GitHub',privacy:'Si vous ouvrez un brouillon, GitHub recevra le résultat. En le publiant, vous rendez publics votre nom d’utilisateur GitHub et votre résultat. N’ajoutez aucune donnée personnelle. Vous pouvez fermer le brouillon sans le publier.',
  check:'J’ai compris et je souhaite ouvrir un brouillon sur GitHub.',draft:'Ouvrir un brouillon GitHub ↗',auto:'Le navigateur indique un test automatisé. Ce résultat ne peut pas être partagé ici comme retour d’une personne.',
  gone:'Vos réponses locales ont été effacées.',restart:'Recommencer',help:'Les consignes expliquent les boutons en anglais.',close:'Fermez la fiche précédente avec × pour continuer.'
 }
};
