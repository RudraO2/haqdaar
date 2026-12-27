import { useState, type ReactNode } from "react";
import {
  CalendarClock,
  Check,
  ChevronDown,
  CircleAlert,
  CircleDashed,
  Download,
  FastForward,
  Files,
  FolderOpen,
  Landmark,
  NotebookPen,
  Paperclip,
  Route,
} from "lucide-react";
import type { CaseFile, DocType } from "@/lib/types";
import { commonWord } from "@/lib/rules/drafts";
import { docName, rupees } from "@/lib/rules/text";
import { howToGet, missingDocuments } from "@/lib/rules/checklist";
import { daysBetween, formatDate } from "@/lib/rules/dates";
import { calendar } from "@/lib/client/calendar";
import { fieldTitle } from "@/lib/client/presentation";
import { useLocale } from "./shared";
import { Drafts, type Send } from "./drafts";

function Section({
  icon,
  title,
  count,
  children,
  open = false,
}: {
  icon: ReactNode;
  title: string;
  count?: string | number;
  children: ReactNode;
  open?: boolean;
}) {
  return (
    <details className="file-section" open={open}>
      <summary>
        {icon}
        {title}
        {count !== undefined && <span>{count}</span>}
        <ChevronDown className="chevron" />
      </summary>
      <div>{children}</div>
    </details>
  );
}

function Deadlines({
  file,
  send,
  busy,
  sample,
}: {
  file: CaseFile;
  send: Send;
  busy: boolean;
  sample: boolean;
}) {
  const { t, lang } = useLocale();
  const [days, setDays] = useState("35");
  return (
    <>
      {file.clocks.map((clock) => {
        const n = daysBetween(file.now, clock.dueAt);
        const late = clock.status === "overdue";
        const countdown =
          clock.status === "met"
            ? t("Met", "पूरा हुआ")
            : late
              ? t(
                  Math.abs(n) + (n === -1 ? " day overdue" : " days overdue"),
                  Math.abs(n) + " दिन की देरी",
                )
              : n === 0
                ? t("Due today", "आज आख़िरी दिन")
                : t(n + (n === 1 ? " day left" : " days left"), n + " दिन बाकी");
        return (
          <div key={clock.id} className={"clock" + (late ? " overdue" : "")}>
            <strong>{clock.title}</strong>
            <p>{clock.owner}</p>
            <div className="spread">
              <b>{countdown}</b>
              <time dateTime={clock.dueAt}>{formatDate(clock.dueAt, lang)}</time>
            </div>
            <small>{clock.basis}</small>
            {late &&
              !sample &&
              file.submittedAt &&
              !file.drafts.some((d) => d.kind === "escalation" && !d.approved) && (
                <button
                  className="plain"
                  disabled={busy}
                  onClick={() =>
                    send({
                      type: "message",
                      text: t(
                        "Check the overdue deadline and draft a follow-up letter.",
                        "बीती समय-सीमा जाँचें और याद दिलाने का पत्र तैयार करें।",
                      ),
                    })
                  }
                >
                  {t("Prepare a follow-up letter", "याद दिलाने का पत्र बनाएं")}
                </button>
              )}
          </div>
        );
      })}
      {!file.clocks.length && (
        <p>
          {t(
            "Relevant dates will appear here as we learn about the accident and submission.",
            "हादसे और कागज़ जमा करने की जानकारी मिलने पर यहाँ ज़रूरी तारीखें दिखेंगी।",
          )}
        </p>
      )}
      {file.clocks.some((c) => c.status !== "met") && (
        <button className="plain" onClick={() => calendar(file)}>
          <Download />
          {t("Save to calendar (.ics)", "कैलेंडर में जोड़ें (.ics)")}
        </button>
      )}
      {sample && (
        <form
          className="demo-time"
          onSubmit={(e) => {
            e.preventDefault();
            send({ type: "fast_forward", days: Number(days) });
          }}
        >
          <strong>
            {t("Demo date", "उदाहरण की तारीख")} · {formatDate(file.now, lang)}
          </strong>
          <div className="actions">
            <input
              type="number"
              min="1"
              max="730"
              required
              value={days}
              onChange={(e) => setDays(e.target.value)}
              aria-label={t("Days to skip", "कितने दिन आगे बढ़ाएं")}
            />
            <button className="btn outline" disabled={busy}>
              <FastForward />
              {t("Fast-forward " + days + " days", days + " दिन आगे बढ़ाएं")}
            </button>
          </div>
        </form>
      )}
    </>
  );
}

