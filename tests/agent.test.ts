import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import type { AgentEvent, CaseFile, ClientEvent, DocType } from "@/lib/types";
import { emptyCase } from "@/lib/types";
import { limited } from "@/lib/agent/limits";
import { runAgent } from "@/lib/agent/run";
import { parseRequest } from "@/lib/agent/validate";

const samples = path.resolve(import.meta.dirname, "../public/samples");
type Entry = { file: string; hint: DocType };
type Sample = { id: string; language: CaseFile["language"]; opening: string; documents: Entry[]; later: Entry[] };
const manifest = JSON.parse(await readFile(path.join(samples, "manifest.json"), "utf8")) as { cases: Sample[] };

const realFetch = globalThis.fetch;
const realKey = process.env.SARVAM_API_KEY;

const newCase = (over: Partial<CaseFile> = {}): CaseFile => ({ ...emptyCase("en-IN"), now: "2026-12-27", ...over });

async function send(file: CaseFile, event: ClientEvent) {
  const events: AgentEvent[] = [];
  await runAgent(parseRequest(JSON.parse(JSON.stringify({ case: file, event }))), (e) => events.push(structuredClone(e)), new AbortController().signal);
  const last = events.findLast((e) => e.type === "case");
  const say = events.findLast((e) => e.type === "say");
  assert.ok(last && say, "every run ends with a case file and a reply");
  return {
    events,
    file: last.case,
    say: say.text,
    tools: events.flatMap((e) => (e.type === "step" && e.status === "done" ? [e.tool] : [])),
    approval: events.find((e) => e.type === "approval"),
  };
}

const photo = async ({ file, hint }: Entry): Promise<ClientEvent> => ({
  type: "document", fileName: file, hint, dataUrl: `data:image/png;base64,${(await readFile(path.join(samples, file))).toString("base64")}`,
});

/** Scripted model: each entry is one planner turn. A photo reading always fails. */
type Turn = string | { name: string; args?: unknown; raw?: string }[];
function fakeModel(turns: Turn[]) {
  const seen: string[] = [];
  process.env.SARVAM_API_KEY = "test";
  globalThis.fetch = (async (_url: unknown, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as { tools?: unknown; messages: { content: unknown }[] };
    if (!body.tools) return new Response("{}", { status: 503 });
    seen.push(String(body.messages.at(-1)?.content));
    const turn = turns[Math.min(seen.length - 1, turns.length - 1)];
    const message =
      typeof turn === "string"
        ? { content: turn }
        : { content: null, tool_calls: turn.map((c, i) => ({ id: `c${seen.length}_${i}`, type: "function", function: { name: c.name, arguments: c.raw ?? JSON.stringify(c.args ?? {}) } })) };
    return Response.json({ choices: [{ message }] });
  }) as typeof fetch;
  return seen;
}

beforeEach(() => {
  delete process.env.SARVAM_API_KEY;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  if (realKey) process.env.SARVAM_API_KEY = realKey;
});

describe("without any model", () => {
  test("the hit-and-run sample still goes from the opening to the second letter", async () => {
    const sample = manifest.cases.find((c) => c.id === "hit-and-run-death")!;
    let step = await send(newCase(), { type: "message", text: sample.opening });
    assert.equal(step.file.route, "hit_and_run");
    assert.equal(step.file.facts.victimName, "Ramesh Kumar Meena");
    assert.equal(step.file.facts.claimantName, "Sunita Devi");
    assert.equal(step.file.money?.net, 200_000);

    for (const doc of sample.documents) step = await send(step.file, await photo(doc));
    assert.deepEqual(step.file.issues.filter((i) => i.severity === "blocker").map((i) => i.id).sort(), ["missing:post_mortem", "name:bank_passbook"]);
    assert.deepEqual(step.file.drafts.map((d) => d.id).sort(), ["checklist", "cover_letter", "form_i", "form_iv", "request_post_mortem", "same_person"]);
    assert.ok(step.approval, "the family is asked to approve");
    assert.ok(step.file.drafts.every((d) => !d.approved), "the agent never approves its own drafts");

    for (const doc of sample.later) step = await send(step.file, await photo(doc));
    assert.deepEqual(step.file.issues.filter((i) => i.severity === "blocker"), []);
    assert.ok(!step.file.drafts.some((d) => d.id === "request_post_mortem" || d.id === "same_person"), "solved problems lose their letters");

    step = await send(step.file, { type: "approve", draftIds: step.file.drafts.map((d) => d.id) });
    assert.ok(step.file.drafts.every((d) => d.approved));
    step = await send(step.file, { type: "mark_submitted", date: "2026-12-27" });
    assert.deepEqual(step.file.clocks.map((c) => c.dueAt), ["2027-01-27", "2027-02-11", "2027-02-26"]);

    step = await send(step.file, { type: "fast_forward", days: 40 });
    const first = step.file.drafts.find((d) => d.kind === "escalation")!;
    assert.match(first.body, /Claims Settlement Commissioner/);
    step = await send(step.file, { type: "approve", draftIds: [first.id] });
    step = await send(step.file, { type: "fast_forward", days: 20 });
    assert.match(step.file.drafts.findLast((d) => d.kind === "escalation")!.body, /State Road Safety Council/);
  });

  test("the injury sample reaches the tribunal petition, with one ID because he claims for himself", async () => {
    const sample = manifest.cases.find((c) => c.id === "injury-known-vehicle")!;
    let step = await send(newCase(), { type: "message", text: sample.opening });
    assert.equal(step.file.route, "mact");
    assert.equal(step.file.facts.relation, "self");
    for (const doc of sample.documents) step = await send(step.file, await photo(doc));
    assert.deepEqual(step.file.drafts.map((d) => d.id).sort(), ["checklist", "cover_letter", "petition", "request_injury_report", "same_person"]);
    assert.equal(step.file.clocks.find((c) => c.id === "file_petition")?.dueAt, "2027-06-12");
  });

  test("the Hindi opening is understood and answered in Hindi", async () => {
    const sample = manifest.cases.find((c) => c.id === "just-now-hindi")!;
    const step = await send(newCase({ language: "hi-IN" }), { type: "message", text: sample.opening });
    assert.equal(step.file.route, "hit_and_run");
    assert.equal(step.file.facts.severity, "grievous");
    assert.match(step.say, /PM RAHAT/);
    assert.match(step.say, /[\u0900-\u097f]/);
  });

  test("an unknown photo is reported honestly, not invented", async () => {
    const step = await send(newCase(), { type: "document", fileName: "mine.png", dataUrl: "data:image/png;base64,iVBORw0KGgo=" });
    assert.equal(step.file.documents.length, 0);
    assert.match(step.say, /could not read/);
  });
});

