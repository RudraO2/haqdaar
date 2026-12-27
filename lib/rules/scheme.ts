import type { Severity } from "@/lib/types";

/**
 * Every legal number the product uses lives here, with its source.
 * Checked on 27 Dec 2026 against the gazettes named below.
 * `verified: false` means wording shown to a family must say
 * "confirm with the office".
 */
export interface LegalBasis {
  text: string;
  url: string;
  verified: boolean;
}

export const BASIS = {
  hitAndRun: {
    text: "Hit and Run Motor Accidents Scheme 2022, as amended by G.S.R. 153(E) of 2 March 2026",
    url: "https://morth.gov.in/backend/documents/uploaded/1775644469_VjM3VV638p.pdf",
    verified: true,
  },
  hitAndRunAmount: {
    text: "Section 161(2), Motor Vehicles Act 1988",
    url: "https://egazette.gov.in/WriteReadData/2019/210413.pdf",
    verified: true,
  },
  enquiry: {
    text: "Hit and Run Scheme 2022, para 21: report within 1 month of the application",
    url: "https://static.pib.gov.in/WriteReadData/specificdocs/documents/2022/feb/doc202222720301.pdf",
    verified: true,
  },
  sanction: {
    text: "Hit and Run Scheme as amended on 2 March 2026: sanction within 15 days of the report, as far as possible",
    url: "https://morth.gov.in/backend/documents/uploaded/1775644469_VjM3VV638p.pdf",
    verified: true,
  },
  payment: {
    text: "Hit and Run Scheme 2022, para 23(4): payment within 15 days of the sanction order, up to 30 days more with recorded reasons",
    url: "https://static.pib.gov.in/WriteReadData/specificdocs/documents/2022/feb/doc202222720301.pdf",
    verified: true,
  },
  refund: {
    text: "Section 163(1), Motor Vehicles Act 1988, and Form IV",
    url: "https://static.pib.gov.in/WriteReadData/specificdocs/documents/2022/feb/doc202222720301.pdf",
    verified: true,
  },
  rahat: {
    text: "PM RAHAT cashless treatment scheme (PIB release 2228172)",
    url: "https://pib.gov.in/PressReleasePage.aspx?PRID=2228172",
    verified: true,
  },
  noFault: {
    text: "Section 164, Motor Vehicles Act 1988",
    url: "https://egazette.gov.in/WriteReadData/2019/210413.pdf",
    verified: true,
  },
  tribunalLimit: {
    text: "Section 166(3), Motor Vehicles Act 1988, with the proviso in force since 15 August 2026",
    url: "https://egazette.gov.in/WriteReadData/2026/271642.pdf",
    verified: true,
  },
  firCopy: {
    text: "Section 173(2), Bharatiya Nagarik Suraksha Sanhita 2023 (PIB note on victim rights, July 2025)",
    url: "https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/jul/doc2025730595601.pdf",
    verified: true,
  },
  tribunalInterimOrder: {
    text: "Supreme Court interim order, Bhagirathi Dash v Union of India, 4 November 2025",
    url: "https://www.livelaw.in/top-stories/no-motor-accident-claim-should-be-dismissed-as-time-barred-supreme-court-interim-order-s1663-mv-act-309095",
    verified: true,
  },
} satisfies Record<string, LegalBasis>;

/** Fixed amounts in rupees. */
export const HIT_AND_RUN_AMOUNT: Record<Severity, number> = { death: 200_000, grievous: 50_000 };
export const NO_FAULT_AMOUNT: Record<Severity, number> = { death: 500_000, grievous: 250_000 };

/** From this date the scheme no longer deducts cashless treatment cost. */
export const DEDUCTION_REMOVED_ON = "2026-03-02";

export const RAHAT = { cap: 150_000, days: 7, admitWithinHours: 24 } as const;

/** Time each office gets on the hit-and-run route. */
export const OFFICE_TIME = {
  enquiryMonths: 1,
  sanctionDays: 15,
  paymentDays: 15,
  paymentExtensionDays: 30,
} as const;

/** The family's own time limit for a tribunal petition. */
export const TRIBUNAL_LIMIT = { months: 6, extraMonthsWithCause: 12 } as const;

/** Our own reminder after a tribunal petition. Not a legal deadline. */
export const TRIBUNAL_FOLLOW_UP_DAYS = 30;

export const GI_COUNCIL = {
  email: "hitandrunschemeclaims@gicouncil.in",
  phone: "+91-7700959078",
} as const;
