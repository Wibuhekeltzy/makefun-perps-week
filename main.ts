// Stillwater Perps sandbox entrypoint (Node 22, offline, no secrets).
// The grader runs this with no network; it only publishes the signed
// bind-by-receipt file that links the entry to its predicted.gg agent.
import { copyFileSync, mkdirSync } from "node:fs";

const receiptUrl = new URL("./PREDICTED.json", import.meta.url);
mkdirSync("/output", { recursive: true });
copyFileSync(receiptUrl, "/output/PREDICTED.json");
// Strategy summary for the sandbox log: 13% gross cap, cash ballast,
// $400 tranches, 3% per-name stop — tuned for MPPM(gamma=10).
console.log("stillwater-perps: PREDICTED.json copied to /output (gross cap 13%, tranche $400)");
