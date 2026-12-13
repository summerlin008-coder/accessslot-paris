import { registerActions as sharedRead } from "./bridge/bridge-actions.js";

export function registerActions(actions) {
  sharedRead({ register: definition => actions.register({ ...definition, availability: "local-only", callerOrigins: [] }) });
}
