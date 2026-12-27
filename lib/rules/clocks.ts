import type { CaseFacts, Clock, Lang, Route } from "@/lib/types";
import { addDays, addMonths, daysBetween } from "./dates";
import { BASIS, OFFICE_TIME, RAHAT, TRIBUNAL_FOLLOW_UP_DAYS, TRIBUNAL_LIMIT } from "./scheme";
import { t } from "./text";

/** Order matters: each office's time starts only when the step before it is finished. */
const CHAIN = ["enquiry", "sanction", "payment"] as const;
type ChainId = (typeof CHAIN)[number];

const isChain = (id: string): id is ChainId => (CHAIN as readonly string[]).includes(id);

/** True when an office has a legal time limit here. The other clocks are the family's own dates. */
export const isOfficeClock = isChain;

function dueFrom(id: ChainId, start: string): string {
  if (id === "enquiry") return addMonths(start, OFFICE_TIME.enquiryMonths);
  return addDays(start, id === "sanction" ? OFFICE_TIME.sanctionDays : OFFICE_TIME.paymentDays);
}

/** Clocks that run before anything is submitted: the family's own time limits. */
export function familyClocks(route: Route, facts: CaseFacts, now: string, lang: Lang): Clock[] {
  const clocks: Clock[] = [];
  if (!facts.accidentDate) return clocks;
  const cashlessEnds = addDays(facts.accidentDate, RAHAT.days);
  if (facts.severity !== "death" && daysBetween(now, cashlessEnds) >= 0) {
    clocks.push({
      id: "cashless",
      title: t(lang, "Cashless treatment window ends", "कैशलेस इलाज की अवधि खत्म"),
      owner: t(lang, "Hospital and police", "अस्पताल और पुलिस"),
      dueAt: cashlessEnds,
      status: "running",
      basis: BASIS.rahat.text,
    });
  }
  if (route === "mact") {
    clocks.push({
      id: "file_petition",
      title: t(lang, "File the claim petition", "दावा याचिका दाखिल करें"),
      owner: t(lang, "You (the family)", "आप (परिवार)"),
      dueAt: addMonths(facts.accidentDate, TRIBUNAL_LIMIT.months),
      status: "running",
      basis: BASIS.tribunalLimit.text,
    });
  }
  return clocks;
}

/** Clocks that start on the day the family says the claim was handed in. */
export function officeClocks(route: Route, submittedAt: string, lang: Lang): Clock[] {
  if (route === "mact") {
    return [
      {
        id: "tribunal_follow_up",
        title: t(lang, "Ask for the case number and next hearing date", "केस नंबर और अगली तारीख पूछें"),
        owner: t(lang, "You (the family)", "आप (परिवार)"),
        dueAt: addDays(submittedAt, TRIBUNAL_FOLLOW_UP_DAYS),
        status: "running",
        basis: t(lang, "Reminder set by Haqdaar. This is not a legal deadline.", "हक़दार की याद दिलाने वाली तारीख। यह कानूनी समय सीमा नहीं है।"),
      },
    ];
  }
  if (route !== "hit_and_run") return [];
  const enquiry = dueFrom("enquiry", submittedAt);
  const sanction = dueFrom("sanction", enquiry);
  return [
    {
      id: "enquiry",
      title: t(lang, "Enquiry report", "जाँच रिपोर्ट"),
      owner: t(lang, "Claims Enquiry Officer (SDO or Tehsildar)", "दावा जाँच अधिकारी (एसडीओ या तहसीलदार)"),
      dueAt: enquiry,
      status: "running",
      basis: BASIS.enquiry.text,
    },
    {
      id: "sanction",
      title: t(lang, "Sanction order", "मंज़ूरी का आदेश"),
      owner: t(lang, "Claims Settlement Commissioner", "दावा निपटान आयुक्त"),
      dueAt: sanction,
      status: "running",
      basis: BASIS.sanction.text,
    },
    {
      id: "payment",
      title: t(lang, "Payment to the bank account", "बैंक खाते में भुगतान"),
      owner: t(lang, "GI Council", "जीआई काउंसिल"),
      dueAt: dueFrom("payment", sanction),
      status: "running",
      basis: BASIS.payment.text,
    },
  ];
}

/**
 * Re-reads every clock against today's date. In the office chain only the
 * first unfinished step can be overdue. The steps after it have not legally
 * started, so their dates move with the delay.
 */
export function checkClocks(clocks: Clock[], now: string): Clock[] {
  let delayedFrom: string | undefined;
  return clocks
    .filter((c) => c.id !== "cashless" || daysBetween(now, c.dueAt) >= 0)
    .map((clock) => {
      if (clock.status === "met") return clock;
      if (isChain(clock.id) && delayedFrom) {
        const dueAt = dueFrom(clock.id, delayedFrom);
        delayedFrom = dueAt;
        return { ...clock, dueAt, status: "running" as const };
      }
      const overdue = daysBetween(clock.dueAt, now) > 0;
      if (overdue && isChain(clock.id)) delayedFrom = now;
      return { ...clock, status: overdue ? ("overdue" as const) : ("running" as const) };
    });
}

/** The family reports that a step is finished. Later steps restart from that date. */
export function finishClock(clocks: Clock[], id: string, date: string): Clock[] {
  let start: string | undefined;
  return clocks.map((clock) => {
    if (clock.id === id) {
      start = isChain(id) ? date : undefined;
      return { ...clock, status: "met" as const };
    }
    if (!start || !isChain(clock.id) || clock.status === "met") return clock;
    const dueAt = dueFrom(clock.id, start);
    start = dueAt;
    return { ...clock, dueAt, status: "running" as const };
  });
}
