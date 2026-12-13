// Fixed, local release files only. Nothing in a request influences a path or host.
import {readFileSync,existsSync} from "node:fs";
import {createHash} from "node:crypto";

const base=existsSync(new URL("./data/",import.meta.url)) ? "./data/" : "../public/";
export const paths=["listing/index.json","partner/events.json","city/data.json"];
const snapshotCache=new Map();
const DATE="2027-01-23";
const license="https://opendatacommons.org/licenses/odbl/1-0/";
function load(path) {
  if(!snapshotCache.has(path)) {
    const bytes=readFileSync(new URL(base+path,import.meta.url));
    const sha256=createHash("sha256").update(bytes).digest("hex");
    if(base==="./data/") {
      const pins=JSON.parse(readFileSync(new URL("./checksums.json",import.meta.url)));
      if(pins[path]!==sha256) throw Error("Snapshot mismatch.");
    }
    const data=JSON.parse(bytes);
    const source=data.source || data.dataset;
    if(data.date!==DATE || !Number.isFinite(Date.parse(data.retrievedAt)) || data.license!==license ||
       typeof source!=="string" || new URL(source).origin!=="https://opendata.paris.fr") throw Error("Invalid snapshot.");
    const evidence={
      date:data.date,timeZone:"Europe/Paris",retrievedAt:data.retrievedAt,
      publisher:"Ville de Paris · Que Faire à Paris ?",source,license,sha256,
      requiresRecheck:true,reviewOnly:true,
      caution:"Dated public evidence. Recheck the city listing and venue before travel. Reserve separately if required. No booking, seat or route is confirmed. Null means unknown.",
    };
    snapshotCache.set(path,{data,evidence});
  }
  return snapshotCache.get(path);
}

const idPattern="^[0-9]{1,10}$";
const clock="^(?:[01][0-9]|2[0-3]):[0-5][0-9]$";
const fields={
  eventId:{type:"string",pattern:idPattern,description:"Optional public event ID, such as 127493."},
  offset:{type:"integer",minimum:0,maximum:10000,default:0,description:"Start at this zero-based match. Use nextOffset from the previous page."},
  postcode:{type:"string",pattern:"^75[0-9]{3}$",description:"Paris venue postcode, for example 75014."},
  startAtOrAfter:{type:"string",pattern:clock,description:"Earliest start on 23 January, HH:MM Paris time."},
  mustEndBy:{type:"string",pattern:clock,description:"Latest known end, HH:MM Paris time."},
  mobility:{type:"boolean",description:"True requires an affirmative reduced-mobility access label. False imposes no filter."},
  signLanguage:{type:"boolean",description:"True requires an affirmative sign-language reception label. Hearing support alone does not qualify."},
  limit:{type:"integer",minimum:1,maximum:10,default:5},
};
const byId={eventId:{type:"string",pattern:idPattern,description:"Public numeric event ID as a string, for example 127757."}};
const annotations={readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false};
function tool(name,description,properties,required,more) {
  const output={
    date:{type:"string"},timeZone:{type:"string"},retrievedAt:{type:"string"},
    publisher:{type:"string"},source:{type:"string"},license:{type:"string"},sha256:{type:"string"},
    requiresRecheck:{type:"boolean"},reviewOnly:{type:"boolean"},caution:{type:"string"},...more,
  };
  return {name,description,annotations,
    inputSchema:{type:"object",properties,required,additionalProperties:false},
    outputSchema:{type:"object",properties:output,required:Object.keys(output),additionalProperties:false},
  };
}
const slots={type:"array",items:{type:"object"}};
const flag={type:["boolean","null"]};
export const tools=[
  tool("inspect_listing","Screen one event in the 23 January 2027 Paris public index. Check conflicting time offsets, audience ambiguity and missing access labels. Use read_sessions for reviewed hours.",byId,["eventId"],{
    eventId:byId.eventId,url:{type:"string"},slotCount:{type:"integer"},offsetConflict:{type:"boolean"},
    multipleAllAges:{type:"boolean"},hearingWithoutSign:{type:"boolean"},pmr:flag,deaf:flag,blind:flag,signLanguage:flag,
  }),
  tool("read_sessions","Read the five manually reviewed library sessions by event ID (127757, 127775, 127396 or 128506). Compare age bands, local wall time and booking terms. Never send visitor data.",byId,["eventId"],{eventId:byId.eventId,sessions:slots}),
  tool("find_sessions","Find timetable-ready free Paris sessions on 23 January 2027. Only public filters. Month bounds take precedence over age in years. Show conditions and requiresConfirmation. Recheck before visiting. Never supply personal data.",fields,[],{
    total:{type:"integer"},returned:{type:"integer"},nextOffset:{type:["integer","null"]},sessions:slots,
  }),
];

