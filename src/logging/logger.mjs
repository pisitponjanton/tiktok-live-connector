import path from "node:path";
import { formatSystem, formatEvent } from "./console-format.mjs";
import { config, root } from "../config/logging.mjs";
import { sanitize } from "./sanitizer.mjs";
import { append } from "./rotation.mjs";
import { prune } from "./retention.mjs";
import { session, metadata } from "./session.mjs";
export function createLogger(
  room,
  { base = path.join(root, "logs"), settings = config } = {},
) {
  const s = session(base, room),
    levels = ["DEBUG", "INFO", "WARN", "ERROR"];
  let display;
  let count = 0,
    roomId;
  const counts = {};
  if (settings.file) {
    metadata(s, "session", s);
    prune(base, settings, s.dir);
  }
  function write(level, channel, message, data = {}) {
    if (levels.indexOf(level) < levels.indexOf(settings.level)) return;
    const row = sanitize({
      at: new Date().toISOString(),
      sessionId: s.id,
      room: s.room,
      roomId,
      level,
      message,
      ...data,
    });
    if (settings.console) { if (display) display.system(row); else console.log(settings.consoleFormat === "json" ? JSON.stringify(row) : formatSystem(row)); }
    if (settings.file) {
      append(s.dir, channel, row, settings.maxBytes);
      if (level === "ERROR") append(s.dir, "errors", row, settings.maxBytes);
    }
  }
  return {
    setRoomId(id) {
      if (/^\d+$/.test(id || "")) roomId = id;
    },
    write,
    setDisplay(value) { display = value; },
    printEvent(event) {
      if (settings.console) { if (display) display.event(event); else console.log(settings.consoleFormat === "json" ? JSON.stringify(sanitize(event)) : formatEvent(event)); }
    },
    event(x) {
      const events = (x.events || []).filter(
        (e) =>
          (settings.unknown || e.type !== "unknown") &&
          (!settings.types.length || settings.types.includes(e.type)),
      );
      count++;
      for (const e of events) counts[e.type] = (counts[e.type] || 0) + 1;
      write("DEBUG", "events", "FRAME", { ...x, events });
      if (x.decodeFailure)
        write("ERROR", "system", "DECODE_FAILURE", { error: x.decodeFailure });
    },
    finish(stats) {
      const summary = sanitize({
        ...s,
        roomId,
        endedAt: new Date().toISOString(),
        frames: stats?.framesReceived ?? count,
        eventCounts: stats?.eventCounts ?? counts,
        stats,
      });
      write("INFO", "system", "SUMMARY", { summary });
      if (settings.file) {
        metadata(s, "summary", summary);
        prune(base, settings, s.dir);
      }
      return summary;
    },
  };
}
