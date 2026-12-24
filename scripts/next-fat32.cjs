// Runs the Next.js CLI with scripts/fat32-readlink-fix.cjs preloaded into it and every worker it
// starts, so `next dev` / `next build` work when the project sits on a FAT32 drive.
// Usage: node scripts/next-fat32.cjs <next arguments>, e.g. `dev --webpack`.

const path = require("path");
const { spawn } = require("child_process");

// Forward slashes: NODE_OPTIONS treats backslashes inside quotes as escapes.
const fix = path.join(__dirname, "fat32-readlink-fix.cjs").replace(/\\/g, "/");
const nextBin = require.resolve("next/dist/bin/next");

const env = {
  ...process.env,
  NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require "${fix}"`.trim(),
};

const child = spawn(process.execPath, [nextBin, ...process.argv.slice(2)], {
  stdio: "inherit",
  env,
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 1);
});
