import { access, cp, lstat, mkdir, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const build = resolve(root, process.env.NEXT_DIST_DIR ?? ".next");
const output = join(root, "out");
const page = join(build, "server", "app", "demo.html");
const assets = join(build, "static");
const models = join(root, "public", "models");

try {
  await Promise.all([page, assets, models].map(path => access(path)));
} catch {
  throw new Error("Demo build files are missing. Run npm run build:demo to build and package the demo.");
}

await rm(output, { recursive: true, force: true });
await mkdir(join(output, "demo"), { recursive: true });
await Promise.all([
  cp(page, join(output, "index.html")),
  cp(page, join(output, "demo", "index.html")),
  cp(assets, join(output, "_next", "static"), {
    recursive: true,
    filter: async path => {
      const entry = await lstat(path);
      return entry.isDirectory() || (entry.isFile() && !path.endsWith(".map"));
    },
  }),
  cp(models, join(output, "models"), {
    recursive: true,
    filter: async path => {
      const entry = await lstat(path);
      return entry.isDirectory() || (entry.isFile() && path.endsWith(".glb"));
    },
  }),
  cp(join(root, "src", "app", "favicon.ico"), join(output, "favicon.ico")),
]);

console.log("Static demo ready in out/. No runner, API routes, or server files are included.");
