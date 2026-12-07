import { initCatalog, saveCatalog, enrichGift } from "../gifts/catalog.mjs";
import {findBrowser} from "../platform/browser.mjs";
import { startEventServer } from "../transport/event-server.mjs";
import { EventNormalizer } from "../events/normalize.mjs";
import { decodeFrame, stats } from "../events/decoder.mjs";
import { config as loggingConfig } from "../config/logging.mjs";
import { options, validateLiveUrl } from "../config/settings.mjs";
import { createLogger } from "../logging/logger.mjs";
import { chromium } from "playwright";
import { parseWebcastSocket } from "./socket-filter.mjs";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import fs from "node:fs";
import { createProfile, removeProfile } from "./temporary-profile.mjs";
import { cleanChrome } from "./process-manager.mjs";

const input = process.argv[2];
if (!input) {
  console.error("Usage: npm run start -- USERNAME | @USERNAME | https://www.tiktok.com/@USERNAME/live");
  process.exit(2);
}
let url;
try { url = validateLiveUrl(input); }
catch { console.error("Invalid TikTok username or LIVE URL"); process.exit(2); }
const config = options();
const silent = process.argv.includes("--silent");
const logger = createLogger(url.pathname, { settings: {...loggingConfig, console: loggingConfig.console && !silent} });
let dashboard;
let navigationStatus;
let navigating = false;
const diagnostics = { detected: 0, ignored: 0, frameErrors: 0, scriptErrors: 0, networkFailures: 0, abortedRequests: 0, httpFailures: 0, navigationRetries: 0 };
const diagnosticHosts = new Set();
async function pageDiagnostics() {
  if (!page || page.isClosed()) return;
  try {
    const info = await page.evaluate(() => ({readyState: document.readyState, videoCount: document.querySelectorAll('video').length, videos: Array.from(document.querySelectorAll('video')).slice(0,3).map(v=>({readyState:v.readyState,networkState:v.networkState,paused:v.paused,ended:v.ended,errorCode:v.error?.code ?? null})), visibility: document.visibilityState, hasLoginForm: !!document.querySelector('input[type=password]'), hasChallengeText: /verify you are human|captcha|security verification|access denied|ยืนยันว่าคุณเป็นมนุษย์/i.test(document.body?.innerText || '')}));
    log('INFO', 'PAGE_DIAGNOSTICS', {headless:config.chromeHeadless, ...info, ...diagnostics});
  } catch { log('WARN', 'PAGE_DIAGNOSTICS_UNAVAILABLE'); }
}
let finalNotice;
const normalizer = new EventNormalizer({
  limit: config.dedupLimit,
  historyWindowMs: config.historyWindowMs,
});
const state = {
  webcastConnected: false,
  roomId: null,
  frames: 0,
  events: 0,
  dropped: 0,
};
const host = "127.0.0.1",
  endpoint = "http://" + host + ":" + config.cdpPort;
let stopRequested = false;
let statsTimer, roomTimer,
  reconnectTimer,
  lastReloadAt = 0;
let relay, browser, page, cdp, ownedChrome;
const sockets = new Map(),
  readySockets = new Set();
