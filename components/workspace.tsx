import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUp,
  Camera,
  ChevronRight,
  FolderOpen,
  ImagePlus,
  MessagesSquare,
  RefreshCw,
  Trash2,
  Upload,
  UsersRound,
  WifiOff,
  X,
} from "lucide-react";
import {
  AgentError,
  indiaToday,
  photoData,
  sendEvent,
  type Approval,
  type Sample,
  type Step,
} from "@/lib/client/agent";
import type { CaseFile, ClientEvent, DocType } from "@/lib/types";
import { docName } from "@/lib/rules/text";
import { checkClocks } from "@/lib/rules/clocks";
import { localise } from "@/lib/client/i18n";
import { presentCase } from "@/lib/client/presentation";
import { Footer, Header, Modal, useLocale } from "./shared";
import { Dictate, ReadAloud } from "./voice";
import { Trace } from "./trace";
import { SamplePapers, sampleTitle } from "./sample-papers";
import { FilePanel } from "./case-file";

interface Props {
  initial: CaseFile;
  initialText: string;
  storageError: boolean;
  storageKey: string;
  sample?: Sample;
  samples: Sample[];
}
type Failure =
  { message: string; event: ClientEvent } | { message: string; source: File | string; hint?: DocType };

export function Workspace({ initial, initialText, storageError, storageKey, sample, samples }: Props) {
  const { lang, t, setLang } = useLocale();
  const router = useRouter();
  const [file, setFile] = useState(initial);
  const [progress, setProgress] = useState<CaseFile>();
  const [input, setInput] = useState(initialText);
  const [tab, setTab] = useState<"talk" | "file">("talk");
  const [steps, setSteps] = useState<Step[]>([]);
  const [approval, setApproval] = useState<Approval>();
  const [pending, setPending] = useState<ClientEvent>();
  const [reply, setReply] = useState("");
  const [voice, setVoice] = useState(false);
  const [converting, setConverting] = useState(false);
  const [online, setOnline] = useState(true);
  const [failure, setFailure] = useState<Failure>();
  const [unsaved, setUnsaved] = useState(storageError);
  const [remove, setRemove] = useState(false);
  const [upload, setUpload] = useState<{ hint?: DocType }>();
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const busy = Boolean(pending) || converting || voice;
  const active = !!file.history.length || !!pending || !!steps.length;
  const greeting = t("What happened in the accident?", "हादसे में क्या हुआ था?");
  const visible = progress ?? file;
  const displayFile = useMemo(() => presentCase(visible, lang), [visible, lang]);
  const needsReview = displayFile.drafts.some((d) => !d.approved);

  useEffect(() => {
    function update() {
      setOnline(navigator.onLine);
      if (!sample)
        setFile((old) =>
          old.now === indiaToday()
            ? old
            : { ...old, now: indiaToday(), clocks: checkClocks(old.clocks, indiaToday()) },
        );
    }
    update();
    const interval = setInterval(update, 60000);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(interval);
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      document.removeEventListener("visibilitychange", update);
      request.current?.abort();
    };
  }, [sample]);

  useEffect(() => {
    try {
      if (input) localStorage.setItem(storageKey + ".text", input);
      else localStorage.removeItem(storageKey + ".text");
    } catch {
      queueMicrotask(() => setUnsaved(true));
    }
  }, [storageKey, input]);

  useEffect(() => {
    const el = log.current;
    if (!el) return;
    const answers = el.querySelectorAll<HTMLElement>(".turn.agent");
    const answer = answers[answers.length - 1];
    el.scrollTop =
      !pending && answer && !steps.some((step) => step.status === "failed")
        ? answer.offsetTop - el.offsetTop - 12
        : el.scrollHeight;
  }, [file.history, steps, pending, reply, tab]);

  const send = useCallback(
    async (event: ClientEvent) => {
      if (request.current) return;
      const controller = new AbortController();
      request.current = controller;
      const timeout = setTimeout(() => controller.abort("timeout"), 120000);
      setFailure(undefined);
      setApproval(undefined);
      setPending(event);
      setReply("");
      setSteps([]);
      let lastApproval: Approval | undefined;
      let spoken = "";
      try {
        const current = { ...file, language: lang, now: sample ? file.now : indiaToday() };
        const result = await sendEvent({ case: current, event }, controller.signal, (ev) => {
          if (ev.type === "step")
            setSteps((old) => {
              const match = old.findIndex((step) => step.id === ev.id);
              return match < 0 ? [...old, ev] : old.map((step, index) => (index === match ? ev : step));
            });
          if (ev.type === "say") {
            spoken = ev.text;
            setReply(ev.text);
          }
          if (ev.type === "case") setProgress(ev.case);
          if (ev.type === "approval") lastApproval = ev;
        });
        if (controller.signal.aborted) return;
        if (spoken && result.history.at(-1)?.text !== spoken) {
          result.history.push({ role: "agent", text: spoken, at: new Date().toISOString() });
        }
        setFile(result);
        setApproval(lastApproval);
        try {
          localStorage.setItem(storageKey, JSON.stringify(result));
          setUnsaved(false);
        } catch {
          setUnsaved(true);
        }
        if (event.type === "message") setInput((old) => (old.trim() === event.text ? "" : old));
        if (
          event.type === "approve" ||
          event.type === "mark_submitted" ||
          event.type === "fast_forward"
        ) {
          setTab("file");
          requestAnimationFrame(() => {
            const selector =
              event.type === "approve"
                ? ".submission"
                : event.type === "fast_forward" &&
                    result.drafts.some((doc) => doc.kind === "escalation" && !doc.approved)
                  ? ".escalation"
                  : ".clock";
            const target = document.querySelector(selector);
            const section = target?.closest("details");
            if (section) section.open = true;
            target?.scrollIntoView({ block: "center" });
          });
        }
      } catch (error) {
        if (controller.signal.aborted && controller.signal.reason !== "timeout") return;
        setSteps((old) =>
          old.map((step) => (step.status === "running" ? { ...step, status: "failed" } : step)),
        );
        const message =
          error instanceof AgentError
            ? localise(lang, error.message)
            : error instanceof TypeError
              ? t(
                  "Couldn’t connect. Check your internet and retry.",
                  "कनेक्शन नहीं मिला। इंटरनेट जाँचें और फिर कोशिश करें।",
                )
              : t(
                  "The update didn’t finish. Your saved case hasn’t changed.",
                  "जानकारी नहीं जुड़ सकी। सहेजा गया केस नहीं बदला है।",
                );
        setFailure({ message, event });
      } finally {
        clearTimeout(timeout);
        if (request.current === controller) request.current = null;
        setPending(undefined);
        setProgress(undefined);
        setReply("");
      }
    },
    [file, lang, sample, storageKey, t],
  );

  useEffect(() => {
    if (!sample || initial.history.length || started.current) return;
    const timer = setTimeout(() => {
      started.current = true;
      void send({ type: "message", text: sample.opening });
    }, 0);
    return () => clearTimeout(timer);
  }, [initial, sample, send]);

  async function addImage(source: File | string, hint?: DocType) {
    setUpload(undefined);
    setConverting(true);
    setFailure(undefined);
    try {
      let blob: Blob;
      if (typeof source === "string") {
        const res = await fetch(source.startsWith("/") ? source : "/samples/" + source);
        if (!res.ok) throw new Error();
        blob = await res.blob();
      } else blob = source;
      const dataUrl = await photoData(blob);
      const name = typeof source === "string" ? source.split("/").pop()! : source.name;
      await send({ type: "document", hint, fileName: name, dataUrl });
    } catch {
      setFailure({
        message: t(
          "Couldn’t open this photo. Try a clear JPEG or PNG.",
          "फ़ोटो नहीं खुली। साफ़ JPEG या PNG आज़माएं।",
        ),
        source,
        hint,
      });
    } finally {
      setConverting(false);
    }
  }
  function choosePhoto(e: ChangeEvent<HTMLInputElement>) {
    const photo = e.target.files?.[0];
    if (photo) void addImage(photo, upload?.hint);
  }
  function deleteCase() {
    try {
      localStorage.removeItem(storageKey);
      localStorage.removeItem(storageKey + ".text");
      window.location.replace("/");
    } catch {
      setRemove(false);
      setUnsaved(true);
    }
  }
  function viewFile() {
    setTab("file");
    requestAnimationFrame(() => {
      const drafts = document.querySelector<HTMLDetailsElement>(".file-section:has(.file-row)");
      if (drafts) {
        drafts.open = true;
        drafts.scrollIntoView({ block: "start" });
      }
    });
  }
  const talk = t("Conversation", "बातचीत");
  const fileTitle = t("Case file", "केस फ़ाइल");

  return (
    <div className="case-shell">
      <Header busy={busy} workspace />
      <main className="wrap work">
        {sample && (
          <div className="sample-bar spread">
            <span>
              <UsersRound />
              {t("Sample family", "उदाहरण परिवार")}
            </span>
            {samples.length > 1 ? (
              <select
                disabled={busy}
                aria-label={t("Choose a family", "परिवार चुनें")}
                value={sample.id}
                onChange={(e) => {
                  const next = samples.find((item) => item.id === e.target.value);
                  if (next?.language) setLang(next.language);
                  router.replace("/case?sample=" + encodeURIComponent(e.target.value));
                }}
              >
                {samples.map((item) => (
                  <option key={item.id} value={item.id}>
                    {sampleTitle(item, t)}
                  </option>
                ))}
              </select>
            ) : (
              <strong>{sampleTitle(sample, t)}</strong>
            )}
          </div>
        )}
        {!online && (
          <div className="notice" role="status">
            <WifiOff />
            {t(
              "You’re offline. Keep typing and send when you reconnect.",
              "इंटरनेट बंद है। आप लिख सकते हैं, कनेक्शन आने पर भेजें।",
            )}
          </div>
        )}
        {unsaved && (
          <div className="notice" role="alert">
            {t(
              "Browser storage unavailable. Changes may be lost when you leave.",
              "ब्राउज़र में सहेज नहीं सकते। पेज बंद करने पर बदलाव खो सकते हैं।",
            )}
          </div>
        )}
        {failure && (
          <div className="notice" role="alert">
            <span>{failure.message}</span>
            <button
              className="plain"
              disabled={busy}
              onClick={() =>
                "event" in failure ? send(failure.event) : addImage(failure.source, failure.hint)
              }
            >
              <RefreshCw />
              {t("Retry", "फिर कोशिश करें")}
            </button>
            <button
              className="icon"
              aria-label={t("Dismiss", "हटाएं")}
              onClick={() => setFailure(undefined)}
            >
              <X />
            </button>
          </div>
        )}
        <div className="tabs">
          <button aria-pressed={tab === "talk"} onClick={() => setTab("talk")}>
            <MessagesSquare />
            {talk}
          </button>
          <button disabled={voice} aria-pressed={tab === "file"} onClick={() => setTab("file")}>
            <FolderOpen />
            {fileTitle}
            {needsReview && <i />}
          </button>
        </div>
        <div className={"desk show-" + tab}>
          <section className="conversation" aria-label={talk}>
            <div className="talk-heading spread">
              <h2>
                <MessagesSquare />
                {talk}
              </h2>
              <span className={"connect" + (online ? "" : " offline")}>
                {online ? t("Online", "ऑनलाइन") : t("Offline", "ऑफ़लाइन")}
              </span>
            </div>
            <div className={"log" + (!active ? " empty" : "")} ref={log} tabIndex={0} aria-label={talk}>
              {!active && (
                <div className="intro">
                  <div className="scene" aria-hidden="true" />
                  <h1>{greeting}</h1>
                  <p>
                    {t(
                      "Start wherever you feel comfortable. We’ll take it one question at a time.",
                      "जहाँ से बताना आसान लगे, वहीं से शुरू करें। हम एक बार में एक सवाल पूछेंगे।",
                    )}
                  </p>
                  <ReadAloud text={greeting} />
                </div>
              )}
              {file.history.map((turn, i) => (
                <div className={"turn " + turn.role} key={i}>
                  <b>{turn.role === "family" ? t("You", "आप") : "Haqdaar"}</b>
                  <div className="body-text" dir="auto">{turn.text}</div>
                  {turn.role === "agent" && <ReadAloud text={turn.text} />}
                </div>
              ))}
              {pending && (
                <div className="turn family" role="status">
                  {pending.type === "message"
                    ? pending.text
                    : pending.type === "document"
                      ? pending.fileName
                      : t("Updating case file…", "केस फ़ाइल अपडेट हो रही है…")}
                </div>
              )}
              <Trace steps={steps} busy={!!pending} />
              {reply && <div className="body-text" dir="auto">{reply}</div>}
              <div className="sr-only" role="status">
                {!pending && file.history.at(-1)?.role === "agent" ? file.history.at(-1)?.text : ""}
              </div>
              {needsReview && !pending && (
                <button className="btn outline review" onClick={viewFile}>
                  {(file.language === lang && approval && localise(lang, approval.title)) ||
                    t("Review drafts in case file", "केस फ़ाइल में मसौदे जाँचें")}
                  <ChevronRight />
                </button>
              )}
            </div>
            {sample && <SamplePapers sample={sample} file={file} busy={busy} add={addImage} />}
            <form
              className={"composer" + (active && !voice ? " compact" : "")}
              onSubmit={(e) => {
                e.preventDefault();
                if (input.trim() && !busy) void send({ type: "message", text: input.trim() });
              }}
            >
              <Dictate
                disabled={busy}
                append={(value) => setInput((old) => (old.trimEnd() + " " + value).trim())}
                onBusy={setVoice}
              />
              <div className="type-box">
                <textarea
                  rows={2}
                  maxLength={4000}
                  dir="auto"
                  placeholder={
                    active
                      ? t("Type a reply…", "जवाब लिखें…")
                      : t("Or type your answer…", "या अपना जवाब लिखें…")
                  }
                  aria-label={t("Your answer", "आपका जवाब")}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      e.currentTarget.form?.requestSubmit();
                    }
                  }}
                />
                <button
                  className="icon send"
                  type="submit"
                  disabled={busy || !input.trim()}
                  aria-label={t("Send", "भेजें")}
                >
                  <ArrowUp />
                </button>
              </div>
              <button
                type="button"
                className="plain attach"
                disabled={busy}
                onClick={() => setUpload({})}
              >
                <ImagePlus />
                {converting
                  ? t("Adding photo…", "फ़ोटो जोड़ी जा रही है…")
                  : t("Add document photo", "दस्तावेज़ की फ़ोटो जोड़ें")}
              </button>
            </form>
          </section>
          <div className="file-column">
            {tab === "file" && pending && (
              <div className="mobile-trace">
                <Trace steps={steps} busy />
              </div>
            )}
            <FilePanel
              file={displayFile}
              busy={busy}
              send={send}
              add={(hint) => setUpload({ hint })}
              sample={!!sample}
            />
          </div>
        </div>
      </main>
      <Footer>
        <button className="plain danger" disabled={busy} onClick={() => setRemove(true)}>
          <Trash2 />
          {sample ? t("Delete sample case", "उदाहरण मिटाएं") : t("Delete my case", "मेरा केस मिटाएं")}
        </button>
      </Footer>
      {remove && (
        <Modal title={t("Delete this case?", "यह केस मिटाएं?")} close={() => setRemove(false)}>
          <p>
            {t(
              "The conversation, document details, drafts and dates will be removed from this browser. This cannot be undone.",
              "बातचीत, दस्तावेज़ों की जानकारी, मसौदे और तारीखें इस ब्राउज़र से मिट जाएंगे। इन्हें वापस नहीं ला सकेंगे।",
            )}
          </p>
          <div className="actions">
            <button className="btn outline" onClick={() => setRemove(false)}>
              {t("Cancel", "रद्द करें")}
            </button>
            <button className="btn erase" onClick={deleteCase}>
              {t("Delete permanently", "हमेशा के लिए मिटाएं")}
            </button>
          </div>
        </Modal>
      )}
      {upload && (
        <Modal
          title={upload.hint ? docName(upload.hint, lang) : t("Add a document", "दस्तावेज़ जोड़ें")}
          close={() => setUpload(undefined)}
        >
          <p>
            {t(
              "Keep all four corners in view. Use a clear photo without glare.",
              "चारों कोने दिखने चाहिए। बिना चमक वाली साफ़ फ़ोटो लें।",
            )}
          </p>
          <div className="actions">
            <button className="btn primary" onClick={() => camera.current?.click()}>
              <Camera />
              {t("Take photo", "फ़ोटो लें")}
            </button>
            <button className="btn outline" onClick={() => picker.current?.click()}>
              <Upload />
              {t("Choose file", "फ़ाइल चुनें")}
            </button>
          </div>
          <input
            hidden
            type="file"
            accept="image/*"
            capture="environment"
            ref={camera}
            onChange={choosePhoto}
          />
          <input hidden type="file" accept="image/*" ref={picker} onChange={choosePhoto} />
        </Modal>
      )}
    </div>
  );
}
