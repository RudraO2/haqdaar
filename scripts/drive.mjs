/**
 * Plays a sample case against a running server and prints what the agent does.
 * Run: node scripts/drive.mjs [case-id] [base-url]
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [wanted = "hit-and-run-death", base = "http://localhost:3100"] = process.argv.slice(2);
const samples = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public/samples");
const manifest = JSON.parse(await readFile(path.join(samples, "manifest.json"), "utf8"));
const sample = manifest.cases.find((c) => c.id === wanted);
if (!sample) throw new Error(`Unknown case. Try: ${manifest.cases.map((c) => c.id).join(", ")}`);

let file = {
  id: "drive", language: sample.language ?? "en-IN", route: "unknown", facts: {}, documents: [], issues: [], clocks: [], drafts: [], history: [],
  now: new Date().toISOString().slice(0, 10),
};

async function send(title, event) {
  const started = Date.now();
  const at = () => `${((Date.now() - started) / 1000).toFixed(1).padStart(5)}s`;
  console.log(`\n=== ${title}`);
  const res = await fetch(`${base}/api/agent`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ case: file, event }),
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  let rest = "";
  const events = [];
  const decoder = new TextDecoder();
  for await (const chunk of res.body) {
    rest += decoder.decode(chunk, { stream: true });
    const lines = rest.split("\n");
    rest = lines.pop();
    for (const line of lines.filter(Boolean)) {
      const e = JSON.parse(line);
      events.push(e);
      if (e.type === "case") file = e.case;
      if (e.type === "step" && e.status !== "running") console.log(`${at()}  ${e.status === "done" ? "ok  " : "FAIL"} ${e.tool.padEnd(24)} ${e.detail ?? ""}`);
      if (e.type === "say") console.log(`${at()}  SAY  ${e.text}`);
      if (e.type === "approval") console.log(`${at()}  ASK  ${e.title}: ${e.draftIds.join(", ")}`);
      if (e.type === "error") console.log(`${at()}  ERROR ${e.message}`);
    }
  }
  if (events.at(-1)?.type !== "done") throw new Error("The stream did not end with done");
  return events;
}

const upload = async (doc) => ({
  type: "document", fileName: doc.file, hint: doc.hint,
  dataUrl: `data:image/png;base64,${(await readFile(path.join(samples, doc.file))).toString("base64")}`,
});

await send("Opening message", { type: "message", text: sample.opening });
for (const doc of sample.documents) await send(`Photo: ${doc.title}`, await upload(doc));
for (const doc of sample.later ?? []) await send(`Photo: ${doc.title}`, await upload(doc));
const open = file.drafts.filter((d) => !d.approved).map((d) => d.id);
if (open.length) {
  await send("Family approves the drafts", { type: "approve", draftIds: open });
  await send("Family handed in the claim", { type: "mark_submitted", date: file.now });
  await send("40 days later", { type: "fast_forward", days: 40 });
}

console.log("\n=== Case file at the end");
console.log(JSON.stringify({
  route: file.route, facts: file.facts, money: file.money, issues: file.issues.map((i) => `${i.severity}: ${i.title}`),
  clocks: file.clocks.map((c) => `${c.title} | ${c.owner} | ${c.dueAt} | ${c.status}`), drafts: file.drafts.map((d) => `${d.approved ? "approved" : "open"}: ${d.title}`),
}, null, 2));
