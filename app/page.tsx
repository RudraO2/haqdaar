"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, CalendarClock, FileCheck2, Mic, UsersRound } from "lucide-react";
import { Footer, Header, useLocale } from "@/components/shared";

export default function Home() {
  const { t, lang } = useLocale();
  const [resume, setResume] = useState(false);
  useEffect(() => {
    function check() {
      try {
        setResume(
          Boolean(localStorage.getItem("haqdaar.case") || localStorage.getItem("haqdaar.case.text")),
        );
      } catch {}
    }
    check();
    window.addEventListener("pageshow", check);
    return () => window.removeEventListener("pageshow", check);
  }, []);
  // Word order differs, so the amount sits wherever the translation puts it.
  const [before, after = ""] = t("The driver fled. The law still owes this family {0}.", "").split("{0}");
  const steps = [
    {
      Icon: Mic,
      name: t("Tell your story", "अपनी बात बताएं"),
      detail: t("Speak or type in your own language.", "अपनी भाषा में बोलें या लिखें।"),
    },
    {
      Icon: FileCheck2,
      name: t("Build your claim", "दावा तैयार करें"),
      detail: t("Add photos. Review ready-to-use forms.", "फ़ोटो जोड़ें और तैयार फ़ॉर्म जाँचें।"),
    },
    {
      Icon: CalendarClock,
      name: t("Track deadlines", "समय-सीमा देखें"),
      detail: t(
        "Get a follow-up letter if there’s a delay.",
        "देरी होने पर आगे की कार्रवाई का पत्र पाएं।",
      ),
    },
  ];
  return (
    <div className="landing">
      <Header />
      <main className="wrap">
        <section className="hero">
          <div className="story">
            <div className="eyebrow">
              {t("Road accident claims in India", "भारत में सड़क दुर्घटना मुआवज़ा")}
            </div>
            <h1>
              {lang === "en-IN" ? (
                <>
                  The driver fled.
                  <br />
                  The law still owes
                  <br />
                  this family{" "}
                </>
              ) : lang === "hi-IN" ? (
                <>
                  ड्राइवर भाग गया।
                  <br />
                  फिर भी इस परिवार का
                  <br />
                  कानूनी हक़ है{" "}
                </>
              ) : (
                before
              )}
              <span dir="ltr">
                ₹2,00,000
                <svg aria-hidden="true" viewBox="0 0 300 14" preserveAspectRatio="none">
                  <path fill="#ea692f" d="M1 11Q98 -6 285 5L299 9Q174 3 14 14Z" />
                </svg>
              </span>
              {lang === "en-IN" || lang === "hi-IN" ? "." : after}
            </h1>
            <p>
              {t(
                "Haqdaar helps families prepare compensation claims after a road accident, from the first question to the final paperwork.",
                "हक़दार सड़क हादसे के बाद मुआवज़े का दावा तैयार करने में परिवारों की मदद करता है, पहले सवाल से आख़िरी कागज़ तक।",
              )}
            </p>
            <div className="actions">
              <Link className="btn primary" href="/case" prefetch={false}>
                {resume ? t("Continue my case", "मेरा केस खोलें") : t("Start a case", "केस शुरू करें")}
                <ArrowRight />
              </Link>
              <Link className="btn outline" href="/case?sample=1" prefetch={false}>
                <UsersRound />
                {t("Try a sample family", "उदाहरण आज़माएं")}
              </Link>
            </div>
          </div>
          <figure>
            <Image
              src="/family.webp"
              width={1536}
              height={1024}
              loading="eager"
              unoptimized
              alt={t(
                "A mother and son watch a truck disappear down a village road.",
                "माँ और बेटा गाँव की सड़क पर दूर जाते ट्रक को देखते हुए।",
              )}
            />
            <figcaption>
              {t("A fatal hit-and-run · Vehicle unidentified", "हिट एंड रन में मृत्यु · वाहन अज्ञात")}
            </figcaption>
          </figure>
        </section>
        <ol className="process">
          {steps.map(({ Icon, name, detail }) => (
            <li key={name}>
              <span className="stamp">
                <Icon />
              </span>
              <div>
                <h2>{name}</h2>
                <p>{detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </main>
      <Footer />
    </div>
  );
}
