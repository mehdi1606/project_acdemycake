/*
 * Copies the LiveKit browser bundle (self-contained UMD, global `LivekitClient`) into
 * public/vendor so the live page loads it from our own domain, only when it is opened.
 * It is not imported through webpack on purpose: its TypeScript typings need TS 5,
 * which the project's TS 4.4 build cannot parse.
 */
const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, '..', 'node_modules', 'livekit-client', 'dist', 'livekit-client.umd.js');
const dir = path.join(__dirname, '..', 'public', 'vendor');
const dest = path.join(dir, 'livekit-client.umd.js');

if (!fs.existsSync(src)) {
  console.warn('[copy-livekit] livekit-client is not installed: run npm install. The live page will not load.');
  process.exit(0);
}
fs.mkdirSync(dir, { recursive: true });
fs.copyFileSync(src, dest);
const version = require(path.join(__dirname, '..', 'node_modules', 'livekit-client', 'package.json')).version;
fs.writeFileSync(path.join(dir, 'livekit-client.version.json'), JSON.stringify({ version }) + '\n');
console.log(`[copy-livekit] livekit-client ${version} -> public/vendor`);
