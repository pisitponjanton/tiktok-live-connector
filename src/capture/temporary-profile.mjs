import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

function browserUses(dir) {
  const flag = "--user-data-dir=" + dir;
  if (process.platform === "win32") {
    const raw = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", "Get-CimInstance Win32_Process | Where-Object {$_.Name -in @('chrome.exe','chromium.exe')} | Select-Object -ExpandProperty CommandLine"], {encoding:"utf8",timeout:10000});
    return raw.split(/\r?\n/).some(line => line.includes(flag));
  }
  if (!["linux","darwin"].includes(process.platform)) throw Error("Unsupported profile cleanup platform");
  const rows = execFileSync("ps", ["-axww", "-o", "pid=,command="], {encoding:"utf8",maxBuffer:16*1024*1024});
  return rows.split("\n").some(line => /^\s*\d+\s+.*?(?:\/Google Chrome|\/google-chrome(?:-stable)?|\/chrome|\/chromium|\/Google Chrome Helper[^ ]*)\s+--/.test(line) && line.includes(flag));
}
function alive(pid) {
  try { process.kill(pid, 0); return true; }
  catch (e) { if (e.code === "ESRCH") return false; throw e; }
}
export async function removeProfile(dir) {
  for (let i=0; i<30 && browserUses(dir); i++) await sleep(100);
  if (browserUses(dir)) throw Error("Chrome still uses profile; cleanup deferred");
  fs.rmSync(dir, {recursive:true,force:true,maxRetries:5,retryDelay:200});
}
export async function createProfile(base, log = () => {}) {
  fs.mkdirSync(base,{recursive:true,mode:0o700});
  for (const entry of fs.readdirSync(base,{withFileTypes:true})) {
    const match = /^chrome-temp-(\d+)-[a-zA-Z0-9]+$/.exec(entry.name);
    if (!entry.isDirectory() || (!match && entry.name !== "chrome-profile")) continue;
    if (match && alive(Number(match[1]))) continue;
    const dir = path.join(base,entry.name);
    if (browserUses(dir)) { log("WARN","PROFILE_CLEANUP_DEFERRED",{profile:entry.name}); continue; }
    await removeProfile(dir);
    log("INFO","PROFILE_REMOVED",{profile:entry.name});
  }
  return fs.mkdtempSync(path.join(base,"chrome-temp-"+process.pid+"-"));
}
