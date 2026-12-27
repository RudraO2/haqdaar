import { limited, MAX_SPEAK_BODY, readBody, tooLarge } from "@/lib/agent/limits";
import { speak } from "@/lib/agent/sarvam";
import { isLang, languageOf, type Lang } from "@/lib/languages";

export const maxDuration = 45;

const MAX_CHARS = 900;

export async function POST(request: Request) {
  const refused = limited(request, "speak");
  if (refused) return refused;

  const body = await readBody(request, MAX_SPEAK_BODY);
  if (!body) return tooLarge("The text");

  let text = "";
  let language: Lang = "en-IN";
  try {
    const json = JSON.parse(new TextDecoder().decode(body)) as { text?: unknown; language?: unknown };
    if (typeof json.text === "string") text = json.text.trim().slice(0, MAX_CHARS);
    if (isLang(json.language)) language = json.language;
  } catch {
    return Response.json({ error: "The request is not valid JSON" }, { status: 400 });
  }
  if (!text) return Response.json({ error: "There is no text to read" }, { status: 400 });
  if (!languageOf(language).speaks) {
    return Response.json({ error: `Read-aloud is not available in ${languageOf(language).english} yet` }, { status: 400 });
  }

  try {
    return Response.json({ audioBase64: await speak(text, language, request.signal), mime: "audio/wav" });
  } catch {
    return Response.json({ error: "Audio is not available just now" }, { status: 502 });
  }
}
