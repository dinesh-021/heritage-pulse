import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const root = process.cwd();
const distDir = path.join(root, "dist");
fs.mkdirSync(distDir, { recursive: true });

execSync(".\\node_modules\\.bin\\tsc.cmd -b", { stdio: "inherit" });
execSync(".\\node_modules\\.bin\\tailwindcss.cmd -i src/index.css -o dist/app.css --minify", { stdio: "inherit" });
execSync(".\\node_modules\\.bin\\esbuild.cmd src/main.tsx --bundle --format=esm --loader:.tsx=tsx --loader:.ts=ts --outfile=dist/app.js --minify", {
  stdio: "inherit",
});

const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>HeritagePulse Control Centre</title>
    <link rel="stylesheet" href="./app.css" />
  </head>
  <body class="bg-[#F4F6F5] text-[#202824] antialiased">
    <div id="root"></div>
    <script type="module" src="./app.js"></script>
  </body>
</html>
`;
fs.writeFileSync(path.join(distDir, "index.html"), html, "utf8");
console.log("Built HeritagePulse Control Centre into dist/: app.css, app.js, index.html");
