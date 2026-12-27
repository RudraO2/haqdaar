import type { CaseFacts, Lang, Money, Route } from "@/lib/types";
import { DEDUCTION_REMOVED_ON, HIT_AND_RUN_AMOUNT, NO_FAULT_AMOUNT } from "./scheme";
import { rupees, t } from "./text";

/** Rupees the law fixes for this case, or undefined while the route or injury is not known. */
export function computePayable(route: Route, facts: CaseFacts, lang: Lang): Money | undefined {
  const { severity } = facts;
  if (!severity || route === "unknown") return undefined;
  const death = severity === "death";

  if (route === "hit_and_run") {
    const gross = HIT_AND_RUN_AMOUNT[severity];
    const what = death
      ? t(lang, `${rupees(gross)} is fixed by law for a death in a hit-and-run accident.`, `हिट एंड रन में मृत्यु के लिए कानून में ${rupees(gross)} तय है।`)
      : t(lang, `${rupees(gross)} is fixed by law for a grievous injury in a hit-and-run accident.`, `हिट एंड रन में गंभीर चोट के लिए कानून में ${rupees(gross)} तय है।`);
    const oldAccident = facts.accidentDate !== undefined && facts.accidentDate < DEDUCTION_REMOVED_ON;
    const deduction = oldAccident
      ? t(
          lang,
          "The rule that deducted cashless treatment cost was removed on 2 March 2026. This accident is older, so confirm with the office that nothing is deducted.",
          "कैशलेस इलाज का खर्च काटने वाला नियम 2 मार्च 2026 को हटा दिया गया। यह दुर्घटना उससे पहले की है, इसलिए कार्यालय से पुष्टि करें कि कुछ नहीं कटेगा।",
        )
      : t(
          lang,
          "Nothing is deducted for treatment. That old deduction was removed on 2 March 2026.",
          "इलाज के खर्च की कोई कटौती नहीं होगी। वह पुरानी कटौती 2 मार्च 2026 से हटा दी गई है।",
        );
    return { gross, deduction: 0, net: gross, explanation: `${what} ${deduction}` };
  }

  const gross = NO_FAULT_AMOUNT[severity];
  return {
    gross,
    deduction: 0,
    net: gross,
    explanation: t(
      lang,
      `${rupees(gross)} is the fixed no-fault amount under section 164, payable by the owner or insurer without proving fault. The tribunal can decide a different amount in a section 166 petition, based on bills, income and injury. Confirm with a lawyer before accepting one, because it may close the other.`,
      `${rupees(gross)} धारा 164 के तहत तय राशि है, जो गाड़ी का मालिक या बीमा कंपनी गलती साबित किए बिना देती है। धारा 166 की याचिका में अधिकरण बिल, आमदनी और चोट देखकर अलग राशि तय कर सकता है। एक को स्वीकार करने से पहले वकील से पुष्टि करें, क्योंकि इससे दूसरा रास्ता बंद हो सकता है।`,
    ),
  };
}
