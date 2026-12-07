import { toV2 } from "../events/contract-v2.mjs";
import { WebSocketServer, WebSocket } from "ws";
export function emit(server, event, { backpressureBytes = 1048576 } = {}) {
  const encoded = JSON.stringify(toV2(event));
  const legacy = JSON.stringify(event);
  let delivered = 0,
    dropped = 0;
  for (const client of server.clients) {
    if (client.readyState !== WebSocket.OPEN) continue;
    if (client.bufferedAmount > backpressureBytes) {
      dropped++;
      continue;
    }
    try {
      client.send(client.contractVersion === 1 ? legacy : encoded);
      delivered++;
    } catch {
      dropped++;
    }
  }
  return { delivered, dropped };
}
export async function startEventServer({
  host = "127.0.0.1",
  port = 8766,
  maxClients = 25,
  backpressureBytes = 1048576,
  status = () => ({ webcastConnected: false }),
} = {}) {
  if (!["127.0.0.1", "::1"].includes(host)) throw Error("Local loopback only");
  const server = new WebSocketServer({
    host,
    port,
    maxPayload: 65536,
    clientTracking: true,
  });
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  server.on("error", error => console.error("Local relay error:", error.message));
  server.on("connection", (client, request) => {
    client.on("error", () => client.terminate());
    client.contractVersion = new URL(request.url, "http://localhost").searchParams.get("version") === "1" ? 1 : 2;
    if (server.clients.size > maxClients) {
      client.close(1013, "Too many clients");
      return;
    }
    const initial = {
        schemaVersion: 1,
        type: "connectorStatus",
        at: new Date().toISOString(),
        ...status(),
      };
    client.send(JSON.stringify(client.contractVersion === 1 ? initial : toV2(initial)));
  });
  const publish = (event) => emit(server, event, { backpressureBytes });
  const close = async () => {
    for (const client of server.clients) client.terminate();
    await new Promise((resolve) => server.close(resolve));
  };
  return { server, publish, close, address: server.address() };
}
