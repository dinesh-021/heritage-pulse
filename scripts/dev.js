import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function startNodeService(name, cwd, args) {
  const child = spawn(process.execPath, args, {
    cwd,
    stdio: "inherit",
    shell: false,
  });
  child.on("exit", (code) => {
    if (code !== null && code !== 0) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });
  return child;
}

const backend = startNodeService("backend", path.join(rootDir, "backend"), ["--watch", "src/server.js"]);
const frontend = startNodeService("frontend", path.join(rootDir, "frontend"), [
  path.join(rootDir, "frontend/node_modules/webpack/bin/webpack.js"),
  "serve",
  "--mode",
  "development",
]);

function shutdown() {
  backend.kill("SIGINT");
  frontend.kill("SIGINT");
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
