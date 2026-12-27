import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Mic, Square, Volume2, VolumeX, X } from "lucide-react";
import { languageOf } from "@/lib/languages";
import { useLocale } from "./shared";

const STOP_AUDIO = "haqdaar:stop-audio";

// The speech endpoint accepts at most 900 characters at a time.
function speechParts(text: string) {
  const parts: string[] = [];
  while (text.length > 900) {
    const start = text.slice(0, 900);
    const sentence = Math.max(start.lastIndexOf(". "), start.lastIndexOf("।"), start.lastIndexOf("? "));
    const cut =
      sentence > 450 ? sentence + 1 : start.lastIndexOf(" ") > 0 ? start.lastIndexOf(" ") : 900;
    parts.push(text.slice(0, cut));
    text = text.slice(cut).trimStart();
  }
  if (text) parts.push(text);
  return parts;
}

export function ReadAloud({ text }: { text: string }) {
  const { lang, t } = useLocale();
  const playing = useRef<HTMLAudioElement | null>(null);
  const request = useRef<AbortController | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "speaking" | "failed">("idle");
  function stop() {
    request.current?.abort();
    playing.current?.pause();
    setState("idle");
  }
  useEffect(() => {
    window.addEventListener(STOP_AUDIO, stop);
    return () => {
      window.removeEventListener(STOP_AUDIO, stop);
      request.current?.abort();
      playing.current?.pause();
    };
  }, []);
  async function play() {
    window.dispatchEvent(new Event(STOP_AUDIO));
    if (state === "speaking" || state === "loading") return;
    const controller = new AbortController();
    request.current = controller;
    const parts = speechParts(text);
    async function next() {
      if (controller.signal.aborted) return;
      const part = parts.shift();
      if (!part) return stop();
      setState("loading");
      try {
        const res = await fetch("/api/speak", {
          method: "POST",
          signal: controller.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: part, language: lang }),
        });
        if (!res.ok) throw new Error();
        const { audioBase64, mime } = await res.json();
        if (!audioBase64 || controller.signal.aborted) throw new Error();
        const player = new Audio("data:" + mime + ";base64," + audioBase64);
        playing.current = player;
        player.onended = next;
        player.onerror = () => setState("failed");
        await player.play();
        if (!controller.signal.aborted) setState("speaking");
      } catch {
        if (!controller.signal.aborted) setState("failed");
      }
    }
    await next();
  }
  const { name, speaks } = languageOf(lang);
  if (!speaks) {
    return (
      <small className="listen silent">
        <VolumeX />
        {t(`Read-aloud is not available in ${name} yet`, "इस भाषा में पढ़कर सुनाने की सुविधा अभी नहीं है")}
      </small>
    );
  }
  return (
    <button type="button" className="plain listen" onClick={play}>
      {state === "loading" ? (
        <LoaderCircle className="spin" />
      ) : state === "speaking" ? (
        <Square />
      ) : (
        <Volume2 />
      )}
      {state === "failed"
        ? t("Audio unavailable · Retry", "आवाज़ उपलब्ध नहीं · फिर कोशिश करें")
        : state === "speaking" || state === "loading"
          ? t("Stop", "रोकें")
          : t("Listen", "सुनें")}
    </button>
  );
}

export function Dictate({
  disabled,
  append,
  onBusy,
}: {
  disabled: boolean;
  append: (value: string) => void;
  onBusy: (value: boolean) => void;
}) {
  const { t, lang } = useLocale();
  const recorder = useRef<MediaRecorder | null>(null);
  const active = useRef(false);
  const audio = useRef<Blob | null>(null);
  const [state, setState] = useState<
    "idle" | "starting" | "recording" | "transcribing" | "denied" | "failed"
  >("idle");
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      if (recorder.current) {
        recorder.current.onstop = null;
        recorder.current.stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  async function transcribe() {
    if (!audio.current) return;
    onBusy(true);
    setState("transcribing");
    try {
      const form = new FormData();
      const ext = audio.current.type.includes("mp4")
        ? "m4a"
        : audio.current.type.includes("ogg")
          ? "ogg"
          : "webm";
      form.append("file", audio.current, "voice." + ext);
      form.append("language", lang);
      const res = await fetch("/api/transcribe", { method: "POST", body: form });
      if (!res.ok) throw new Error();
      const { text } = await res.json();
      if (!text?.trim()) throw new Error();
      if (active.current) append(text.trim());
      audio.current = null;
      setState("idle");
    } catch {
      setState("failed");
    } finally {
      onBusy(false);
    }
  }

  async function record() {
    if (state === "recording") {
      recorder.current?.stop();
      return;
    }
    window.dispatchEvent(new Event(STOP_AUDIO));
    onBusy(true);
    setState("starting");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!active.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const mic = new MediaRecorder(stream);
      recorder.current = mic;
      const chunks: Blob[] = [];
      mic.ondataavailable = (event) => chunks.push(event.data);
      mic.onstop = () => {
        mic.stream.getTracks().forEach((track) => track.stop());
        audio.current = new Blob(chunks, { type: mic.mimeType || chunks[0]?.type || "audio/webm" });
        void transcribe();
      };
      mic.start();
      // The speech API refuses clips over 30 seconds. Stop early; the person taps again to continue.
      setTimeout(() => mic.state === "recording" && mic.stop(), 28_000);
      setState("recording");
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      setState("denied");
      onBusy(false);
    }
  }
  const recording = state === "recording";
  const waiting = state === "transcribing" || state === "starting";
  const label = recording
    ? t("Stop recording", "रिकॉर्डिंग रोकें")
    : state === "transcribing"
      ? t("Turning speech into text…", "आवाज़ को लिख रहे हैं…")
      : state === "starting"
        ? t("Opening microphone…", "माइक चालू हो रहा है…")
        : t("Tap to speak", "बोलने के लिए दबाएं");
  return (
    <div className="dictate">
      <button
        type="button"
        className={"mic" + (recording ? " recording" : "")}
        aria-label={label}
        disabled={waiting || (disabled && !recording)}
        onClick={record}
      >
        {waiting ? (
          <LoaderCircle className="spin" />
        ) : recording ? (
          <Square fill="currentColor" />
        ) : (
          <Mic />
        )}
      </button>
      <span aria-live="polite">{label}</span>
      {recording && (
        <button
          className="plain"
          type="button"
          onClick={() => {
            const mic = recorder.current!;
            mic.onstop = null;
            mic.stop();
            mic.stream.getTracks().forEach((track) => track.stop());
            setState("idle");
            onBusy(false);
          }}
        >
          <X />
          {t("Cancel", "रद्द करें")}
        </button>
      )}
      {state === "denied" && (
        <p role="alert">
          {t(
            "Microphone unavailable. Allow microphone access or type instead.",
            "माइक उपलब्ध नहीं है। माइक की अनुमति दें या लिखें।",
          )}
        </p>
      )}
      {state === "failed" && (
        <button type="button" className="plain danger" disabled={disabled} onClick={transcribe}>
          {t("Couldn’t transcribe. Retry", "आवाज़ समझ नहीं आई। फिर कोशिश करें")}
        </button>
      )}
    </div>
  );
}
