import { randomUUID } from "node:crypto";
export class EventNormalizer {
  constructor({ limit = 20000, historyWindowMs = 10000 } = {}) {
    this.limit = limit;
    this.historyWindowMs = historyWindowMs;
    this.seen = new Set();
    this.connectedAt = new Map();
    this.sessionId = randomUUID();
  }
  connect(roomId = "", at = Date.now()) {
    this.connectedAt.set(String(roomId || "default"), at);
  }
  process(event, { roomId = "", at = Date.now() } = {}) {
    if (
      !event ||
      typeof event !== "object" ||
      !event.method ||
      !event.messageId
    )
      return null;
    const room = String(roomId || "default"),
      method = String(event.method),
      id = String(event.messageId);
    const key = room + "|" + method + "|" + id;
    if (id === "0" || this.seen.has(key)) return null;
    this.seen.add(key);
    if (this.seen.size > this.limit)
      this.seen.delete(this.seen.values().next().value);
    const initial =
      at - (this.connectedAt.get(room) ?? at) < this.historyWindowMs;
    return {
      schemaVersion: 1,
      source: "tiktok-webcast-cdp",
      sessionId: this.sessionId,
      roomId: room,
      at: new Date(at).toISOString(),
      type: String(event.type || "unknown"),
      method,
      messageId: id,
      initial,
      experimental: true,
      verified: false,
      actionable: false,
      payload: { ...event },
    };
  }
}
