// Serve Northgate (127.0.0.1:8091) and Prairie Glass & Ceramic (127.0.0.1:8092) on two local origins.
import { spawn } from "node:child_process";

const procs = [
  spawn(process.execPath, ["tools/serve_site.mjs", "site", "--host", "127.0.0.1", "--port", "8091"], { stdio: "inherit" }),
  spawn(process.execPath, ["tools/serve_site.mjs", "partner/prairie-glass-ceramic", "--host", "127.0.0.1", "--port", "8092"], { stdio: "inherit" }),
];

const stop = () => { for (const p of procs) p.kill(); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