const log = (level, message, data = {}) => {
  if (["NAVIGATION_FAILED","ACCESS_DENIED","RATE_LIMITED","LIVE_OFFLINE","LIVE_ENDED","LIVE_STATUS_UNKNOWN","WSS_TIMEOUT","FATAL"].includes(message)) finalNotice = {level,message,data};
  logger.write(level, "system", message, data);
};
function failNavigation(status, error) {
  if (stopRequested) return;
  const message = status === 401 || status === 403 ? "ACCESS_DENIED" : status === 429 ? "RATE_LIMITED" : "NAVIGATION_FAILED";
  log("WARN", message, {status, error: error?.split("\n")[0]});
  process.exitCode = 1;
  requestStop(message.toLowerCase());
}
function status() {
  return {
    ...state,
    uptimeSeconds: Math.round(process.uptime()),
    clients: relay?.server.clients.size ?? 0,
  };
}
function broadcastStatus() {
  relay?.publish({
    schemaVersion: 1,
    type: "connectorStatus",
    at: new Date().toISOString(),
    ...status(),
  });
}
async function cdpReady() {
  try {
    return (
      await fetch(endpoint + "/json/version", {
        signal: AbortSignal.timeout(1500),
      })
    ).ok;
  } catch {
    return false;
  }
}
async function startChrome() {
  if (await cdpReady()) throw Error("CDP port occupied by another browser; refusing to attach");
  if (stopRequested) return;
  config.chromeProfile = await createProfile(config.chromeProfileRoot, log);
  log("INFO", "PROFILE_CREATED");
  if (stopRequested) return;
  const executable = findBrowser(config);
  if (!executable || !fs.existsSync(executable))
    throw Error(
      "Chrome executable unavailable; set CHROME_EXECUTABLE to an installed Chrome",
    );
  ownedChrome = spawn(
    executable,
    [
      ...(config.chromeHeadless ? ["--headless=new"] : []),
      "--remote-debugging-port=" + config.cdpPort,
      "--remote-debugging-address=127.0.0.1",
      "--user-data-dir=" + config.chromeProfile,
      "--no-first-run",
      "--mute-audio",
    ],
    { stdio: ["ignore", "ignore", "pipe"], detached: true },
  );
  let launchError, exited, stderr = "", stderrHead = "";
  ownedChrome.stderr.on("data", chunk => { const text = chunk.toString(); stderrHead = (stderrHead + text).slice(0,4096); stderr = (stderr + text).slice(-4096); });
  ownedChrome.once("error", e => { launchError = e; });
  ownedChrome.once("exit", (code, signal) => { exited = {code, signal}; });
  log("INFO", "CHROME_STARTED", { pid: ownedChrome.pid, headless: config.chromeHeadless });
  const deadline = Date.now() + config.chromeStartupTimeoutMs;
  while (!stopRequested && Date.now() < deadline) {
    if (launchError || exited) break;
    if (await cdpReady()) return;
    await sleep(250);
  }
  if (stopRequested) return;
  shutdownReason = "startup_failed";
  const combined = stderrHead + "\n" + stderr;
  const important = combined.split(/\r?\n/).find(line => /FATAL|No usable sandbox|Failed to move to new namespace/i.test(line));
  const detail = (important || stderrHead || stderr).trim().replace(/\s+/g, " ").slice(0,2000);
  if (detail) log("ERROR", "CHROME_STDERR", {error:detail});
  const hint = /sandbox|namespace|apparmor/i.test(combined) ? " Check Linux sandbox/AppArmor policy or use supported system Chrome; do not disable sandbox." : "";
  throw Error((launchError?.message || (exited ? "Chrome exited: " + JSON.stringify(exited) : "Chrome CDP not reachable on loopback")) + hint + (detail ? " | " + detail : ""));
}
function onFrame(e) {
  const socket = sockets.get(e.requestId);
  if (!socket || !readySockets.has(e.requestId) || e.response.opcode !== 2)
    return;
  state.frames++;
  stats.framesReceived++;
  try {
    const frame = Buffer.from(e.response.payloadData, "base64");
    if (frame.length > config.maxMessageBytes) {
      state.dropped++;
      return;
    }
    if (config.emitRawFrames) {
      const raw = {
        schemaVersion: 1,
        type: "rawFrame",
        source: "tiktok-webcast-cdp",
        roomId: socket.roomId,
        at: new Date().toISOString(),
        encoding: "base64",
        payload: frame.toString("base64"),
        verified: false,
        actionable: false,
        experimental: true,
      };
      state.dropped += relay.publish(raw).dropped;
    }
    const decoded = decodeFrame(frame, { maxBytes: config.maxMessageBytes });
    if (decoded.decodeFailure)
      log("WARN", "DECODE_FAILURE", { error: decoded.decodeFailure });
    for (const item of decoded.events || []) {
      if (!item.method?.startsWith("Webcast")) continue;
      if (item.type === "unknown" && !config.emitUnknown) continue;
      const output = normalizer.process(enrichGift(item), {
        roomId: socket.roomId,
        at: Date.now(),
      });
      if (!output) continue;
      const result = relay.publish(output);
      state.events++;
      if (config.consoleEvents) logger.printEvent(output);
      state.dropped += result.dropped;
    }
  } catch (error) {
    stats.decodeErrors++;
    log("ERROR", "FRAME_DECODE_ERROR", { error: error.message });
  }
}
let finishRun;
let disconnectedAt = Date.now();
let everConnected = false;
let shutdownReason = "completed";
function requestStop(reason) {
  if (stopRequested) return;
  shutdownReason = reason;
  stopRequested = true;
  finishRun?.();
}
function networkCategory(error) {
  const message = String(error?.message || error || "");
  if (/ERR_HTTP2_PROTOCOL_ERROR/.test(message)) return "http2";
  if (/ERR_NAME_NOT_RESOLVED|ERR_DNS/.test(message)) return "dns";
  if (/ERR_CERT|ERR_SSL|ERR_TLS/.test(message)) return "tls";
  if (/Timeout|ERR_TIMED_OUT/i.test(message)) return "timeout";
  if (/ERR_CONNECTION_RESET|ERR_CONNECTION_CLOSED|ERR_NETWORK_CHANGED/.test(message)) return "connection";
  return "other";
}
async function navigateRoom() {
  navigating = true;
  try {
    for (let attempt = 0; attempt <= 2 && !stopRequested; attempt++) {
      navigationStatus = undefined;
      try {
        const response = await page.goto(url.href, {waitUntil:"domcontentloaded",timeout:config.navigationTimeoutMs});
        if (stopRequested) return;
        if (response && response.status() >= 400) { failNavigation(response.status()); return; }
        if (!readySockets.size) disconnectedAt = Date.now();
        log("INFO","PAGE_LOADED",{status:response?.status()});
        return;
      } catch (e) {
        if (stopRequested) return;
        const category = networkCategory(e);
        if (navigationStatus >= 400 || attempt === 2 || !["http2","timeout","connection"].includes(category)) {
          failNavigation(navigationStatus >= 400 ? navigationStatus : undefined, e.message);
          return;
        }
        diagnostics.navigationRetries++;
        const delay = (attempt + 1) * 5000;
        log("WARN","NAVIGATION_RETRY",{category,attempt:attempt+1,delayMs:delay});
        for (let elapsed=0; elapsed<delay && !stopRequested; elapsed+=250) await sleep(250);
      }
    }
  } finally { navigating = false; }
}
async function refreshRoom({ force = false } = {}) {
  if (stopRequested || navigating || !page || page.isClosed()) return;
  if (!readySockets.size && Date.now() - disconnectedAt >= config.wssWaitTimeoutMs) {
    await pageDiagnostics();
    if (stopRequested || readySockets.size) return;
    log("WARN", "WSS_TIMEOUT", { notice: "No WSS connection; LIVE status unconfirmed", headless:config.chromeHeadless, classification:diagnostics.detected===0?"webcast_socket_not_observed":"webcast_handshake_not_ready", ...diagnostics });
    process.exitCode = 1;
    requestStop("wss_timeout");
    return;
  }
  try {
    const offline = await page.evaluate(() => {
      const pattern = /^(?:LIVE has ended|This LIVE has ended|This live stream has ended|This host is not LIVE|The host is not LIVE|LIVE ended|ไม่ได้ไลฟ์อยู่|ไลฟ์สิ้นสุดแล้ว|LIVE สิ้นสุดแล้ว|การถ่ายทอดสดสิ้นสุดแล้ว)[.!]?$/i;
      return (document.body?.innerText || "").split("\n").some(line => pattern.test(line.trim()));
    });
    if (offline) {
      log("INFO", everConnected ? "LIVE_ENDED" : "LIVE_OFFLINE", { notice: "TikTok LIVE is not active; stopping connector" });
      requestStop(everConnected ? "live_ended" : "live_offline");
      return;
    }
    if (stopRequested || readySockets.size || !force || Date.now() - lastReloadAt < 20000) return;
    lastReloadAt = Date.now();
    log("INFO", "WSS_RECONNECTING");
    navigationStatus = undefined;
    const response = await page.reload({ waitUntil: "domcontentloaded", timeout: config.navigationTimeoutMs });
    if (response && response.status() >= 400) {
      failNavigation(response.status());
    }
  } catch (e) {
    if (!stopRequested && navigationStatus >= 400) failNavigation(navigationStatus, e.message);
    else if (!stopRequested) log("WARN", "LIVE_RECHECK_FAILED", { error: e.message });
  }
}

