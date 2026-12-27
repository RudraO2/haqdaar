import { Activity, Check, ChevronDown, CircleAlert, LoaderCircle } from "lucide-react";
import type { Step } from "@/lib/client/agent";
import { localise } from "@/lib/client/i18n";
import { useLocale } from "./shared";

export function Trace({ steps, busy }: { steps: Step[]; busy: boolean }) {
  const { t, lang } = useLocale();
  if (!steps.length && !busy) return null;
  const failed = steps.filter((step) => step.status === "failed").length;
  const status = busy
    ? steps.length || "…"
    : failed
      ? t(failed + " failed", failed + " असफल")
      : t(steps.length + " done", steps.length + " पूरे");
  const savedReading = steps.some(
    (step) =>
      step.detail?.includes("saved sample reading") || step.detail?.includes("सहेजी गई नमूना जानकारी"),
  );
  return (
    <details className="trace" open={busy || !!failed || savedReading}>
      <summary>
        <Activity />
        {t("Agent activity", "सहायक की गतिविधि")}{" "}
        <span className={failed ? "danger" : ""}>{status}</span>
        <ChevronDown className="chevron" />
      </summary>
      <ol aria-live="polite" aria-relevant="additions text">
        {!steps.length && (
          <li>
            <LoaderCircle className="spin" />
            {t("Working on your case…", "आपके केस पर काम हो रहा है…")}
          </li>
        )}
        {steps.map(({ tool, label, status, detail, id }) => (
          <li key={id} className={status}>
            {status === "running" ? (
              <LoaderCircle className="spin" />
            ) : status === "done" ? (
              <Check />
            ) : (
              <CircleAlert />
            )}
            <div>
              <strong>{localise(lang, label)}</strong>
              <small>
                {tool} ·{" "}
                {status === "done"
                  ? t("Done", "पूरा हुआ")
                  : status === "failed"
                    ? t("Failed", "असफल")
                    : t("Running", "जारी है")}
              </small>
              {detail && <p>{localise(lang, detail)}</p>}
            </div>
          </li>
        ))}
      </ol>
    </details>
  );
}
