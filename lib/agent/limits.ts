/** Limits for a public demo on small credit. Counters live in this server instance only. */
export const MAX_AGENT_BODY = 4_400_000;
export const MAX_AUDIO_BODY = 2_500_000;
export const MAX_SPEAK_BODY = 16_000;

type Bucket = "agent" | "transcribe" | "speak";

const WINDOW_MS = 10 * 60_000;

/** Calls to the agent per address in ten minutes. One full sample case takes about 12. */
const base = () => Number(process.env.HAQDAAR_CALLS_PER_IP) || 100;
const SHARE: Record<Bucket, number> = { agent: 1, transcribe: 0.4, speak: 0.6 };
/** Everyone together may use this many times the limit of one address. */
const ALL_CALLERS = 4;

const hits = new Map<string, { count: number; resetAt: number }>();

function take(key: string, limit: number, now: number): number {
  const entry = hits.get(key);
  if (!entry || entry.resetAt <= now) {
    hits.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return 0;
  }
  entry.count += 1;
  return entry.count > limit ? Math.ceil((entry.resetAt - now) / 1000) : 0;
}

/** Returns a 429 answer when the caller, or everyone together, has used up the window. */
export function limited(request: Request, bucket: Bucket): Response | undefined {
  const now = Date.now();
  if (hits.size > 5_000) for (const [key, entry] of hits) if (entry.resetAt <= now) hits.delete(key);
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || request.headers.get("x-real-ip") || "local";
  const limit = Math.ceil(base() * SHARE[bucket]);
  const wait = take(`${bucket}:${ip}`, limit, now) || take(`${bucket}:*`, limit * ALL_CALLERS, now);
  if (!wait) return undefined;
  return Response.json({ error: "Too many requests. Please wait a few minutes." }, { status: 429, headers: { "retry-after": String(wait) } });
}

/** Reads the body but stops as soon as it is larger than allowed. */
export async function readBody(request: Request, max: number): Promise<Uint8Array<ArrayBuffer> | undefined> {
  if (Number(request.headers.get("content-length") ?? 0) > max) return undefined;
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

export const tooLarge = (what: string) => Response.json({ error: `${what} is too large` }, { status: 413 });
