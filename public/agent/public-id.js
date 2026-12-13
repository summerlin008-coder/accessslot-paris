// The only user-selected value that a site action may disclose.
export const EVENT_IDS = Object.freeze(["127757", "127775", "127396", "128506"]);
export function publicId(id) {
  if (!EVENT_IDS.includes(id)) throw new Error("Choose a published Paris event.");
  return id;
}
export function eventInput() {
  return {
    type: "object", additionalProperties: false, required: ["eventId"],
    properties: { eventId: { type: "string", enum: [...EVENT_IDS], description: "The selected public event number." } },
  };
}
