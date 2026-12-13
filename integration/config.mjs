// Prints a local host configuration for review. Never reads or changes settings.
import {fileURLToPath} from "node:url";
console.log(JSON.stringify({mcpServers:{"accessslot-paris":{
  command:process.execPath,
  args:[fileURLToPath(new URL("./server.mjs",import.meta.url))],
}}},null,2));
