/**
 * Accept only TikTok Webcast WSS hosts. Excludes TikTok's unrelated IM sockets,
 * HTTP APIs, similarly named third-party hosts and insecure ws:// transports.
 */
export function parseWebcastSocket(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "wss:") return null;
    if (!/^webcast-ws(?:[-.][a-z0-9-]+)*\.tiktok\.com$/.test(url.hostname))
      return null;
    return {
      roomId: url.searchParams.get("room_id") || "unknown",
      path: url.pathname,
      host: url.hostname,
    };
  } catch {
    return null;
  }
}
