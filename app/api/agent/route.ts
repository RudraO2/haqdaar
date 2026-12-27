import type { AgentEvent } from "@/lib/types";
import { limited, MAX_AGENT_BODY, readBody, tooLarge } from "@/lib/agent/limits";
import { runAgent } from "@/lib/agent/run";
import { BadRequest, parseRequest } from "@/lib/agent/validate";

export const maxDuration = 120;

export async function POST(request: Request) {
  const refused = limited(request, "agent");
  if (refused) return refused;

  const body = await readBody(request, MAX_AGENT_BODY);
  if (!body) return tooLarge("The photo");

  let parsed;
  try {
    parsed = parseRequest(JSON.parse(new TextDecoder().decode(body)));
  } catch (error) {
    const message = error instanceof BadRequest ? error.message : "The request is not valid JSON";
    return Response.json({ error: message }, { status: 400 });
  }

  const stop = new AbortController();
  request.signal.addEventListener("abort", () => stop.abort(), { once: true });
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: AgentEvent) => {
        if (!stop.signal.aborted) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      try {
        await runAgent(parsed, emit, stop.signal);
      } catch {
        emit({
          type: "error",
          message: parsed.case.language === "hi-IN" ? "कुछ गड़बड़ हो गई। कृपया दोबारा कोशिश करें।" : "Something went wrong. Please try again.",
        });
      }
      emit({ type: "done" });
      if (!stop.signal.aborted) controller.close();
    },
    cancel: () => stop.abort(),
  });

  return new Response(stream, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store, no-transform",
      "x-accel-buffering": "no",
    },
  });
}
