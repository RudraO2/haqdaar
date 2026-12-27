import { limited, MAX_AUDIO_BODY, readBody, tooLarge } from "@/lib/agent/limits";
import { SarvamError, transcribe } from "@/lib/agent/sarvam";
import type { Lang } from "@/lib/types";

export const maxDuration = 45;

export async function POST(request: Request) {
  const refused = limited(request, "transcribe");
  if (refused) return refused;

  const body = await readBody(request, MAX_AUDIO_BODY);
  if (!body) return tooLarge("The recording");

  let form: FormData;
  try {
    form = await new Response(body, { headers: { "content-type": request.headers.get("content-type") ?? "" } }).formData();
  } catch {
    return Response.json({ error: "Send the recording as a form" }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return Response.json({ error: "The recording is missing" }, { status: 400 });
  const language: Lang = form.get("language") === "hi-IN" ? "hi-IN" : "en-IN";

  try {
    return Response.json(await transcribe(file, language, request.signal));
  } catch (error) {
    if (error instanceof SarvamError && error.status === 400) {
      return Response.json({ error: "This recording could not be used. Keep each recording under 30 seconds." }, { status: 400 });
    }
    return Response.json({ error: "Speech could not be understood just now. Please type instead." }, { status: 502 });
  }
}
