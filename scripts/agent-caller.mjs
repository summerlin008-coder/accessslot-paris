// Browser example for a separate origin. Serve this example under /scripts/
// beside a copy of the reference action runtime under /public/runtime/.
import {ActionRegistry} from "../public/runtime/actions.js";
import {registerRemoteActions} from "../public/runtime/action-transport.js";

/** Call the planner's only exported action. No app state, user keys or model calls. */
export async function inspectFromAnotherSite({base,eventId,consent}={}) {
  if(typeof eventId!=="string" || !/^[0-9]{1,10}$/.test(eventId)) throw Error("Only numeric event IDs are allowed.");
  const target=new URL(base);
  const loopback=["127.0.0.1","localhost","[::1]"].includes(target.hostname);
  if((target.protocol!=="https:" && !(target.protocol==="http:" && loopback)) || target.username ||
     target.password || target.search || target.hash || target.origin===location.origin) {
    throw Error("Select a trusted separate HTTPS site or local test host.");
  }
  if(!target.pathname.endsWith("/")) target.pathname+="/";
  const network="accessslot_paris";
  const destination={origin:target.origin,networkUrl:new URL(network,target).href,action:"inspect_listing",eventId};
  if(await consent?.(Object.freeze(destination))!==true) throw Error("The public read was declined.");
  const response=await fetch(new URL("agent-manifest.json",target),{
    referrerPolicy:"no-referrer",credentials:"omit",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000),
  });
  if(!response.ok) throw Error("Manifest HTTP "+response.status);
  const manifest=await response.json();
  if(!manifest.networks.some(item=>item.name===network) || manifest.actions?.version!==1 ||
     manifest.actions.bridge!=="./bridge/action-bridge.html" || !manifest.actions.agentTools.includes(destination.action)) {
    throw Error("The planner does not publish the expected public action.");
  }
  const scope={base:target.href.slice(0,-1),network};
  const registry=new ActionRegistry();
  await registerRemoteActions(registry,scope,manifest);
  const catalogue=registry.catalog(scope);
  const read=catalogue.find(item=>item.name===destination.action);
  if(!read || read.effect!=="read" || read.availability!=="bridge" || catalogue.length!==1) {
    throw Error("Unexpected action catalogue.");
  }
  const plan=registry.prepare({kind:"action",action:read.ref,arguments:{eventId}});
  const [receipt]=await registry.execute(plan,async ([item])=>
    item.effect==="read" && item.origin===target.origin && item.action===destination.action &&
    Object.keys(item.arguments).length===1 && item.arguments.eventId===eventId,crypto.randomUUID());
  if(receipt.status!=="succeeded" || receipt.result?.eventId!==eventId || receipt.result?.reviewOnly!==true) {
    throw Error("No matching public listing receipt.");
  }
  return {network,origin:target.origin,action:read.name,requestId:receipt.requestId,result:receipt.result};
}
