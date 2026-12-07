import fs from "node:fs";
import path from "node:path";
export function append(dir, name, row, max) {
  fs.mkdirSync(dir, { recursive: true });
  const line = JSON.stringify(row) + "\n";
  let i = 0,
    p;
  do {
    p = path.join(dir, name + (i ? "." + i : "") + ".ndjson");
    i++;
  } while (
    fs.existsSync(p) &&
    fs.statSync(p).size + Buffer.byteLength(line) > max
  );
  fs.appendFileSync(p, line);
}
