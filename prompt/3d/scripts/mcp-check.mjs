// Health check for the Sculta MCP server: starts it over stdio exactly as
// Claude Code does (.mcp.json), lists its tools, and runs one eval.
//   npm run mcp:check
import { spawn } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const server = spawn(process.execPath, [join(root, "node_modules", "sculta-3d", "bin", "sculta-mcp.mjs")], { cwd: root });

const pending = new Map();
let buf = "";
server.stdout.on("data", (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (!line) continue;
    const msg = JSON.parse(line);
    pending.get(msg.id)?.(msg);
  }
});
let id = 0;
const send = (method, params, notify = false) => new Promise((resolve) => {
  const msg = { jsonrpc: "2.0", method, params };
  if (!notify) { msg.id = ++id; pending.set(msg.id, resolve); } else resolve();
  server.stdin.write(JSON.stringify(msg) + "\n");
});

const timer = setTimeout(() => { console.error("FAIL: timeout"); process.exit(1); }, 20000);
const init = await send("initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "mcp-check", version: "1" } });
await send("notifications/initialized", {}, true);
console.log("server:", init.result.serverInfo);
const tools = (await send("tools/list", {})).result.tools.map((t) => t.name);
console.log("tools:", tools.join(", "));
const ev = await send("tools/call", { name: "eval", arguments: { code: "cube = box(1, 1, 1) | bevel(vertical, 0.1, segs=2)" } });
const text = ev.result?.content?.find((c) => c.type === "text")?.text ?? JSON.stringify(ev);
console.log("eval:", text.split("\n").slice(0, 2).join(" | "));
clearTimeout(timer);
server.kill();
const ok = ["eval", "inspect", "tx", "export"].every((t) => tools.includes(t)) && /WT=ok/.test(text);
console.log(ok ? "PASS: Sculta MCP server is working" : "FAIL");
process.exit(ok ? 0 : 1);
