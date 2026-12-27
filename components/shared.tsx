"use client";

import Link from "next/link";
import { createPortal } from "react-dom";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { CircleHelp, Languages, LoaderCircle, LockKeyhole, ShieldCheck, X } from "lucide-react";
import { loadLanguage } from "@/lib/client/i18n";
import { direction, htmlLang, isLang, LANGUAGES, type Lang } from "@/lib/languages";
import { t as say } from "@/lib/rules/text";

export type Translate = (en: string, hi: string) => string;
type Locale = { lang: Lang; setLang: (value: Lang) => void; t: Translate; ready: boolean; loading: boolean };
const Context = createContext<Locale | null>(null);
export function useLocale() {
  return useContext(Context)!;
}

export function Preferences({ children }: { children: ReactNode }) {
  const [lang, setLanguage] = useState<Lang>("en-IN");
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const wanted = useRef<Lang>("en-IN");
  async function setLang(value: Lang) {
    wanted.current = value;
    setLoading(true);
    // Without its labels the page stays usable: the conversation is still in the chosen language.
    await loadLanguage(value).catch(() => {});
    if (wanted.current !== value) return;
    setLoading(false);
    setLanguage(value);
    document.documentElement.lang = htmlLang(value);
    document.documentElement.dir = direction(value);
    try {
      localStorage.setItem("haqdaar.language", value);
    } catch {}
  }
  useEffect(() => {
    queueMicrotask(async () => {
      try {
        const saved = localStorage.getItem("haqdaar.language");
        if (isLang(saved) && saved !== "en-IN") await setLang(saved);
      } catch {}
      setReady(true);
    });
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
    }
  }, []);
  const t: Translate = (en, hi) => say(lang, en, hi);
  return <Context.Provider value={{ lang, t, setLang, ready, loading }}>{children}</Context.Provider>;
}

export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const { t } = useLocale();
  return createPortal(
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="modal-content">
        <div className="spread">
          <h2>{title}</h2>
          <button className="icon" aria-label={t("Close", "बंद करें")} onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>,
    document.body,
  );
}

export function Header({ busy = false, workspace = false }: { busy?: boolean; workspace?: boolean }) {
  const { t, lang, setLang, loading } = useLocale();
  const [help, showHelp] = useState(false);
  const title = t("How it works", "कैसे काम करता है");
  return (
    <header className="mast">
      <div className="wrap spread">
        <Link href="/" className="brand" aria-label={t("Haqdaar home", "हक़दार होम")}>
          <span aria-hidden="true" />
          Haqdaar
        </Link>
        <nav>
          {!workspace && (
            <button className="plain help" onClick={() => showHelp(true)} aria-label={title}>
              <CircleHelp />
              <span>{title}</span>
            </button>
          )}
          <label className="language">
            {loading ? <LoaderCircle className="spin" /> : <Languages />}
            <span className="sr-only">{t("Language", "भाषा")}</span>
            <select value={lang} disabled={busy || loading} onChange={(e) => setLang(e.target.value as Lang)}>
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} lang={htmlLang(l.code)}>
                  {l.code === "en-IN" || l.code === lang ? l.name : `${l.name} · ${l.english}`}
                </option>
              ))}
            </select>
          </label>
        </nav>
        {help && (
          <Modal title={title} close={() => showHelp(false)}>
            <ol className="instructions">
              <li>
                {t(
                  "Tell Haqdaar about the accident in your own language. Speak or type, one answer at a time.",
                  "अपनी भाषा में हादसे के बारे में बताएं। एक बार में एक जवाब बोलें या लिखें।",
                )}
              </li>
              <li>
                {t(
                  "Add photos of the documents you have. Check what’s missing and correct any details before approving the drafts.",
                  "अपने दस्तावेज़ों की फ़ोटो जोड़ें। जो कमी हो उसे पूरा करें और मंज़ूरी से पहले मसौदे जाँचें।",
                )}
              </li>
              <li>
                {t(
                  "Print or share the papers and submit them yourself. Enter the submission date to track deadlines and prepare follow-up letters.",
                  "कागज़ प्रिंट या साझा करके खुद जमा करें। समय-सीमा और आगे के पत्रों के लिए जमा करने की तारीख दर्ज करें।",
                )}
              </li>
            </ol>
            <p>
              {t(
                "You can use 22 Indian languages and English. Labels in the newer languages are machine translated. The claim forms stay in English or Hindi, because offices ask for them that way.",
                "आप 22 भारतीय भाषाओं और अंग्रेज़ी में बात कर सकते हैं। नई भाषाओं के लेबल मशीन से अनुवादित हैं। दावे के फ़ॉर्म अंग्रेज़ी या हिन्दी में रहते हैं, क्योंकि कार्यालय उन्हें इसी तरह माँगते हैं।",
              )}
            </p>
            <p>
              {t(
                "The example shows the gross amount for a fatal hit-and-run where the vehicle could not be identified. Your route and amount depend on your case.",
                "उदाहरण में अज्ञात वाहन से हुई मौत के लिए कटौती से पहले की राशि है। आपके मामले के अनुसार प्रक्रिया और राशि बदल सकती है।",
              )}
            </p>
            <a
              className="plain"
              target="_blank"
              rel="noreferrer"
              href="https://www.pib.gov.in/PressReleaseIframePage.aspx?PRID=2220125&lang=2&reg=48"
            >
              {t("Read the government scheme", "सरकारी योजना पढ़ें")} ↗
            </a>
          </Modal>
        )}
      </div>
    </header>
  );
}

export function Footer({ children }: { children?: ReactNode }) {
  const { t } = useLocale();
  const [info, setInfo] = useState(false);
  return (
    <footer className="wrap spread">
      <span>
        <ShieldCheck />
        {t(
          "Not legal advice. Nothing is filed without your approval.",
          "यह कानूनी सलाह नहीं है। आपकी मंज़ूरी के बिना कुछ भी दाखिल नहीं होता।",
        )}
      </span>
      {children ?? (
        <button className="plain" onClick={() => setInfo(true)}>
          <LockKeyhole />
          {t("Your privacy", "आपकी गोपनीयता")}
        </button>
      )}
      {info && (
        <Modal title={t("Your privacy", "आपकी गोपनीयता")} close={() => setInfo(false)}>
          <p>
            {t(
              "Your case and unsent text are saved in this browser. Anyone who uses this browser can open them. On a shared phone, delete your case when you finish.",
              "आपका केस और बिना भेजा हुआ जवाब इस ब्राउज़र में सहेजे जाते हैं। इस ब्राउज़र का उपयोग करने वाला कोई भी इन्हें देख सकता है। साझा फ़ोन पर काम पूरा होने के बाद अपना केस मिटा दें।",
            )}
          </p>
          <p>
            {t(
              "When you use a feature, the service processes your case details, document photos, voice recordings or text for read-aloud. You decide what to submit to the authorities.",
              "सुविधा के अनुसार सेवा आपके केस का विवरण, फ़ोटो, आवाज़ या पढ़कर सुनाने वाला पाठ प्रोसेस करती है। अधिकारियों को क्या जमा करना है यह आप तय करते हैं।",
            )}
          </p>
        </Modal>
      )}
    </footer>
  );
}
