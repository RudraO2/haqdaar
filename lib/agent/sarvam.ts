import type { Lang } from "@/lib/types";

/** Thin Sarvam client. Keys and document contents are never logged. */
const BASE = "https://api.sarvam.ai";

export interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export type ChatMessage =
  | { role: "system" | "user"; content: string | ContentPart[] }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

type ContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

export interface ToolSpec {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export class SarvamError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "SarvamError";
    this.status = status;
  }
  /** Trying another model will not help: no key, no credit, or the caller left. */
  get fatal(): boolean {
    return [0, 401, 402, 403].includes(this.status);
  }
}

interface ModelChoice {
  model: string;
  effort: "none" | "low";
}

function choices(envName: string, defaults: ModelChoice[]): ModelChoice[] {
  const preferred = process.env[envName];
  if (!preferred) return defaults;
  const known = defaults.find((d) => d.model === preferred);
  return [known ?? { model: preferred, effort: "low" }, ...defaults.filter((d) => d.model !== preferred)];
}

const planners = () =>
  choices("HAQDAAR_PLANNER_MODEL", [
    { model: "deepseekv4.1-flash-1214", effort: "low" },
    { model: "qwen38-27b", effort: "low" },
    { model: "gemma4", effort: "none" },
  ]);

/** The first two read every photo side by side. Each misreads different things, so a clash is a warning. */
const readers = () =>
  choices("HAQDAAR_VISION_MODEL", [
    { model: "gemma4", effort: "none" },
    { model: "deepseekv4.1-flash-1214", effort: "none" },
    { model: "qwen38-27b", effort: "none" },
  ]);

async function call(path: string, init: RequestInit, timeoutMs: number, signal?: AbortSignal): Promise<Response> {
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new SarvamError("SARVAM_API_KEY is not set", 401);
  const timeout = AbortSignal.timeout(timeoutMs);
  try {
    const res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { ...init.headers, "api-subscription-key": key },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      cache: "no-store",
    });
    if (!res.ok) {
      await res.body?.cancel();
      throw new SarvamError(`Sarvam answered ${res.status}`, res.status);
    }
    return res;
  } catch (error) {
    if (error instanceof SarvamError) throw error;
    if (signal?.aborted) throw new SarvamError("Request cancelled", 0);
    throw new SarvamError(timeout.aborted ? "Sarvam timed out" : "Sarvam is unreachable", 503);
  }
}

interface Reply {
  content: string;
  toolCalls: ToolCall[];
  model: string;
}

interface ChatOptions {
  messages: ChatMessage[];
  tools?: ToolSpec[];
  maxTokens: number;
  timeoutMs: number;
  signal?: AbortSignal;
}

async function chatOnce(choice: ModelChoice, options: ChatOptions): Promise<Reply> {
  const res = await call(
    "/v2/chat/completions",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: choice.model,
        messages: options.messages,
        reasoning_effort: choice.effort,
        max_tokens: options.maxTokens,
        temperature: 0.1,
        ...(options.tools ? { tools: options.tools, tool_choice: "auto" } : {}),
      }),
    },
    options.timeoutMs,
    options.signal,
  );
  const json = (await res.json()) as {
    choices?: { message?: { content?: string | null; tool_calls?: ToolCall[] } }[];
  };
  const message = json.choices?.[0]?.message;
  const content = message?.content?.trim() ?? "";
  const toolCalls = message?.tool_calls ?? [];
  if (!content && !toolCalls.length) throw new SarvamError("Empty model reply", 502);
  return { content, toolCalls, model: choice.model };
}

/** Tries each model in turn. A dead key or empty credit stops at once. */
async function chat(models: ModelChoice[], options: ChatOptions): Promise<Reply> {
  let last: unknown;
  for (const choice of models) {
    try {
      return await chatOnce(choice, options);
    } catch (error) {
      last = error;
      if (error instanceof SarvamError && error.fatal) break;
    }
  }
  throw last;
}

export function plan(messages: ChatMessage[], tools: ToolSpec[], signal?: AbortSignal): Promise<Reply> {
  return chat(planners(), { messages, tools, maxTokens: 3000, timeoutMs: 20_000, signal });
}

/** Two answers to the same photo. The second is missing when that model is slow or down. */
export async function readImageTwice(prompt: string, dataUrl: string, signal?: AbortSignal): Promise<[string, string | undefined]> {
  const [first, second, ...rest] = readers();
  const options = (timeoutMs: number): ChatOptions => ({
    messages: [
      { role: "user", content: [{ type: "image_url", image_url: { url: dataUrl } }, { type: "text", text: prompt }] },
    ],
    maxTokens: 1500,
    timeoutMs,
    signal,
  });
  const [a, b] = await Promise.allSettled([chatOnce(first, options(20_000)), chatOnce(second, options(9_000))]);
  if (a.status === "fulfilled") return [a.value.content, b.status === "fulfilled" ? b.value.content : undefined];
  if (b.status === "fulfilled") return [b.value.content, undefined];
  if (a.reason instanceof SarvamError && a.reason.fatal) throw a.reason;
  return [(await chat(rest, options(20_000))).content, undefined];
}

/**
 * Up to 30 seconds of audio per request. The language is detected, because
 * people often speak a different one than the page they are on.
 */
export async function transcribe(audio: Blob, language: Lang, signal?: AbortSignal): Promise<{ text: string; language: Lang }> {
  const form = new FormData();
  const type = audio.type.split(";")[0] || "audio/webm";
  form.append("file", new File([audio], `speech.${type.split("/")[1] || "webm"}`, { type }));
  form.append("model", "saaras:v4");
  form.append("mode", "transcribe");
  form.append("language_code", "unknown");
  const res = await call("/speech-to-text", { method: "POST", body: form }, 30_000, signal);
  const heard = (await res.json()) as { transcript?: string; language_code?: string; language_probability?: number };
  // Silence comes back as a stray "yes" in a language the model is not sure of.
  const sure = (heard.language_probability ?? 1) >= 0.5;
  return {
    text: sure ? (heard.transcript?.trim() ?? "") : "",
    language: heard.language_code === "hi-IN" || heard.language_code === "en-IN" ? heard.language_code : language,
  };
}

/** Up to 2,500 characters. Returns one base64 WAV. */
export async function speak(text: string, language: Lang, signal?: AbortSignal): Promise<string> {
  const res = await call(
    "/text-to-speech",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        text,
        language_code: language,
        model: "bulbul:v3",
        speaker: "priya",
        pace: 1,
        output_audio_codec: "wav",
        speech_sample_rate: 22050,
      }),
    },
    30_000,
    signal,
  );
  const json = (await res.json()) as { audios?: string[] };
  const audio = json.audios?.[0];
  if (!audio) throw new SarvamError("No audio returned", 502);
  return audio;
}