async function main() {
  try { log("INFO","GIFT_CATALOG",initCatalog()); } catch(e) { log("WARN","GIFT_CATALOG_ERROR",{error:e.message}); }
  relay = await startEventServer({ ...config, status });
  log("INFO", "RELAY_LISTENING", {
    host: config.host,
    port: relay.address.port,
  });
  await startChrome();
  if (stopRequested) return;
  browser = await chromium.connectOverCDP(endpoint);
  log("INFO", "BROWSER_DIAGNOSTICS", {version:browser.version(),headless:config.chromeHeadless,platform:process.platform,arch:process.arch});
  const ctx = browser.contexts()[0];
  if (!ctx) throw Error("Chrome context unavailable");
  page = await ctx.newPage();
  page.on("response", async response => {
    try {
      const u = new URL(response.url());
      if (stopRequested || !response.ok() || !/(^|\.)tiktok\.com$/.test(u.hostname) || !u.pathname.includes("gift")) return;
      if (!/json/i.test(response.headers()["content-type"] || "")) return;
      const size = Number(response.headers()["content-length"] || 0);
      if (size > 16000000) return;
      const body = await response.body();
      if (stopRequested || body.length > 16000000) return;
      const j = JSON.parse(body.toString("utf8"));
      if (j.data?.is_full_gift_data === true && Array.isArray(j.data.gifts) && j.data.gifts.length)
        log("INFO","GIFT_CATALOG_UPDATED",saveCatalog(j.data.gifts));
    } catch(e) { if (!stopRequested) log("WARN","GIFT_CATALOG_ERROR",{error:e.message}); }
  });
  page.on("response", response => {
    const req = response.request();
    if (req.isNavigationRequest() && req.frame() === page.mainFrame()) navigationStatus = response.status();
  });
  page.on("requestfailed", request => {
    const error = request.failure()?.errorText;
    if (error === "net::ERR_ABORTED" && request.resourceType() !== "document") {
      diagnostics.abortedRequests++;
      return;
    }
    diagnostics.networkFailures++;
    if (diagnostics.networkFailures <= 10 || request.resourceType() === "document") {
      let host; try { host = new URL(request.url()).hostname; } catch { host = "unknown"; }
      log("WARN", "NETWORK_REQUEST_FAILED", {host,resourceType:request.resourceType(),error});
    }
  });
  page.on("response", response => {
    if (response.status() < 400) return;
    diagnostics.httpFailures++;
    if (diagnostics.httpFailures <= 10) {
      let host; try { host = new URL(response.url()).hostname; } catch { host = "unknown"; }
      log("WARN", "NETWORK_HTTP_ERROR", {host,status:response.status(),resourceType:response.request().resourceType()});
    }
  });
  page.on("pageerror", error => {
    diagnostics.scriptErrors++;
    if (diagnostics.scriptErrors <= 5) log("WARN", "PAGE_SCRIPT_ERROR", { name: error.name, source: "page", webcastConnected: state.webcastConnected });
  });
  cdp = await ctx.newCDPSession(page);
  cdp.on("Network.webSocketCreated", (e) => {
    const u = parseWebcastSocket(e.url);
    if (!u) {
      diagnostics.ignored++;
      let host; try { host = new URL(e.url).hostname; } catch { host = "invalid"; }
      if (!diagnosticHosts.has(host) && diagnosticHosts.size < 20) {
        diagnosticHosts.add(host);
        log("INFO", "WSS_IGNORED", { host });
      }
      return;
    }
    diagnostics.detected++;
    if (diagnostics.detected <= 20) log("INFO", "WSS_DETECTED", { host: u.host });
    const roomId = u.roomId;
    sockets.set(e.requestId, { roomId, path: u.pathname });
    state.roomId = roomId;
    logger.setRoomId(roomId);
  });
  cdp.on("Network.webSocketHandshakeResponseReceived", (e) => {
    if (!sockets.has(e.requestId)) return;
    if (e.response.status !== 101) {
      log("WARN", "WSS_HANDSHAKE_FAILED", { status: e.response.status });
      return;
    }
    readySockets.add(e.requestId);
    const socket = sockets.get(e.requestId);
    normalizer.connect(socket.roomId);
    state.webcastConnected = true;
    everConnected = true;
    log("INFO", "WSS_CONNECTED", { roomId: socket.roomId });
    broadcastStatus();
  });
  cdp.on("Network.webSocketFrameError", e => {
    if (!sockets.has(e.requestId)) return;
    diagnostics.frameErrors++;
    if (diagnostics.frameErrors <= 10) log("WARN", "WSS_FRAME_ERROR", { count: diagnostics.frameErrors });
  });
  cdp.on("Network.webSocketFrameReceived", onFrame);
  cdp.on("Network.webSocketClosed", (e) => {
    if (!sockets.delete(e.requestId)) return;
    readySockets.delete(e.requestId);
    const wasConnected = state.webcastConnected;
    state.webcastConnected = readySockets.size > 0;
    if (wasConnected && !state.webcastConnected) disconnectedAt = Date.now();
    log("WARN", "WSS_DISCONNECTED", { ...status() });
    broadcastStatus();
    if (stopRequested || navigating || readySockets.size) return;
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(() => refreshRoom({ force: true }), 5000);
  });
  const finished = new Promise(resolve => { finishRun = resolve; });

  browser.once("disconnected", () => requestStop("browser_disconnected"));
  page.once("close", () => requestStop("page_closed"));
  await cdp.send("Network.enable");
  disconnectedAt = Date.now();
  log("INFO", "CAPTURE_READY", { room: url.pathname });
  await navigateRoom();
  if (!stopRequested) await pageDiagnostics();
  if (!stopRequested) await refreshRoom();
  if (stopRequested) return;
  if (config.consoleStatsIntervalMs > 0) statsTimer = setInterval(() => {
    log("INFO", "WSS_STATS", { ...status(), ...diagnostics });
  }, config.consoleStatsIntervalMs);
  let checking = false;
  roomTimer = setInterval(async () => {
    if (checking) return;
    checking = true;
    try {
      await refreshRoom();
    } finally {
      checking = false;
    }
  }, config.liveCheckIntervalMs);
  await finished;
}
process.once("SIGINT", () => requestStop("SIGINT"));
process.once("SIGTERM", () => requestStop("SIGTERM"));
process.once("SIGHUP", () => requestStop("SIGHUP"));
try {
  if (!silent && !process.argv.includes("--plain") && loggingConfig.console && loggingConfig.consoleFormat !== "json" && process.stdin.isTTY && process.stdout.isTTY) {
    const {createDashboard} = await import("../tui/app.mjs");
    dashboard = createDashboard({room:url.pathname,status,quit:()=>requestStop("keyboard_quit")});
    logger.setDisplay(dashboard);
  }
  if (!stopRequested) await main();
} catch (e) {
  log("ERROR", "FATAL", { error: e.message });
  process.exitCode = 1;
} finally {
  stopRequested = true;
  clearTimeout(reconnectTimer);
  clearInterval(roomTimer);
  clearInterval(statsTimer);
  log("INFO", "CONNECTOR_SHUTDOWN", { ...status(), reason: shutdownReason });
  async function boundedCleanup(label, action) {
    let timer;
    try {
      await Promise.race([Promise.resolve().then(action), new Promise((_, reject) => {timer=setTimeout(()=>reject(Error("Cleanup timeout")),3000);})]);
    } catch (e) { log("WARN","CLEANUP_FAILED",{step:label,error:e.message}); }
    finally { clearTimeout(timer); }
  }
  if (cdp) await boundedCleanup("cdp",()=>cdp.detach());
  if (page && !page.isClosed()) await boundedCleanup("page",()=>page.close());
  if (ownedChrome?.pid) {
    try {
      process.kill(-ownedChrome.pid, "SIGTERM");
    } catch {
      try {
        ownedChrome.kill("SIGTERM");
      } catch {}
    }
  }
  if (ownedChrome?.pid) {
    try { await cleanChrome(config, log); } catch (e) { log("ERROR", "CHROME_CLEANUP_FAILED", { error: e.message }); process.exitCode = 1; }
  }
  if (config.chromeProfile) {
    try { await removeProfile(config.chromeProfile); log("INFO", "PROFILE_REMOVED"); } catch (e) { log("ERROR", "PROFILE_CLEANUP_FAILED", {error:e.message}); process.exitCode = 1; }
  }
  if (relay) await boundedCleanup("relay",()=>relay.close());
  dashboard?.close();
  logger.setDisplay(undefined);
  if (dashboard && finalNotice && !silent) {
    const {formatSystem} = await import("../logging/console-format.mjs");
    const {sanitize} = await import("../logging/sanitizer.mjs");
    console.log(formatSystem(sanitize({at:new Date().toISOString(),level:finalNotice.level,message:finalNotice.message,...finalNotice.data})));
  }
  logger.finish({ ...stats, ...state, diagnostics: {...diagnostics}, shutdownReason });
  process.exit(process.exitCode || 0);
}
