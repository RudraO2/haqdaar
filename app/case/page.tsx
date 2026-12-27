"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { Footer, Header, useLocale } from "@/components/shared";
import { Workspace } from "@/components/workspace";
import { getSamples, indiaToday, type Sample } from "@/lib/client/agent";
import { emptyCase, type CaseFile, type Lang } from "@/lib/types";
import "./workspace.css";

function openCase(key: string, lang: Lang, sample: boolean) {
  const fresh = emptyCase(lang);
  fresh.now = indiaToday();
  let file: CaseFile = fresh,
    text = "",
    storageError = false;
  try {
    text = localStorage.getItem(key + ".text") ?? "";
    const raw = localStorage.getItem(key);
    if (raw) {
      file = JSON.parse(raw);
      if (!file.id || !Array.isArray(file.history)) throw new Error();
      if (!sample) file.now = fresh.now;
    }
  } catch {
    storageError = true;
    file = fresh;
  }
  return { file, text, storageError };
}

function LoadCase() {
  const { lang, ready, t } = useLocale();
  const params = useSearchParams();
  const sample = params.get("sample");
  const [data, setData] = useState<
    ReturnType<typeof openCase> & { samples: Sample[]; key: string; chosen?: Sample }
  >();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    async function load() {
      try {
        const samples = sample ? await getSamples(controller.signal) : [];
        const chosen = samples.find((item) => item.id === sample) ?? samples[0];
        const key = chosen ? "haqdaar.sample." + chosen.id : "haqdaar.case";
        if (!controller.signal.aborted)
          setData({ ...openCase(key, lang, !!chosen), samples, chosen, key });
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
    // A language change must not reset the running workspace.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, sample, retry]);
  if (data)
    return (
      <Workspace
        key={data.key}
        storageKey={data.key}
        initial={data.file}
        initialText={data.text}
        storageError={data.storageError}
        samples={data.samples}
        sample={data.chosen}
      />
    );
  return (
    <div className="case-shell">
      <Header workspace />
      <main className="load-case wrap" role="status">
        {failed ? (
          <>
            <p>
              {t(
                "The sample family couldn’t load. Check your connection and try again.",
                "उदाहरण नहीं खुला। इंटरनेट जाँचें और फिर कोशिश करें।",
              )}
            </p>
            <button
              className="btn outline"
              onClick={() => {
                setFailed(false);
                setRetry((n) => n + 1);
              }}
            >
              <RefreshCw />
              {t("Retry", "फिर कोशिश करें")}
            </button>
          </>
        ) : (
          t("Opening your case…", "केस खुल रहा है…")
        )}
      </main>
      <Footer />
    </div>
  );
}

export default function CasePage() {
  return (
    <Suspense
      fallback={
        <div className="load-case">
          <span className="brandmark" />
        </div>
      }
    >
      <LoadCase />
    </Suspense>
  );
}
