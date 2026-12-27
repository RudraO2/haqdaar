import { howToGet, missingDocuments } from "@/lib/rules/checklist";
import { isOfficeClock } from "@/lib/rules/clocks";
import { daysBetween, formatDate } from "@/lib/rules/dates";
import { findNameConflicts } from "@/lib/rules/names";
import { decideRoute } from "@/lib/rules/route";
import { docName, rupees, t } from "@/lib/rules/text";
import type { Session } from "./session";

/** The reply when no model answers, or when the model's reply fails the guard. */
export function plainReply(s: Session): string {
  const { case: c, event, upload } = s;
  const { language: lang } = c;
  const lines: string[] = [];
  const missing = missingDocuments(c.route, c.facts, c.documents);
  const conflicts = findNameConflicts(c.facts, c.documents);
  const overdue = c.clocks.filter((k) => k.status === "overdue");
  const waiting = c.drafts.filter((d) => !d.approved);

  if (upload?.state === "failed") {
    return t(
      lang,
      "I could not read that photo. Please take it again in daylight, with the paper flat and all four corners visible.",
      "मैं यह फोटो नहीं पढ़ पाया। कृपया दिन की रोशनी में, कागज़ को सीधा रखकर, चारों कोने दिखाते हुए दोबारा फोटो लें।",
    );
  }

  if (event.type === "approve") {
    return t(
      lang,
      "Approved. Print the papers, sign them and hand them in yourself. Ask for a dated receipt, then tell me the date and I will start the clocks.",
      "मंज़ूरी मिल गई। कागज़ प्रिंट करें, साइन करें और खुद जमा करें। तारीख वाली रसीद लें, फिर मुझे तारीख बताएँ और मैं समय गिनना शुरू करूँगा।",
    );
  }

  if (event.type === "mark_submitted" || event.type === "fast_forward") {
    for (const clock of overdue) {
      if (!isOfficeClock(clock.id)) {
        lines.push(t(lang, `Reminder: ${clock.title}.`, `याद दिलाना: ${clock.title}।`));
        continue;
      }
      const late = daysBetween(clock.dueAt, c.now);
      lines.push(
        t(
          lang,
          `${clock.title} was due on ${formatDate(clock.dueAt, lang)}. It is ${late} days late.`,
          `${clock.title} ${formatDate(clock.dueAt, lang)} तक होना था। इसमें ${late} दिन की देरी है।`,
        ),
      );
    }
    if (waiting.some((d) => d.kind === "escalation")) {
      lines.push(t(lang, "I have written a letter. Please read it and approve it, then send it yourself.", "मैंने पत्र लिख दिया है। कृपया पढ़कर मंज़ूरी दें, फिर खुद भेजें।"));
    }
    const next = c.clocks.find((k) => k.status === "running");
    if (!overdue.length && next) {
      lines.push(
        t(
          lang,
          `The clock is running. Next: ${next.title}, by ${formatDate(next.dueAt, lang)}. ${next.owner} has to act.`,
          `समय गिना जा रहा है। अगला चरण: ${next.title}, ${formatDate(next.dueAt, lang)} तक। ज़िम्मेदारी: ${next.owner}।`,
        ),
      );
    }
    return lines.join(" ") || t(lang, "I have updated the date.", "मैंने तारीख बदल दी है।");
  }

  const decision = decideRoute(c.facts, c.now, lang);
  if (c.route === "unknown") {
    if (decision.cashless.status === "ask_now") lines.push(decision.cashless.advice);
    lines.push(
      decision.needs.includes("vehicleKnown")
        ? t(lang, "Did anyone note the vehicle number, or did the vehicle flee?", "क्या किसी ने गाड़ी का नंबर देखा, या गाड़ी भाग गई?")
        : t(lang, "Please tell me what happened, when and where.", "कृपया बताएँ क्या हुआ, कब और कहाँ।"),
    );
    return lines.join(" ");
  }

  if (event.type === "message") {
    if (decision.cashless.status === "ask_now") lines.push(decision.cashless.advice);
    lines.push(decision.reason);
    if (c.money && c.route === "hit_and_run") lines.push(t(lang, `The amount fixed by law is ${rupees(c.money.net)}.`, `कानून में तय राशि ${rupees(c.money.net)} है।`));
    if (decision.applicant) lines.push(decision.applicant);
    if (decision.timeNote) lines.push(decision.timeNote);
    if (missing.length && !waiting.length) {
      lines.push(t(lang, `Start with this paper: ${docName(missing[0], lang)}.`, `पहले यह कागज़ लें: ${docName(missing[0], lang)}।`), howToGet(missing[0], lang, c.facts));
      return lines.join(" ");
    }
  }
  for (const x of conflicts) {
    lines.push(
      t(
        lang,
        `The name "${x.name}" does not match "${x.reference.name}" on the ID.`,
        `"${x.name}" नाम पहचान पत्र के "${x.reference.name}" से मेल नहीं खाता।`,
      ),
    );
  }
  if (missing.length) {
    lines.push(
      t(lang, `Still needed: ${missing.map((m) => docName(m, lang)).join(", ")}.`, `अभी चाहिए: ${missing.map((m) => docName(m, lang)).join(", ")}।`),
      howToGet(missing[0], lang, c.facts),
    );
  }
  if (waiting.length) lines.push(t(lang, "The drafts are ready. Please read them and approve them.", "ड्राफ्ट तैयार हैं। कृपया पढ़कर मंज़ूरी दें।"));
  else if (!missing.length) lines.push(t(lang, "All papers are in.", "सभी कागज़ मिल गए।"));
  return lines.join(" ");
}
