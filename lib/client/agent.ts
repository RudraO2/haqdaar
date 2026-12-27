import type { AgentEvent, AgentRequest, CaseFile, DocType } from "@/lib/types";

export type Step = Extract<AgentEvent, { type: "step" }>;
export type Approval = Extract<AgentEvent, { type: "approval" }>;
export interface Sample {
  id: string;
  title: string;
  language?: CaseFile["language"];
  opening: string;
  documents: { file: string; hint?: DocType; title: string }[];
  later?: Sample["documents"];
}

export async function getSamples(signal: AbortSignal): Promise<Sample[]> {
  const response = await fetch("/samples/manifest.json", { signal });
  if (!response.ok) throw new Error();
  const { cases } = await response.json();
  if (!cases?.length) throw new Error();
  return cases;
}

// A stream is committed only on "done". A retry can safely replay the original request.
export async function sendEvent(
  request: AgentRequest,
  signal: AbortSignal,
  onEvent: (event: AgentEvent) => void,
) {
  const response = await fetch("/api/agent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
    signal,
  });
  if (!response.ok || !response.body) {
    const hindi = request.case.language === "hi-IN";
    if (response.status === 429)
      throw new AgentError(
        hindi ? "कुछ मिनट रुकें और फिर कोशिश करें।" : "Please wait a few minutes before retrying.",
      );
    if (response.status === 413)
      throw new AgentError(
        hindi
          ? "फ़ाइल बहुत बड़ी है। छोटी फ़ाइल चुनें।"
          : "This file is too large. Choose a smaller photo.",
      );
    throw new Error();
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffered = "";
  let result: CaseFile | undefined;
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffered += decoder.decode(value, { stream: !done });
      const lines = buffered.split("\n");
      buffered = done ? "" : lines.pop()!;
      for (const line of lines) {
        if (!line.trim()) continue;
        const event: AgentEvent = JSON.parse(line);
        if (event.type === "error") throw new AgentError(event.message);
        if (event.type === "case") result = event.case;
        onEvent(event);
        if (event.type === "done" && result) return result;
      }
      if (done) throw new Error("Incomplete stream");
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export class AgentError extends Error {}

export async function photoData(blob: Blob) {
  const image = await createImageBitmap(blob);
  try {
    const ratio = Math.min(1, 1600 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * ratio));
    canvas.height = Math.max(1, Math.round(image.height * ratio));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error();
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.86);
  } finally {
    image.close();
  }
}

export function indiaToday() {
  return new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
}