describe("with a badly behaved model", () => {
  const known = () => newCase({ route: "hit_and_run", facts: { victimName: "Ramesh", claimantName: "Sunita Devi", severity: "death", vehicleKnown: false, accidentDate: "2026-12-09" } });

  test("an invented amount is sent back, and the plain reply is used if it insists", async () => {
    const seen = fakeModel(["You will get ₹7,50,000 soon."]);
    const step = await send(newCase({ ...known(), money: { gross: 200_000, deduction: 0, net: 200_000, explanation: "" } }), { type: "message", text: "How much?" });
    assert.ok(seen.some((m) => m.includes("750000")));
    assert.ok(!step.say.includes("7,50,000"));
    assert.match(step.say, /₹2,00,000/);
  });

  test("a claim of having filed is never shown", async () => {
    fakeModel(["I have submitted your claim to the office."]);
    const step = await send(newCase({ ...known(), money: { gross: 200_000, deduction: 0, net: 200_000, explanation: "" } }), { type: "message", text: "ok" });
    assert.doesNotMatch(step.say, /have submitted/);
  });

  test("skipped work is pointed out, and the rules finish it if the model still refuses", async () => {
    const seen = fakeModel([[{ name: "record_facts", args: { vehicleKnown: false, severity: "death" } }], "Done."]);
    const step = await send(newCase(), { type: "message", text: "He died, the truck fled" });
    assert.ok(seen.some((m) => m.includes("CASE CHECK") && m.includes("decide_route")));
    assert.equal(step.file.route, "hit_and_run");
    assert.equal(step.file.money?.net, 200_000);
  });

  test("a name nobody said is refused", async () => {
    fakeModel([[{ name: "record_facts", args: { victimName: "Rajesh Sharma", vehicleKnown: false } }], "What happened?"]);
    const step = await send(newCase(), { type: "message", text: "My brother was hit and the car fled" });
    assert.equal(step.file.facts.victimName, undefined);
  });

  test("clocks cannot start before the family hands in the claim", async () => {
    fakeModel([[{ name: "start_clocks" }], "Please send the FIR."]);
    const step = await send(known(), { type: "message", text: "start now" });
    assert.ok(!step.file.clocks.some((c) => c.id === "enquiry"));
  });

  test("broken arguments, unknown tools and endless calls do not hang the run", async () => {
    fakeModel([[{ name: "delete_everything" }, { name: "record_facts", raw: "{oops" }], [{ name: "check_completeness" }]]);
    const step = await send(known(), { type: "message", text: "hello" });
    assert.ok(step.say.length > 0);
    assert.ok(step.events.length < 120);
  });

  test("a changed draft loses its approval", async () => {
    const sample = manifest.cases.find((c) => c.id === "hit-and-run-death")!;
    let step = await send(newCase(), { type: "message", text: sample.opening });
    for (const doc of sample.documents) step = await send(step.file, await photo(doc));
    step = await send(step.file, { type: "approve", draftIds: ["form_i"] });
    assert.equal(step.file.drafts.find((d) => d.id === "form_i")?.approved, true);
    step = await send(step.file, await photo(sample.later[0]));
    assert.equal(step.file.drafts.find((d) => d.id === "form_i")?.approved, false);
  });
});

describe("input", () => {
  test("Aadhaar numbers typed in a message are masked before anything else", async () => {
    const step = await send(newCase(), { type: "message", text: "My Aadhaar is 0000 9154 2608" });
    assert.ok(!JSON.stringify(step.events).includes("9154"));
  });
  test("one address is stopped at its limit and others are not", () => {
    process.env.HAQDAAR_CALLS_PER_IP = "3";
    const from = (ip: string) => limited(new Request("http://x/api/agent", { headers: { "x-forwarded-for": ip } }), "agent");
    for (let i = 0; i < 3; i++) assert.equal(from("10.0.0.1"), undefined);
    assert.equal(from("10.0.0.1")?.status, 429);
    assert.equal(from("10.0.0.2"), undefined);
    delete process.env.HAQDAAR_CALLS_PER_IP;
  });
  test("bad requests are refused", () => {
    for (const body of [null, {}, { case: {}, event: { type: "message", text: " " } }, { case: {}, event: { type: "document", dataUrl: "data:text/html;base64,AAAA" } }, { case: {}, event: { type: "fast_forward", days: -4 } }, { case: {}, event: { type: "nope" } }]) {
      assert.throws(() => parseRequest(body));
    }
  });
});
