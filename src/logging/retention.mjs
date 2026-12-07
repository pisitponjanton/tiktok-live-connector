import fs from "node:fs";
import path from "node:path";
export function prune(base, { days, budget }, active) {
  const dir = path.join(base, "sessions");
  if (!fs.existsSync(dir)) return;
  const size = (p) =>
    fs
      .readdirSync(p, { withFileTypes: true })
      .reduce(
        (n, e) =>
          n +
          (e.isDirectory()
            ? size(path.join(p, e.name))
            : e.isFile()
              ? fs.statSync(path.join(p, e.name)).size
              : 0),
        0,
      );
  const rows = [];
  for (const day of fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory()))
    for (const e of fs
      .readdirSync(path.join(dir, day.name), { withFileTypes: true })
      .filter((e) => e.isDirectory())) {
      const p = path.join(dir, day.name, e.name);
      const m = fs.statSync(p).mtimeMs;
      rows.push({
        p,
        m,
        bytes: size(p),
        protected: p === active || !fs.existsSync(path.join(p, "summary.json")),
      });
    }
  let total = rows.reduce((n, r) => n + r.bytes, 0);
  for (const r of rows.sort((a, b) => a.m - b.m))
    if (
      !r.protected &&
      (Date.now() - r.m > days * 86400000 || total > budget)
    ) {
      fs.rmSync(r.p, { recursive: true, force: true });
      total -= r.bytes;
    }
}
