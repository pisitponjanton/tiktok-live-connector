import { sanitize } from "./sanitizer.mjs";
const safe = value => String(value ?? "").replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, " ").slice(0, 500);
const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
const time = at => { const date = new Date(at); return Number.isFinite(date.getTime()) ? clock.format(date) : "--:--:--"; };
const kv = (key, value) => value == null ? "" : key + "=" + safe(value);
export function formatSystem(row) {
  const { at, level, message, sessionId, room, roomId, summary, ...data } = row;
  const details = Object.entries(data).filter(([,v]) => v != null).map(([k,v]) => kv(k, typeof v === "object" ? JSON.stringify(v) : v));
  if (summary) details.push(kv("frames", summary.frames), kv("reason", summary.stats?.shutdownReason));
  return [time(at), "[" + safe(level) + "]", safe(message), ...details].filter(Boolean).join(" ");
}
export function formatEvent(event) {
  const e = sanitize(event), p = e.payload || {};
  const user = safe(p.nickname || p.username || p.userId || "unknown");
  let detail;
  switch (e.type) {
    case "comment": detail = user + ": " + safe(p.comment); break;
    case "gift": detail = user + " | " + safe(p.giftName || p.giftId || "unknown gift") + " x" + safe(p.repeatCount ?? "?"); break;
    case "like": detail = user + " | +" + safe(p.likeCount ?? "?") + " likes"; break;
    case "member": detail = user + " joined"; break;
    case "viewerCount": detail = safe(p.viewerCount ?? "?") + " viewers"; break;
    case "social": detail = user + " | " + safe(p.socialType || "social"); break;
    case "subscribe": detail = user + " subscribed"; break;
    default: detail = safe(e.method); break;
  }
  return time(e.at) + " [EVENT] " + safe(e.type).toUpperCase() + " | " + detail + (e.initial ? " [initial]" : "");
}
