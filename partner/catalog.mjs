const status = document.querySelector("#status");
document.querySelector("#network").textContent = new URL("accessslot_public",import.meta.url).href;
const label = value => value===true ? "Listed" : value===false ? "Unavailable" : "Unknown";
const element = (tag,text,cls="") => {
  const node=document.createElement(tag);
  node.textContent=text;
  node.className=cls;
  return node;
};
function render(s) {
  const row=document.createElement("article");
  const when=document.createElement("div");
  when.append(element("p",s.start+" – "+s.end,"time"),element("p","Event "+s.eventId));
  const where=document.createElement("div");
  const source=element("a","City listing");
  const url=new URL(s.sourceUrl);
  if(url.origin!=="https://www.paris.fr") throw Error("Unrecognized city URL");
  source.href=url.href;
  where.append(element("h2",s.title),element("p",s.venue),source);
  const labels=element("ul","","facts");
  const ages = s.minAge!=null ? (s.maxAge!=null ? s.minAge+"–"+s.maxAge : s.minAge+"+") : "Check listing";
  for(const text of [
    (s.childOnly?"With an adult · ages ":"Ages · ")+ages, "Mobility access · "+label(s.pmr),
    "Hearing support · "+label(s.deaf), "Sign language · "+label(s.signLanguage),
    "Visual access · "+label(s.blind), "Reservation · "+s.booking
  ]) labels.append(element("li",text));
  row.append(when,where,labels);
  return row;
}
try {
  const response=await fetch("./events.json",{credentials:"omit",redirect:"error"});
  if(!response.ok) throw Error("HTTP "+response.status);
  const {sessions,retrievedAt}=await response.json();
  document.querySelector("#sessions").replaceChildren(...sessions.map(render));
  status.textContent="Public snapshot · "+retrievedAt.slice(0,10)+" · "+sessions.length+" sessions";
} catch(error) {
  status.textContent="Unable to load the catalogue. "+error.message+". Reload to try again.";
}
