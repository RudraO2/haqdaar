import type { AgentEvent, AgentRequest } from "@/lib/types";
import { workingLang } from "@/lib/languages";
import { maskAadhaar } from "@/lib/rules/mask";
import { t } from "@/lib/rules/text";
import { openSteps } from "./audit";
import { extractFacts } from "./extract";
import { findProblem, tidy } from "./guard";
import { firstMessages } from "./prompt";
import { readUpload } from "./read";
import { plainReply } from "./reply";
import { plan, type ChatMessage } from "./sarvam";
import { startSession, type Session } from "./session";
import { runTool, TOOL_SPECS } from "./tools";
import { fromEnglish, toEnglish } from "./translate";

const MAX_TURNS = 10;
const MAX_TOOLS = 18;
const MAX_REMINDERS = 3;

function parseArgs(raw: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(raw || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** The model plans, calls tools, sees results and plans again. Returns its reply, or undefined if it could not finish. */
async function modelLoop(s: Session): Promise<string | undefined> {
  const messages: ChatMessage[] = firstMessages(s);
  let reminders = 0;

  for (let turn = 0; turn < MAX_TURNS && s.ran.length < MAX_TOOLS; turn++) {
    const answer = await plan(messages, TOOL_SPECS, s.signal);

    if (answer.toolCalls.length) {
      messages.push({ role: "assistant", content: answer.content || null, tool_calls: answer.toolCalls });
      for (const call of answer.toolCalls) {
        const result =
          s.ran.length < MAX_TOOLS
            ? await runTool(s, call.function.name, parseArgs(call.function.arguments))
            : { data: { error: "Step limit reached. Reply to the family now." } };
        messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result.data) });
      }
      continue;
    }

    const reply = tidy(answer.content);
    const open = openSteps(s);
    const problem = open.length ? undefined : findProblem(s, reply);
    if (!open.length && !problem) return reply;
    if (reminders++ >= MAX_REMINDERS) return undefined;

    messages.push(
      { role: "assistant", content: answer.content },
      {
        role: "user",
        content: open.length
          ? `CASE CHECK. Your reply was not sent. Still open: ${open.map((o) => `${o.why} (${o.tool})`).join("; ")}. Do these now, then reply.`
          : `CASE CHECK. Your reply was not sent because ${problem}. Write it again using only the case file and tool results.`,
      },
    );
  }
  return undefined;
}

/** Finishes whatever is still open without a model. The same tools run, so the result is the same case file. */
async function finishByRules(s: Session): Promise<void> {
  if (s.event.type === "message" && !s.ran.length) {
    const facts = extractFacts(s.event.text, s.case.now);
    if (Object.keys(facts).length) await runTool(s, "record_facts", facts);
  }
  for (let guard = 0; guard < MAX_TOOLS; guard++) {
    const [next] = openSteps(s);
    if (!next || s.signal.aborted) return;
    const result = await runTool(s, next.tool, next.args);
    if (!result.ok && openSteps(s)[0]?.tool === next.tool) return;
  }
}

export async function runAgent(request: AgentRequest, send: (event: AgentEvent) => void, signal: AbortSignal): Promise<void> {
  const spoken = request.case.language;
  const lang = workingLang(spoken);
  const translated = spoken !== lang;
  const emit = (event: AgentEvent) => send(event.type === "case" ? { type: "case", case: { ...event.case, language: spoken } } : event);

  let english: string | undefined;
  if (translated && request.event.type === "message") {
    // Without a translation the agent still reads the original words.
    english = await toEnglish(maskAadhaar(request.event.text), spoken, signal).catch(() => undefined);
  }
  const s = startSession({ ...request, case: { ...request.case, language: lang } }, emit, signal, english);
  emit({ type: "case", case: s.case });
  if (s.upload) {
    s.upload.reading = readUpload(s, s.upload);
    s.upload.reading.catch(() => {});
  }

  let reply: string | undefined;
  try {
    reply = await modelLoop(s);
  } catch {
    // The model is unavailable. The rules below carry the case on.
  }
  if (signal.aborted) return;

  if (openSteps(s).length || !reply) await finishByRules(s);
  reply ??= plainReply(s);

  // If the translation fails, the family still gets the reply in English.
  const shown = translated ? await fromEnglish(reply, spoken, signal).catch(() => reply) : reply;
  s.case.history.push({ role: "agent", text: shown, ...(translated && { en: reply }), at: s.case.now });
  emit({ type: "case", case: s.case });
  emit({ type: "say", text: shown });

  const waiting = s.case.drafts.filter((d) => s.changedDrafts.has(d.id) && !d.approved).map((d) => d.id);
  if (waiting.length) {
    emit({
      type: "approval",
      draftIds: waiting,
      title: t(lang, `Read and approve ${waiting.length} draft(s)`, `${waiting.length} ड्राफ्ट पढ़कर मंज़ूरी दें`),
    });
  }
}
