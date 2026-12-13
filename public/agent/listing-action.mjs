// Only the static public desk can be called from another origin. It imports no planner state.
export function listingAction(share=false) {
  return {
    name:"inspect_listing", effect:"read", availability:share?"bridge":"local-only",
    callerOrigins:share?["*"]:[], timeoutMs:12000,
    description:"Inspect one Paris public listing for 23 January 2027 by numeric event ID. Returns dated catalogue evidence only. Never confirms a booking, personal suitability or seat availability.",
    inputSchema:{
      type:"object",required:["eventId"],additionalProperties:false,
      properties:{eventId:{type:"string",minLength:1,maxLength:10,description:"One public event ID, ASCII digits only."}},
    },
    async execute({eventId}) {
      if(typeof eventId!=="string" || !/^[0-9]{1,10}$/.test(eventId)) throw Error("Expected a numeric public event ID.");
      const {inspectListing}=await import("../listing/desk.mjs");
      return inspectListing({eventId});
    }
  };
}
