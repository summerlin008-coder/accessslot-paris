// The private review action is deliberately absent from this remote catalogue.
import { listingAction } from "../agent/listing-action.mjs";
export function registerActions(actions) {
  actions.register(listingAction(true));
}
