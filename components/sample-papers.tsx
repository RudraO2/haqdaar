import Image from "next/image";
import { Check, ChevronRight } from "lucide-react";
import { useState } from "react";
import type { Sample } from "@/lib/client/agent";
import type { CaseFile, DocType } from "@/lib/types";
import { docName } from "@/lib/rules/text";
import { Modal, useLocale, type Translate } from "./shared";

export function sampleTitle(sample: Sample, t: Translate) {
  switch (sample.id) {
    case "hit-and-run-death":
      return t("Fatal hit-and-run", "हिट एंड रन में मृत्यु");
    case "injury-known-vehicle":
      return t("Car identified", "कार की पहचान हुई");
    case "just-now-hindi":
      return t("In hospital · हिन्दी", "अस्पताल में भर्ती");
    default:
      return sample.title;
  }
}

export function SamplePapers({
  sample,
  file,
  busy,
  add,
}: {
  sample: Sample;
  file: CaseFile;
  busy: boolean;
  add: (source: string, hint?: DocType) => void;
}) {
  const { t, lang } = useLocale();
  const [all, showAll] = useState(false);
  if (!sample.documents.length) return null;

  const have = (doc: Sample["documents"][number]) =>
    file.documents.some((item) => item.fileName === doc.file.split("/").pop());
  const later = sample.later ?? [];
  const original = sample.documents.filter(
    (doc) => !later.some((item) => item.hint === doc.hint && have(item)),
  );
  const regular = original.filter((doc) => !have(doc));
  const remaining = regular.length ? regular : later.filter((doc) => !have(doc));
  const title = t("Sample documents", "उदाहरण के दस्तावेज़");
  function card(doc: Sample["documents"][number]) {
    const added = have(doc);
    const name =
      lang !== "en-IN" && doc.hint
        ? later.includes(doc) && doc.hint === "bank_passbook"
          ? t("Passbook with the right name", "सही नाम की पासबुक")
          : docName(doc.hint, lang)
        : doc.title;
    const path = doc.file.startsWith("/") ? doc.file : "/samples/" + doc.file;
    return (
      <button
        key={doc.file}
        disabled={busy || added}
        className={added ? "added" : ""}
        onClick={() => {
          showAll(false);
          add(doc.file, doc.hint);
        }}
      >
        <Image unoptimized width={31} height={39} src={path} alt="" />
        <span>{name}</span>
        {added && <Check />}
      </button>
    );
  }
  return (
    <div className="sample-docs">
      {remaining.length > 0 ? (
        <div key={remaining[0].file}>{remaining.map(card)}</div>
      ) : (
        <span>
          <Check />
          {t("All sample papers added", "सभी कागज़ जोड़ दिए गए")}
        </span>
      )}
      <button className="plain all-docs" onClick={() => showAll(true)}>
        {t("View all", "सभी देखें")}
        <ChevronRight />
      </button>
      {all && (
        <Modal title={title} close={() => showAll(false)}>
          <p>
            {t(
              "Choose a paper to add it to the conversation.",
              "बातचीत में जोड़ने के लिए एक कागज़ चुनें।",
            )}
          </p>
          <div className="paper-grid">{original.map(card)}</div>
          {later.length > 0 && (
            <>
              <p>{t("Received later", "बाद में मिले कागज़")}</p>
              <div className="paper-grid">{later.map(card)}</div>
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
