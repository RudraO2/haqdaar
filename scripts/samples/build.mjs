/**
 * Draws the synthetic sample papers as PNG and writes public/samples/manifest.json.
 * Run: node scripts/samples/build.mjs
 * Needs Chrome or Edge. Set BROWSER_PATH if it is not in the usual place.
 */
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { cases } from "./cases.mjs";

const run = promisify(execFile);
const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../public/samples");
const browser = [
  process.env.BROWSER_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((p) => p && existsSync(p));
if (!browser) throw new Error("Chrome or Edge was not found. Set BROWSER_PATH.");

const SIZE = { paper: [900, 1180], card: [1000, 660], passbook: [1000, 700] };

const css = `
*{box-sizing:border-box}html,body{margin:0}
body{font:20px/1.45 "Segoe UI","Nirmala UI","Noto Sans","Noto Sans Devanagari",sans-serif;color:#1d1d1b;background:#8b8378}
main{position:relative;overflow:hidden;margin:18px;padding:34px 44px 74px;height:calc(100vh - 36px);background:#fbf8ef;box-shadow:0 6px 18px #0006}
.card main{background:linear-gradient(135deg,#f3f7fb,#e6eef6)}.passbook main{background:#eef4ea}
header{text-align:center;border-bottom:2px solid #333;padding-bottom:12px}
.office{font-size:27px;font-weight:700;letter-spacing:.5px}.sub{font-size:18px;color:#444}
h1{font-size:25px;text-align:center;margin:18px 0 14px}h1 span{display:block;font-size:20px;font-weight:500}
table{width:100%;border-collapse:collapse}th,td{border:1px solid #9a9486;padding:9px 12px;text-align:left;vertical-align:top}
th{width:34%;font-weight:600;background:#0000000a}.card th,.card td,.passbook th,.passbook td{border-color:#b7c3cf;padding:7px 12px}
p{margin:18px 0 0}
.id{display:grid;grid-template-columns:170px 1fr;gap:24px;margin-top:18px}.photo{height:210px;border:1px solid #8a97a3;background:#dbe4ec;display:grid;place-items:end center}
.photo svg{width:140px;fill:#93a2b0}.number{margin-top:20px;text-align:center;font-size:36px;font-weight:700;letter-spacing:5px}
.stamp{position:absolute;right:56px;bottom:88px;padding:12px 20px;border:3px solid #2b4a8b;border-radius:10px;color:#2b4a8b;text-align:center;font-weight:600;font-size:17px;transform:rotate(-7deg);opacity:.85}
.label{position:absolute;left:0;right:0;bottom:0;padding:11px;text-align:center;background:#a3271f;color:#fff;font-weight:700;font-size:18px;letter-spacing:.6px}
.mark{position:absolute;inset:0;display:grid;place-items:center;font-size:120px;font-weight:800;letter-spacing:14px;color:#a3271f;opacity:.06;transform:rotate(-24deg);pointer-events:none}`;

const document = ({ tone, html }) => `<!doctype html><html lang="en"><meta charset="utf-8"><style>${css}</style>
<body class="${tone}"><main>${html}<div class="mark">SAMPLE</div><div class="label">SYNTHETIC SAMPLE. NOT A REAL DOCUMENT. ALL DETAILS ARE INVENTED.</div></main></body></html>`;

await mkdir(out, { recursive: true });
const work = await mkdtemp(path.join(tmpdir(), "haqdaar-samples-"));
try {
  for (const item of cases) {
    for (const doc of [...item.documents, ...item.later]) {
      const source = path.join(work, `${doc.file}.html`);
      await writeFile(source, document(doc), "utf8");
      const [width, height] = SIZE[doc.tone];
      await run(browser, [
        "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", `--user-data-dir=${path.join(work, "profile")}`,
        `--window-size=${width},${height}`, `--screenshot=${path.join(out, doc.file)}`, pathToFileURL(source).href,
      ]);
      console.log("drew", doc.file);
    }
  }
} finally {
  await rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
}

const entry = ({ file, hint, title }) => ({ file, hint, title });
const manifest = {
  notice: "Synthetic samples. Every person, number and document is invented.",
  cases: cases.map(({ id, title, language, opening, documents, later }) => ({
    id, title, language, opening, documents: documents.map(entry), later: later.map(entry),
  })),
};
await writeFile(path.join(out, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
console.log("wrote manifest.json");
