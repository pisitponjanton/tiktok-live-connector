import { fileURLToPath } from "node:url";
export const root = fileURLToPath(new URL("../../", import.meta.url));
export const config = {
  level: "INFO",
  console: true,
  consoleFormat: "pretty",
  file: true,
  maxBytes: 10485760,
  days: 7,
  budget: 524288000,
  unknown: false,
  types: [],
};
