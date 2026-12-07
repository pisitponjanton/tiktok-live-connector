import { WebSocket } from "ws";
import { options } from "../src/config/settings.mjs";

const { host, port } = options();
const endpoint = "ws://" + (host === "::1" ? "[::1]" : host) + ":" + port;
const json = process.argv.includes("--json");
const socket = new WebSocket(endpoint, { handshakeTimeout: 5000 });
let done = false;
const timer = setTimeout(() => finish(1, "UNAVAILABLE", { error: "Status response timeout" }), 5000);
function finish(code, status, data = {}) {
  if (done) return;
  done = true;
  clearTimeout(timer);
  socket.terminate();
  const result = { status, endpoint, ...data };
  if (json) console.log(JSON.stringify(result));
  else {
    console.log("Connector: " + status);
    for (const [key, value] of Object.entries(result)) {
      if (key !== "status") console.log(key + ": " + (value ?? "-"));
    }
  }
  process.exitCode = code;
}
socket.on("message", raw => {
  let event;
  try { event = JSON.parse(raw.toString()); } catch { return; }
  if (event?.type !== "connectorStatus" || typeof event.data?.webcastConnected !== "boolean") return;
  const d = event.data;
  finish(d.webcastConnected ? 0 : 2, d.webcastConnected ? "CONNECTED" : "DISCONNECTED", {
    roomId: event.roomId, webcastConnected: d.webcastConnected,
    frames: d.frames, events: d.events, dropped: d.dropped,
    uptimeSeconds: d.uptimeSeconds, clients: d.clients
  });
});
socket.on("error", error => finish(1, "UNAVAILABLE", { error: error.message }));
socket.on("close", () => finish(1, "UNAVAILABLE", { error: "Relay closed before status response" }));
