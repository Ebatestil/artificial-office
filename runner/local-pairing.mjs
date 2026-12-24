import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";

export function localPairingPath(projectRoot) {
  const id = createHash("sha256").update(path.resolve(projectRoot)).digest("hex").slice(0, 16);
  return path.join(os.tmpdir(), `artificial-office-runner-${id}.json`);
}