function valid(args,schema) {
  return args && typeof args==="object" && !Array.isArray(args) &&
    schema.required.every(key=>Object.hasOwn(args,key)) && Object.entries(args).every(([key,value])=>{
      if(!Object.hasOwn(schema.properties,key))return false;
      const rule=schema.properties[key];
      if(rule.type==="integer")return Number.isInteger(value)&&value>=rule.minimum&&value<=rule.maximum;
      return typeof value===rule.type && (!rule.pattern || new RegExp(rule.pattern).test(value));
    });
}
const bool=value=>typeof value==="boolean"?value:null;
function cityLink(value){
  const url=new URL(value);
  if(url.origin!=="https://www.paris.fr" || !url.pathname.startsWith("/evenements/") || url.search || url.hash ||
    url.username || url.password)throw Error("Unrecognized source.");
  return url.href;
}
const clean=value=>typeof value==="string"?value.replace(/[\u0000-\u001f\u007f<>]/g," ").slice(0,240):null;
function session(s,wide=false) {
  const knownAge=value=>Number.isSafeInteger(value)?value:null;
  return {
    id:clean(s.id),eventId:clean(s.eventId),title:clean(s.title),venue:clean(s.venue),address:clean(s.address),
    sourceUrl:cityLink(s.sourceUrl),start:clean(s.start),end:clean(s.end),
    minAge:knownAge(s.minAge),maxAge:knownAge(s.maxAge),childOnly:bool(s.childOnly),
    pmr:bool(s.pmr),deaf:bool(s.deaf),blind:bool(s.blind),signLanguage:bool(s.signLanguage),
    booking:["required","recommended","none","unknown"].includes(s.booking)?s.booking:"unknown",
    ...(wide?{postcode:clean(s.postcode),ready:s.ready===true,adultOnly:bool(s.adultOnly),
      minMonths:knownAge(s.minMonths),maxMonthsInclusive:knownAge(s.maxMonthsInclusive),
      requiresConfirmation:s.requiresConfirmation!==false,bookingRequired:bool(s.bookingRequired),
      startUtc:clean(s.startUtc),endUtc:clean(s.endUtc),split:bool(s.split),
      audienceType:clean(s.audienceType),conditions:Array.isArray(s.conditions)?s.conditions.map(clean).filter(Boolean):[]}:
      {titleFr:clean(s.titleFr),accompaniedByAdult:s.childOnly===true}),
  };
}
function error(text){return {isError:true,content:[{type:"text",text}]};}
function success(result){return {isError:false,structuredContent:result,content:[{type:"text",text:JSON.stringify(result)}]};}
export function call(name,args) {
  const def=tools.find(x=>x.name===name);
  if(!def || !valid(args,def.inputSchema))return error("Invalid arguments. Use only the documented public fields and types.");
  try {
    const {eventId}=args;
    if(name==="inspect_listing"){
      const {data,evidence}=load(paths[0]);
      const row=data.rows.find(item=>item.id===eventId);
      if(!row)return error("Event absent from this publication. No conclusion is possible.");
      return success({...evidence,eventId,url:cityLink(row.url),slotCount:row.slotCount,
        offsetConflict:row.offsetConflict,multipleAllAges:row.multipleAllAges,
        pmr:bool(row.pmr),deaf:bool(row.deaf),blind:bool(row.blind),signLanguage:bool(row.signLanguage),
        hearingWithoutSign:row.deaf===true && row.signLanguage!==true});
    }
    if(name==="read_sessions"){
      const {data,evidence}=load(paths[1]);
      const sessions=data.sessions.filter(s=>s.eventId===eventId).map(s=>session(s));
      if(!sessions.length)return error("No reviewed library session for this ID. Use inspect_listing for screening.");
      return success({...evidence,eventId,sessions});
    }
    if(args.startAtOrAfter && args.mustEndBy && args.startAtOrAfter>=args.mustEndBy) {
      return error("Use an increasing time window within one Paris day.");
    }
    const {data,evidence}=load(paths[2]);
    if(eventId && !data.sessions.some(s=>s.eventId===eventId))return error("Event absent from this publication. No conclusion is possible.");
    const matches=data.sessions.filter(row=>row.ready===true &&
      (!eventId || row.eventId===eventId) &&
      (!args.postcode || row.postcode===args.postcode) &&
      (!args.startAtOrAfter || row.start>=args.startAtOrAfter) &&
      (!args.mustEndBy || row.end && row.end<=args.mustEndBy) &&
      (!args.mobility || row.pmr===true) && (!args.signLanguage || row.signLanguage===true))
      .sort((a,b)=>a.start.localeCompare(b.start)||a.id.localeCompare(b.id));
    const start=args.offset??0;
    const sessions=matches.slice(start,start+(args.limit??5)).map(s=>session(s,true));
    const end=start+sessions.length;
    return success({...evidence,total:matches.length,returned:sessions.length,nextOffset:end<matches.length?end:null,sessions});
  } catch {
    return error("The local publication is missing or invalid. Replace the package with an intact release.");
  }
}
