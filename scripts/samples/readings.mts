/**
 * Reads every sample paper once with the live vision model and saves the
 * result, so the samples still work when no model answers.
 * Run: node --import ./tests/register.mjs scripts/samples/readings.mts
 */
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { DocType } from "@/lib/types";
import { emptyCase } from "@/lib/types";
import { readUpload } from "@/lib/agent/read";
import { startSession, type Upload } from "@/lib/agent/session";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const samples = path.join(root, "public/samples");
type Entry = { file: string; hint: DocType };
const manifest = JSON.parse(await readFile(path.join(samples, "manifest.json"), "utf8")) as { cases: { documents: Entry[]; later: Entry[] }[] };

const saved: Record<string, { file: string; type: DocType; fields: Record<string, string> }> = {};
for (const { file, hint } of manifest.cases.flatMap((c) => [...c.documents, ...c.later])) {
  const bytes = await readFile(path.join(samples, file));
  const session = startSession({ case: emptyCase(), event: { type: "fast_forward", days: 1 } }, () => {}, new AbortController().signal);
  const upload: Upload = { id: "x", fileName: file, dataUrl: `data:image/png;base64,${bytes.toString("base64")}`, hint, state: "waiting" };
  const reading = await readUpload(session, upload);
  if (reading.source !== "vision" || reading.type !== hint || reading.doubts.length) {
    throw new Error(`${file}: read as ${reading.type} from ${reading.source}, unsure of ${reading.doubts.map((d) => d.key).join(", ") || "nothing"}`);
  }
  saved[createHash("sha256").update(bytes).digest("hex")] = { file, type: reading.type, fields: reading.fields };
  console.log(file, JSON.stringify(reading.fields));
}

await writeFile(
  path.join(root, "lib/agent/sample-readings.ts"),
  `import type { DocType } from "@/lib/types";

/**
 * What the vision model read from the bundled synthetic samples, by SHA-256 of
 * the image. Used only when no vision model answers, and the screen says so.
 * Written by scripts/samples/readings.mts. Do not edit by hand.
 */
export const SAMPLE_READINGS: Record<string, { file: string; type: DocType; fields: Record<string, string> }> = ${JSON.stringify(saved, null, 2)};
`,
  "utf8",
);
