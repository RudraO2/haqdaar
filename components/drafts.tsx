import { useState } from "react";
import { Check, ChevronRight, Copy, FileCheck2, FileText, Printer, Share2 } from "lucide-react";
import type { CaseFile, ClientEvent, GeneratedDoc } from "@/lib/types";
import { workingLang } from "@/lib/languages";
import { formatDate } from "@/lib/rules/dates";
import { draftSummary } from "@/lib/rules/summary";
import { Modal, useLocale } from "./shared";

export type Send = (event: ClientEvent) => void;

function Preview({
  file,
  docs,
  close,
  approve,
  busy,
}: {
  file: CaseFile;
  docs: GeneratedDoc[];
  close: () => void;
  approve: (ids: string[]) => void;
  busy: boolean;
}) {
  const { t, lang } = useLocale();
  const [message, setMessage] = useState("");
  const [checked, setChecked] = useState(false);
  const pending = docs.filter((doc) => !doc.approved);
  const draft = t("Draft · Not approved", "मसौदा · मंज़ूरी बाकी");
  const text = docs
    .map((doc) => (doc.approved ? "" : draft + "\n") + doc.title + "\n\n" + doc.body)
    .join("\n\n");
  const title = docs.length === 1 ? docs[0].title : t("Claim pack", "दावे के कागज़");
  async function exportText(share: boolean) {
    try {
      if (share && navigator.share) {
        await navigator.share({ title, text });
        setMessage(t("Shared", "साझा किया"));
      } else {
        await navigator.clipboard.writeText(text);
        setMessage(
          share
            ? t(
                "Sharing unavailable. Copied for you to paste.",
                "साझा करने की सुविधा नहीं है। पाठ कॉपी किया गया।",
              )
            : t("Copied", "कॉपी किया"),
        );
      }
    } catch (error) {
      if ((error as Error).name !== "AbortError")
        setMessage(t("Select the text below and copy it manually.", "नीचे का पाठ चुनकर कॉपी करें।"));
    }
  }
  return (
    <Modal title={title} close={close}>
      <div className="actions exports">
        <button className="plain" onClick={() => window.print()}>
          <Printer />
          {t("Print / Save PDF", "प्रिंट / PDF")}
        </button>
        <button className="plain" onClick={() => exportText(false)}>
          <Copy />
          {t("Copy", "कॉपी")}
        </button>
        <button className="plain" onClick={() => exportText(true)}>
          <Share2 />
          {t("Share", "साझा करें")}
        </button>
      </div>
      <div role="status">{message}</div>
      <div className="papers">
        {docs.map((doc) => (
          <article key={doc.id}>
            {!doc.approved && <strong className="danger">{draft}</strong>}
            <h3>{doc.title}</h3>
            <div className="in-short">
              <strong>{t("In short", "आसान शब्दों में")}</strong>
              <p>{draftSummary(doc, file, lang)}</p>
              {workingLang(lang) !== lang && (
                <small>{t("The paper below stays in English, because the office needs it that way.", "नीचे का कागज़ अंग्रेज़ी में है, क्योंकि कार्यालय को यही चाहिए।")}</small>
              )}
            </div>
            <div className="body-text" dir="auto" lang={file.language === "hi-IN" ? "hi" : "en"}>
              {doc.body}
            </div>
          </article>
        ))}
      </div>
      {pending.length > 0 && (
        <div className="approval">
          <label>
            <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
            {t(
              "I’ve checked the details and want to approve these papers.",
              "मैंने जानकारी जाँच ली है और इन कागज़ों को मंज़ूरी देना चाहता/चाहती हूँ।",
            )}
          </label>
          <button
            className="btn primary"
            disabled={!checked || busy}
            onClick={() => {
              approve(pending.map((doc) => doc.id));
              close();
            }}
          >
            <Check />
            {t("Approve", "मंज़ूरी दें")} ({pending.length})
          </button>
        </div>
      )}
    </Modal>
  );
}

export function Drafts({ file, send, busy }: { file: CaseFile; send: Send; busy: boolean }) {
  const { t, lang } = useLocale();
  const [preview, setPreview] = useState<GeneratedDoc[]>([]);
  const [date, setDate] = useState(file.now);
  const pack = file.drafts.filter((doc) => doc.kind !== "escalation" && !/^(request_|inform_)/.test(doc.id));
  const hasForm = pack.some((doc) => doc.kind === "claim_form");
  const approved = hasForm && pack.every((doc) => doc.approved);
  return (
    <>
      {file.drafts.map((doc) => (
        <button
          key={doc.id}
          className={"file-row" + (doc.kind === "escalation" && !doc.approved ? " escalation" : "")}
          onClick={() => setPreview([doc])}
        >
          {doc.approved ? <FileCheck2 /> : <FileText />}
          <span>
            {doc.title}
            <small>{doc.approved ? t("Approved", "मंज़ूर") : t("Preview draft", "मसौदा देखें")}</small>
          </span>
          <ChevronRight />
        </button>
      ))}
      {hasForm && (
        <button className="btn outline full" onClick={() => setPreview(pack)}>
          {approved
            ? t("Open approved pack", "मंज़ूर कागज़ खोलें")
            : t("Review and approve pack", "कागज़ जाँचें और मंज़ूरी दें")}
        </button>
      )}
      {file.submittedAt ? (
        <p className="confirmed">
          <Check />
          {t("Submitted", "जमा किया")} · {formatDate(file.submittedAt, lang)}
        </p>
      ) : (
        approved && (
          <form
            className="submission"
            onSubmit={(e) => {
              e.preventDefault();
              send({ type: "mark_submitted", date });
            }}
          >
            <p>
              {t(
                "Submit the papers yourself. After you do, enter the date to start tracking deadlines.",
                "कागज़ खुद जमा करें। जमा करने के बाद समय-सीमा देखने के लिए तारीख भरें।",
              )}
            </p>
            <label>
              {t("Date submitted", "जमा करने की तारीख")}
              <input
                type="date"
                value={date}
                required
                min={file.facts.accidentDate}
                max={file.now}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <button className="btn primary full" disabled={busy}>
              {t("I submitted it", "मैंने जमा कर दिया")}
            </button>
          </form>
        )
      )}
      {preview.length > 0 && (
        <Preview
          file={file}
          docs={preview}
          close={() => setPreview([])}
          busy={busy}
          approve={(draftIds) => send({ type: "approve", draftIds })}
        />
      )}
    </>
  );
}
