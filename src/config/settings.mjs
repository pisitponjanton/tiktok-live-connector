import path from "node:path";
import { fileURLToPath } from "node:url";
export const root = path.resolve(
  fileURLToPath(new URL("../../", import.meta.url)),
);
export const connectorConfig = {
  CONNECTOR_BIND_HOST: "127.0.0.1",
  CONNECTOR_PORT: 8766,
  CHROME_CDP_PORT: 9223,
  CHROME_STARTUP_TIMEOUT_MS: 30000,
  NAVIGATION_TIMEOUT_MS: 60000,
  CHROME_EXECUTABLE: null,
  CHROME_HEADLESS: true, // false
  MAX_CLIENTS: 25,
  MAX_MESSAGE_BYTES: 1048576,
  HISTORY_WINDOW_MS: 10000,
  DEDUP_LIMIT: 20000,
  BACKPRESSURE_BYTES: 1048576,
  LIVE_CHECK_INTERVAL_MS: 5000,
  WSS_WAIT_TIMEOUT_MS: 60000,
  CONSOLE_EVENTS: true,
  CONSOLE_STATS_INTERVAL_MS: 10000,
  EMIT_UNKNOWN: false,
  EMIT_RAW_FRAMES: false,
};
export function options(env = connectorConfig) {
  const num = (k, d, min, max) => {
    const n = Number(env[k] ?? d);
    if (!Number.isSafeInteger(n) || n < min || n > max)
      throw Error("Invalid " + k);
    return n;
  };
  const host = env.CONNECTOR_BIND_HOST ?? "127.0.0.1";
  if (!["127.0.0.1", "::1"].includes(host)) throw Error("Local loopback only");
  const chromeProfile = path.resolve(
    env.CONNECTOR_CHROME_PROFILE ||
      path.join(root, ".runtime", "chrome-profile"),
  );
  if (!chromeProfile.startsWith(root + path.sep))
    throw Error("Profile must be inside connector root");
  return {
    host,
    port: num("CONNECTOR_PORT", 8766, 1, 65535),
    navigationTimeoutMs: num("NAVIGATION_TIMEOUT_MS", 60000, 5000, 120000),
    chromeStartupTimeoutMs: num("CHROME_STARTUP_TIMEOUT_MS", 30000, 5000, 120000),
    cdpPort: num("CHROME_CDP_PORT", 9223, 1, 65535),
    maxClients: num("MAX_CLIENTS", 25, 1, 1000),
    maxMessageBytes: num("MAX_MESSAGE_BYTES", 1048576, 1024, 16777216),
    historyWindowMs: num("HISTORY_WINDOW_MS", 10000, 0, 30000),
    dedupLimit: num("DEDUP_LIMIT", 20000, 100, 100000),
    backpressureBytes: num("BACKPRESSURE_BYTES", 1048576, 4096, 16777216),
    liveCheckIntervalMs: num("LIVE_CHECK_INTERVAL_MS", 5000, 1000, 60000),
    wssWaitTimeoutMs: num("WSS_WAIT_TIMEOUT_MS", 60000, 10000, 300000),
    consoleEvents: env.CONSOLE_EVENTS !== false,
    consoleStatsIntervalMs: num("CONSOLE_STATS_INTERVAL_MS", 10000, 0, 3600000),
    emitUnknown: env.EMIT_UNKNOWN === true,
    emitRawFrames: env.EMIT_RAW_FRAMES === true,
    chromeProfile,
    chromeExecutable: env.CHROME_EXECUTABLE,
    chromeHeadless: env.CHROME_HEADLESS === true,
  };
}
export function validateLiveUrl(value) {
  if (typeof value !== "string") throw Error("Expected TikTok username or LIVE URL");
  const input = value.trim();
  if (input.startsWith("-")) throw Error("Expected TikTok username or LIVE URL");
  const username = /^@?([a-zA-Z0-9_.-]+)$/.exec(input);
  const url = new URL(username ? "https://www.tiktok.com/@" + username[1] + "/live" : input);
  if (
    !["https://www.tiktok.com", "https://tiktok.com"].includes(url.origin) ||
    !/^\/@[a-zA-Z0-9_.-]+\/live\/?$/.test(url.pathname) ||
    url.username ||
    url.password
  )
    throw Error("Expected TikTok username or LIVE URL");
  url.hostname = "www.tiktok.com";
  url.search = "";
  url.hash = "";
  return url;
}
