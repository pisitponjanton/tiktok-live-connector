import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
export function session(base, room) {
  const startedAt = new Date().toISOString(),
    id = randomUUID(),
    dir = path.join(base, "sessions", startedAt.slice(0, 10), id);
  return { id, dir, room, startedAt };
}
export function metadata(s, name, data) {
  fs.mkdirSync(s.dir, { recursive: true });
  fs.writeFileSync(
    path.join(s.dir, name + ".json"),
    JSON.stringify(data, null, 2),
  );
}
