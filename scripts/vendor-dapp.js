// Copies ethers' browser build next to the dApp so it can be served with a strict CSP ('self' only, no CDN).
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const src = path.join(root, "node_modules", "ethers", "dist", "ethers.umd.min.js");
const dst = path.join(root, "dapp", "vendor", "ethers.umd.min.js");
fs.mkdirSync(path.dirname(dst), { recursive: true });
fs.copyFileSync(src, dst);
console.log(`copied ${path.relative(root, dst)}`);
