import type { CaseFacts, Lang, Route } from "@/lib/types";
import { helperIsWriting } from "./applicant";
import { addDays, addMonths, daysBetween, formatDate } from "./dates";
import { RAHAT, TRIBUNAL_LIMIT } from "./scheme";
import { rupees, t } from "./text";

export type CashlessStatus = "ask_now" | "too_late" | "window_closed" | "not_applicable" | "need_facts";

export interface RouteDecision {
  route: Route;
  reason: string;
  cashless: { status: CashlessStatus; advice: string; lastDay?: string };
  /** Set when a relative is helping an injured person, who must apply in their own name. */
  applicant?: string;
  /** What must be asked before the route is safe to rely on. */
  needs: (keyof CaseFacts)[];
  /** Tribunal route only. */
  fileBy?: string;
  lateFileBy?: string;
  timeNote?: string;
}

function cashless(facts: CaseFacts, now: string, lang: Lang): RouteDecision["cashless"] {
  if (facts.severity === "death") {
    return {
      status: "not_applicable",
      advice: t(lang, "Cashless treatment does not apply after a death.", "मृत्यु के बाद कैशलेस इलाज लागू नहीं होता।"),
    };
  }
  if (!facts.accidentDate) {
    return { status: "need_facts", advice: t(lang, "Ask when the accident happened.", "पूछें कि दुर्घटना कब हुई।") };
  }
  const lastDay = addDays(facts.accidentDate, RAHAT.days);
  if (daysBetween(now, lastDay) < 0) {
    return {
      status: "window_closed",
      lastDay,
      advice: t(
        lang,
        `The 7-day cashless treatment window closed on ${formatDate(lastDay, lang)}. Keep every bill.`,
        `7 दिन की कैशलेस इलाज की अवधि ${formatDate(lastDay, lang)} को खत्म हो गई। हर बिल संभालकर रखें।`,
      ),
    };
  }
  if (!facts.hospitalised && (facts.hoursSinceAccident ?? 0) > RAHAT.admitWithinHours) {
    return {
      status: "too_late",
      lastDay,
      advice: t(
        lang,
        "More than 24 hours have passed without hospital admission. Earlier rules did not cover this. Go to hospital now and confirm PM RAHAT with the hospital desk or 112.",
        "बिना अस्पताल में भर्ती हुए 24 घंटे से ज़्यादा हो गए हैं। पुराने नियमों में यह शामिल नहीं था। अभी अस्पताल जाएँ और PM RAHAT के बारे में अस्पताल डेस्क या 112 से पुष्टि करें।",
      ),
    };
  }
  return {
    status: "ask_now",
    lastDay,
    advice: t(
      lang,
      `Ask the hospital desk for PM RAHAT cashless treatment today: up to ${rupees(RAHAT.cap)} for 7 days from the accident, until ${formatDate(lastDay, lang)}. The police must confirm the accident within 24 hours, or 48 hours if life is at risk. Call 112 for the nearest listed hospital.`,
      `आज ही अस्पताल डेस्क से PM RAHAT कैशलेस इलाज माँगें: दुर्घटना से 7 दिन तक, ${formatDate(lastDay, lang)} तक, ${rupees(RAHAT.cap)} तक का इलाज। पुलिस को 24 घंटे में (जान का खतरा हो तो 48 घंटे में) दुर्घटना की पुष्टि करनी होती है। नज़दीकी सूचीबद्ध अस्पताल के लिए 112 पर कॉल करें।`,
    ),
  };
}

export function decideRoute(facts: CaseFacts, now: string, lang: Lang): RouteDecision {
  const needs: (keyof CaseFacts)[] = [];
  if (facts.vehicleKnown === undefined) needs.push("vehicleKnown");
  if (!facts.severity) needs.push("severity");
  if (!facts.accidentDate) needs.push("accidentDate");

  const applicant = helperIsWriting(facts)
    ? t(
        lang,
        "The injured person applies in their own name, with their own ID and bank account. You can help with everything else.",
        "दावा घायल व्यक्ति के अपने नाम से होता है, उन्हीं के पहचान पत्र और बैंक खाते के साथ। बाकी सब में आप मदद कर सकते हैं।",
      )
    : undefined;
  const base = { cashless: cashless(facts, now, lang), applicant, needs };

  if (facts.vehicleKnown === undefined) {
    return {
      ...base,
      route: "unknown",
      reason: t(
        lang,
        "The route depends on one thing: whether the vehicle that hit them has been identified.",
        "रास्ता एक ही बात पर तय होता है: टक्कर मारने वाली गाड़ी की पहचान हुई है या नहीं।",
      ),
    };
  }

  if (!facts.vehicleKnown) {
    return {
      ...base,
      route: "hit_and_run",
      reason: t(
        lang,
        "The vehicle is not identified, so the claim goes to the Claims Enquiry Officer (SDO or Tehsildar) of the area where the accident happened.",
        "गाड़ी की पहचान नहीं हुई है, इसलिए दावा उस इलाके के दावा जाँच अधिकारी (एसडीओ या तहसीलदार) के पास जाता है जहाँ दुर्घटना हुई।",
      ),
    };
  }

  const decision: RouteDecision = {
    ...base,
    route: "mact",
    reason: t(
      lang,
      "The vehicle is identified, so the claim goes to the Motor Accident Claims Tribunal. The hit-and-run scheme does not apply.",
      "गाड़ी की पहचान हो गई है, इसलिए दावा मोटर दुर्घटना दावा अधिकरण (MACT) में जाता है। हिट एंड रन योजना लागू नहीं होती।",
    ),
  };
  if (!facts.accidentDate) return decision;

  const fileBy = addMonths(facts.accidentDate, TRIBUNAL_LIMIT.months);
  const lateFileBy = addMonths(facts.accidentDate, TRIBUNAL_LIMIT.months + TRIBUNAL_LIMIT.extraMonthsWithCause);
  const onTime = daysBetween(now, fileBy) >= 0;
  return {
    ...decision,
    fileBy,
    lateFileBy,
    timeNote: onTime
      ? t(
          lang,
          `File within 6 months of the accident, by ${formatDate(fileBy, lang)}. If you are late, file anyway and see a lawyer: up to 12 more months is allowed for good reason.`,
          `दुर्घटना के 6 महीने के अंदर, यानी ${formatDate(fileBy, lang)} तक याचिका दाखिल करें। देर हो जाए तो भी दाखिल करें और वकील से मिलें: ठोस कारण होने पर 12 महीने तक और मिल सकते हैं।`,
        )
      : t(
          lang,
          `The 6-month limit passed on ${formatDate(fileBy, lang)}. File anyway and see a lawyer: up to 12 more months (until ${formatDate(lateFileBy, lang)}) is allowed for good reason, and a Supreme Court interim order currently stops dismissal for delay.`,
          `6 महीने की सीमा ${formatDate(fileBy, lang)} को निकल गई। फिर भी दाखिल करें और वकील से मिलें: ठोस कारण होने पर 12 महीने तक और (${formatDate(lateFileBy, lang)} तक) मिल सकते हैं, और सुप्रीम कोर्ट का अंतरिम आदेश अभी देरी के कारण खारिज करने से रोकता है।`,
        ),
  };
}
