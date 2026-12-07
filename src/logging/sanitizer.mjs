export function sanitize(v) {
  if (Array.isArray(v)) return v.map(sanitize);
  if (v && typeof v === "object")
    return Object.fromEntries(
      Object.entries(v).map(([k, x]) => [
        k,
        /cookie|authorization|token|secret|password|signature|payloadData|rawFrame/i.test(
          k,
        )
          ? "[redacted]"
          : sanitize(x),
      ]),
    );
  if (typeof v === "string")
    return v
      .replace(/https?:\/\/[^\s"']+|wss?:\/\/[^\s"']+/g, (s) => {
        try {
          const u = new URL(s);
          return u.origin + u.pathname;
        } catch {
          return "[redacted-url]";
        }
      })
      .replace(
        /(?:Bearer\s+|(?:cookie|token|password|authorization|signature)\s*[:=]\s*)[^\s,;]+/gi,
        "[redacted]",
      );
  return v;
}
