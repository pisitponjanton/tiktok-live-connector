import fs from "node:fs";
import path from "node:path";
import { root } from "../../src/config/logging.mjs";
const base = path.join(root, "logs"),
  cmd = process.argv[2];
if (cmd === "cleanup") {
  fs.rmSync(base, { recursive: true, force: true });
  fs.mkdirSync(path.join(base, "diagnostics"), { recursive: true });
  console.log("All logs removed");
  process.exit(0);
}
function walk(p) {
  if (!fs.existsSync(p)) return [];
  return fs
    .readdirSync(p, { withFileTypes: true })
    .flatMap((e) =>
      e.isDirectory()
        ? walk(path.join(p, e.name))
        : e.isFile()
          ? [path.join(p, e.name)]
          : [],
    );
}
const files = walk(base),
  sessions = files
    .filter((p) => path.basename(p) === "session.json")
    .map((p) => ({ ...JSON.parse(fs.readFileSync(p)), dir: path.dirname(p) }))
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
const latest = sessions[0];
const selected = process.argv[3]
  ? sessions.find((s) => s.id === process.argv[3])
  : latest;
if (cmd === "list") console.log(JSON.stringify(sessions, null, 2));
else if (cmd === "latest") console.log(JSON.stringify(latest ?? null, null, 2));
else if (!selected) console.log("No session logs");
else if (cmd === "summary") {
  const p = path.join(selected.dir, "summary.json");
  console.log(
    fs.existsSync(p)
      ? fs.readFileSync(p, "utf8")
      : "Session has no final summary yet",
  );
} else if (["errors", "inspect"].includes(cmd)) {
  for (const p of walk(selected.dir).filter((p) =>
    cmd === "errors"
      ? /^errors(?:\.\d+)?\.ndjson$/.test(path.basename(p))
      : p.endsWith(".ndjson"),
  ))
    process.stdout.write(fs.readFileSync(p, "utf8"));
} else throw Error("Unknown command");
