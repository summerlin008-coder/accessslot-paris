import { listingAction } from "./listing-action.mjs";
import { eventInput, publicId } from "./public-id.js";

export function registerActions(actions) {
  actions.register({
    name: "prepare_review", effect: "read", availability: "local-only",
    description: "Identify the event for the page's private schedule review. Select the requested eventId. This cannot add an outing or book a ticket.",
    inputSchema: eventInput(),
    execute({ eventId }) {
      return { eventId: publicId(eventId), action: "show-public-sessions-for-review", booked: false };
    },
  });
  actions.register(listingAction());
}