export function FilePanel({
  file,
  send,
  busy,
  add,
  sample,
}: {
  file: CaseFile;
  send: Send;
  busy: boolean;
  add: (hint?: DocType) => void;
  sample: boolean;
}) {
  const { t, lang } = useLocale();
  const { money, documents, drafts, facts } = file;
  const missing = missingDocuments(file.route, facts, documents);
  const issues = file.issues.filter((issue) => !missing.some((type) => issue.id === "missing:" + type));
  const route =
    file.route === "hit_and_run"
      ? t("Hit-and-run", "हिट एंड रन")
      : file.route === "mact"
        ? t("Claims tribunal (MACT)", "दावा अधिकरण (MACT)")
        : t("To be determined", "अभी तय होना है");
  const details = [
    [t("Affected person", "पीड़ित"), facts.victimName],
    [t("Claimant", "दावेदार"), facts.claimantName],
    [t("Relationship", "रिश्ता"), facts.relation && commonWord(lang, facts.relation)],
    [t("Accident date", "हादसे की तारीख"), formatDate(facts.accidentDate, lang)],
    [t("Place", "स्थान"), [facts.accidentPlace, facts.district, facts.state].filter(Boolean).join(", ")],
    [t("FIR number", "एफआईआर नंबर"), facts.firNumber],
    [t("Vehicle number", "वाहन नंबर"), facts.vehicleNumber],
  ].filter(([, value]) => value);
  return (
    <aside className="file-panel">
      <div className="file-heading spread">
        <h2>
          <FolderOpen />
          {t("Case file", "केस फ़ाइल")}
        </h2>
        <small>#{file.id.toUpperCase()}</small>
      </div>
      <div className="overview">
        <div className="route">
          <Route />
          <span>
            {t("Claim route", "दावे का रास्ता")}
            <strong>{route}</strong>
          </span>
        </div>
        {money ? (
          <>
            <dl className="money">
              <div>
                <dt>{t("Gross", "कुल")}</dt>
                <dd>{rupees(money.gross)}</dd>
              </div>
              <div>
                <dt>{t("Deduction", "कटौती")}</dt>
                <dd>{rupees(money.deduction)}</dd>
              </div>
              <div>
                <dt>{t("Net amount", "शुद्ध राशि")}</dt>
                <dd>{rupees(money.net)}</dd>
              </div>
            </dl>
            <details className="explain">
              <summary>{t("How this is calculated", "राशि कैसे तय हुई")}</summary>
              <p>{money.explanation}</p>
            </details>
          </>
        ) : (
          <p>
            {t(
              "The claim amount depends on the type of accident and injury.",
              "दावे की राशि हादसे और चोट के प्रकार पर निर्भर है।",
            )}
          </p>
        )}
      </div>
      {details.length > 0 && (
        <Section icon={<Landmark />} title={t("Case details", "केस का विवरण")}>
          <dl className="facts">
            {details.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <p>
            {t(
              "Tell Haqdaar in the conversation if anything needs correcting.",
              "कुछ ग़लत हो तो बातचीत में हक़दार को बताएं।",
            )}
          </p>
        </Section>
      )}
      <Section
        icon={<Files />}
        title={t("Documents", "दस्तावेज़")}
        count={
          missing.length ? t(missing.length + " missing", missing.length + " बाकी") : documents.length
        }
        open={!drafts.length}
      >
        {!documents.length && !missing.length && (
          <p>
            {t(
              "Add any papers you have. We’ll check what’s missing.",
              "जो कागज़ हैं उन्हें जोड़ें। हम बताएंगे कि क्या बाकी है।",
            )}
          </p>
        )}
        {documents.map((doc) => (
          <details key={doc.id} className="paper-row">
            <summary>
              <Check />
              {docName(doc.type, lang)}
              <ChevronDown className="chevron" />
            </summary>
            <small>{doc.fileName}</small>
            <dl className="facts">
              {Object.entries(doc.fields).map(([key, val]) => (
                <div key={key}>
                  <dt>{fieldTitle(key, lang)}</dt>
                  <dd dir="auto">{commonWord(lang, val)}</dd>
                </div>
              ))}
            </dl>
          </details>
        ))}
        {missing.map((type) => (
          <details key={type} className="paper-row">
            <summary>
              <CircleDashed />
              {docName(type, lang)}
              <span className="sr-only">{t("Missing", "बाकी है")}</span>
              <ChevronDown className="chevron" />
            </summary>
            <p>{howToGet(type, lang)}</p>
            <button className="plain" disabled={busy} onClick={() => add(type)}>
              <Paperclip />
              {t("Add photo", "फ़ोटो जोड़ें")}
            </button>
          </details>
        ))}
        <button className="plain" disabled={busy} onClick={() => add()}>
          <Paperclip />
          {t("Add document", "दस्तावेज़ जोड़ें")}
        </button>
      </Section>
      {issues.length > 0 && (
        <Section
          icon={<CircleAlert />}
          title={t("Things to fix", "सुधार की ज़रूरत")}
          count={issues.length}
          open={issues.some((i) => i.severity === "blocker")}
        >
          {issues.map((issue) => (
            <div className="issue" key={issue.id}>
              <strong>{issue.title}</strong>
              <p>{issue.fix}</p>
            </div>
          ))}
        </Section>
      )}
      <Section
        icon={<NotebookPen />}
        title={t("Drafts & approval", "मसौदे और मंज़ूरी")}
        count={drafts.length}
        open={drafts.length > 0}
      >
        {drafts.length ? (
          <Drafts file={file} send={send} busy={busy} />
        ) : (
          <p>
            {t(
              "When the papers are ready, you can check and approve them here.",
              "कागज़ तैयार होने पर आप यहाँ उन्हें जाँचकर मंज़ूरी दे सकते हैं।",
            )}
          </p>
        )}
      </Section>
      <Section
        icon={<CalendarClock />}
        title={t("Deadlines", "समय-सीमा")}
        count={file.clocks.length}
        open={file.clocks.length > 0 || !!file.submittedAt}
      >
        <Deadlines file={file} send={send} busy={busy} sample={sample} />
      </Section>
    </aside>
  );
}
