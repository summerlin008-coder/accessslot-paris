import { eventInput, publicId } from "../public-id.js";

export function registerActions(actions) {
  actions.register({
    name: "read_sessions", effect: "read", availability: "bridge", callerOrigins: ["*"],
    description: "Read published Paris session times, ages, access labels and booking terms for one listed eventId. Historical snapshot. No seat inventory.",
    inputSchema: eventInput(),
    async execute({ eventId }, { signal } = {}) {
      publicId(eventId);
      const response = await fetch(new URL("../events.json", import.meta.url), {
        credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", cache: "no-store", signal,
      });
      if (!response.ok) throw new Error("Public catalog HTTP " + response.status);
      const { retrievedAt, sessions } = await response.json();
      const selected = sessions.filter(s => s.eventId === eventId);
      if (!selected.length) throw new Error("No public sessions for this event.");
      return { eventId, retrievedAt, sessions: selected };
    },
  });
}
