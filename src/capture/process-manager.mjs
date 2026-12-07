import { execFileSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

export function ownedChromePids(config) {
  if (process.platform === "win32") {
    const script = "Get-CimInstance Win32_Process | Where-Object {$_.Name -in @('chrome.exe','chromium.exe')} | Select-Object ProcessId,CommandLine | ConvertTo-Json -Compress";
    const raw = execFileSync("powershell.exe", ["-NoProfile","-NonInteractive","-Command",script], {encoding:"utf8",timeout:10000}).trim();
    if (!raw) return [];
    const rows = JSON.parse(raw);
    return (Array.isArray(rows)?rows:[rows]).filter(r => {
      const cmd = r.CommandLine || "";
      const profile = "--user-data-dir=" + config.chromeProfile;
      const port = "--remote-debugging-port=" + config.cdpPort;
      const tokens = cmd.match(/(?:[^\s"]+|"[^"]*")+/g) || [];
      const args = tokens.map(t=>t.replace(/"/g,""));
      return !args.some(t=>t.startsWith("--type=")) && args.includes(profile) && args.includes(port);
    }).map(r=>r.ProcessId);
  }
  if (!["darwin", "linux"].includes(process.platform)) return [];
  const rows = execFileSync("ps", ["-ax", "-o", "pid=,command="], { encoding: "utf8" });
  const profile = "--user-data-dir=" + config.chromeProfile;
  const port = "--remote-debugging-port=" + config.cdpPort;
  return rows.split("\n").flatMap(row => {
    const match = row.trim().match(/^(\d+)\s+(.+)$/);
    if (!match) return [];
    const [, pid, cmd] = match;
    if (!/^(?:.*?\/Google Chrome|.*?\/google-chrome(?:-stable)?|.*?\/chrome)\s+--/.test(cmd)) return [];
    if (cmd.includes("--type=") || !cmd.includes(profile + " ") && !cmd.endsWith(profile)) return [];
    if (!cmd.includes(port + " ") && !cmd.endsWith(port)) return [];
    return [Number(pid)];
  });
}
export async function cleanChrome(config, log = () => {}) {
  for (const pid of ownedChromePids(config)) {
    log("INFO", "CHROME_CLEANUP", { pid });
    try { if(process.platform==="win32") execFileSync("taskkill.exe",["/PID",String(pid),"/T","/F"],{stdio:"ignore",timeout:10000}); else process.kill(pid, "SIGTERM"); } catch (e) { if (e.code !== "ESRCH") throw e; }
  }
  for (let i = 0; i < 20 && ownedChromePids(config).length; i++) await sleep(100);
  for (const pid of ownedChromePids(config)) {
    log("WARN", "CHROME_FORCE_STOP", { pid });
    try { if(process.platform==="win32") execFileSync("taskkill.exe",["/PID",String(pid),"/T","/F"],{stdio:"ignore",timeout:10000}); else process.kill(pid, "SIGKILL"); } catch (e) { if (e.code !== "ESRCH") throw e; }
  }
  for (let i = 0; i < 20 && ownedChromePids(config).length; i++) await sleep(100);
  if (ownedChromePids(config).length) throw Error("Connector Chrome cleanup failed");
}
