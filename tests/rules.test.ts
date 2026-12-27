import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { CaseDocument, CaseFacts, CaseFile, DocType } from "@/lib/types";
import { emptyCase } from "@/lib/types";
import { dateIssues, doubtIssue, missingDocuments, nameIssues } from "@/lib/rules/checklist";
import { checkClocks, familyClocks, finishClock, officeClocks } from "@/lib/rules/clocks";
import { addMonths, parseDate } from "@/lib/rules/dates";
import { escalationLetter, formDrafts, nextEscalation, requestLetter } from "@/lib/rules/drafts";
import { maskAadhaar, maskAccount } from "@/lib/rules/mask";
import { computePayable } from "@/lib/rules/money";
import { isOnlyRelation, compareNames, findNameConflicts, usableDocuments } from "@/lib/rules/names";
import { decideRoute } from "@/lib/rules/route";

const doc = (type: DocType, fields: Record<string, string> = {}): CaseDocument => ({ id: type, type, fileName: `${type}.png`, fields, addedAt: "2026-12-27" });
const death: CaseFacts = { severity: "death", vehicleKnown: false, accidentDate: "2026-12-09", victimName: "Ramesh Kumar Meena", claimantName: "Sunita Devi", relation: "wife" };

describe("dates", () => {
  test("Indian formats read day first", () => {
    for (const text of ["2026-12-09", "09/12/2026", "9-12-26", "9 Dec 2026", "9th December, 2026", "December 9, 2026", "९ दिसंबर २०२६", "09.12.2026"]) {
      assert.equal(parseDate(text), "2026-12-09", text);
    }
  });
  test("impossible dates are refused", () => {
    assert.equal(parseDate("31/02/2026"), undefined);
    assert.equal(parseDate("someday"), undefined);
  });
  test("a month is a calendar month, cut at the last day", () => {
    assert.equal(addMonths("2026-12-27", 1), "2027-01-27");
    assert.equal(addMonths("2027-01-31", 1), "2027-02-28");
  });
});

describe("money", () => {
  test("hit and run pays the fixed amount with nothing deducted", () => {
    const paid = computePayable("hit_and_run", { ...death, treatmentCostPaidByScheme: 95_000 }, "en-IN");
    assert.deepEqual([paid?.gross, paid?.deduction, paid?.net], [200_000, 0, 200_000]);
    assert.equal(computePayable("hit_and_run", { severity: "grievous" }, "en-IN")?.net, 50_000);
  });
  test("an accident before the 2026 change is sent to the office to confirm", () => {
    assert.match(computePayable("hit_and_run", { ...death, accidentDate: "2026-02-10" }, "en-IN")!.explanation, /confirm with the office/);
  });
  test("tribunal route shows the section 164 amount", () => {
    assert.equal(computePayable("mact", { severity: "death" }, "en-IN")?.net, 500_000);
    assert.equal(computePayable("mact", { severity: "grievous" }, "en-IN")?.net, 250_000);
  });
  test("no amount before the route and injury are known", () => {
    assert.equal(computePayable("unknown", death, "en-IN"), undefined);
    assert.equal(computePayable("mact", {}, "en-IN"), undefined);
  });
});

describe("route", () => {
  test("the vehicle decides the route", () => {
    assert.equal(decideRoute(death, "2026-12-27", "en-IN").route, "hit_and_run");
    assert.equal(decideRoute({ ...death, vehicleKnown: true }, "2026-12-27", "en-IN").route, "mact");
    const open = decideRoute({ severity: "death" }, "2026-12-27", "en-IN");
    assert.equal(open.route, "unknown");
    assert.ok(open.needs.includes("vehicleKnown"));
  });
  test("tribunal time limit: 6 months, then up to 12 more with cause", () => {
    const facts: CaseFacts = { vehicleKnown: true, severity: "grievous", accidentDate: "2026-12-12" };
    const early = decideRoute(facts, "2026-12-27", "en-IN");
    assert.deepEqual([early.fileBy, early.lateFileBy], ["2027-06-12", "2028-06-12"]);
    assert.match(decideRoute(facts, "2027-07-01", "en-IN").timeNote!, /File anyway and see a lawyer/);
  });
  test("cashless treatment is offered only inside 7 days and never after a death", () => {
    const hurt: CaseFacts = { severity: "grievous", accidentDate: "2026-12-20", hospitalised: true };
    assert.equal(decideRoute(hurt, "2026-12-27", "en-IN").cashless.status, "ask_now");
    assert.equal(decideRoute(hurt, "2026-12-28", "en-IN").cashless.status, "window_closed");
    assert.equal(decideRoute(death, "2026-12-10", "en-IN").cashless.status, "not_applicable");
  });
});

describe("checklist", () => {
  test("hit and run follows the 2026 Form I, so no hospital bill is asked for", () => {
    assert.deepEqual(missingDocuments("hit_and_run", death, []), ["fir", "post_mortem", "death_certificate", "victim_id", "claimant_id", "bank_passbook"]);
    assert.deepEqual(missingDocuments("hit_and_run", death, [doc("fir"), doc("post_mortem"), doc("death_certificate"), doc("victim_id"), doc("claimant_id"), doc("bank_passbook")]), []);
  });
  test("a relative helping an injured person is not asked for their own ID or passbook", () => {
    const facts: CaseFacts = { severity: "grievous", vehicleKnown: false, relation: "brother", victimName: "Vikas Yadav", claimantName: "Ajay Yadav" };
    assert.deepEqual(missingDocuments("hit_and_run", facts, []), ["fir", "injury_report", "victim_id", "bank_passbook"]);
    const [issue] = nameIssues(facts, [doc("victim_id", { name: "Vikas Yadav" }), doc("bank_passbook", { accountHolder: "Ajay Yadav" })], "en-IN");
    assert.equal(issue.severity, "blocker");
    assert.match(formDrafts({ ...emptyCase("en-IN"), route: "hit_and_run", facts, documents: [doc("fir")] })[0].body, /^FORM I[\s\S]*I, Vikas Yadav/);
  });
  test("an injured person who claims alone needs one ID", () => {
    assert.ok(!missingDocuments("mact", { severity: "grievous", relation: "self" }, []).includes("claimant_id"));
  });
});

describe("names", () => {
  const cases: [string, string, string][] = [
    ["Sunita Devi", "Sunita Meena", "mismatch"],
    ["Mohd Imran Ansari", "Mohammad Imran Ansari", "match"],
    ["Mohd Imran Ansari", "Imran Ansari", "partial"],
    ["Smt. Sunita Devi W/o Ramesh Kumar", "SUNITA DEVI", "match"],
    ["Sunita Meena", "Suneeta Mina", "spelling"],
    ["सुनीता देवी", "Sunita Devi", "match"],
    ["रमेश कुमार मीणा", "Ramesh Kumar Meena", "spelling"],
    ["Meena Ramesh Kumar", "Ramesh Kumar Meena", "match"],
    ["Ramesh Kumar", "Suresh Kumar", "mismatch"],
    ["રમેશ કુમાર", "Ramesh Kumar", "match"],
    ["সুনীতা দেবী", "Suresh Kumar", "mismatch"],
  ];
  for (const [a, b, verdict] of cases) test(`${a} / ${b}: ${verdict}`, () => assert.equal(compareNames(a, b), verdict));

  test("one conflict on many papers is one issue", () => {
    const papers = [doc("victim_id", { name: "Mohd Imran Ansari" }), doc("fir", { victimName: "Imran Ansari" }), doc("hospital_bill", { victimName: "Imran Ansari" }), doc("bank_passbook", { accountHolder: "Mohammad Imran Ansari" })];
    const found = findNameConflicts({ relation: "self" }, papers);
    assert.equal(found.length, 1);
    assert.deepEqual(found[0].where, ["fir", "hospital_bill"]);
  });
  test("a paper about somebody else is flagged, not used and not counted", () => {
    const papers = [doc("fir", { victimName: "Vikas Yadav", accidentDate: "2026-12-20" })];
    assert.equal(nameIssues(death, papers, "en-IN")[0].id, "name:other:fir");
    assert.deepEqual(usableDocuments(death, papers), []);
    assert.ok(missingDocuments("hit_and_run", death, papers).includes("fir"));
    assert.deepEqual(dateIssues(death, papers, "en-IN"), []);
  });
  test("a different accident date on the right FIR blocks the file", () => {
    const papers = [doc("fir", { victimName: "Ramesh Kumar Meena", accidentDate: "2026-12-10" })];
    assert.match(dateIssues(death, papers, "en-IN")[0].title, /10 December 2026.*9 December 2026/);
  });
  test("a different name on the passbook blocks the file", () => {
    const [issue] = nameIssues(death, [doc("claimant_id", { name: "Sunita Devi" }), doc("bank_passbook", { accountHolder: "Sunita Meena" })], "en-IN");
    assert.equal(issue.severity, "blocker");
  });
});

describe("clocks", () => {
  const submitted = officeClocks("hit_and_run", "2026-12-27", "en-IN");
  test("one month, then 15 days, then 15 days", () => {
    assert.deepEqual(submitted.map((c) => c.dueAt), ["2027-01-27", "2027-02-11", "2027-02-26"]);
  });
  test("only the first unfinished office is late, the rest move with it", () => {
    const late = checkClocks(submitted, "2027-02-05");
    assert.deepEqual(late.map((c) => c.status), ["overdue", "running", "running"]);
    assert.deepEqual(late.map((c) => c.dueAt), ["2027-01-27", "2027-02-20", "2027-03-07"]);
  });
  test("the due day itself is not late", () => {
    assert.equal(checkClocks(submitted, "2027-01-27")[0].status, "running");
  });
  test("a finished step restarts the next clock from that date", () => {
    const done = finishClock(submitted, "enquiry", "2027-01-10");
    assert.deepEqual(done.map((c) => [c.status, c.dueAt]), [["met", "2027-01-27"], ["running", "2027-01-25"], ["running", "2027-02-09"]]);
  });
  test("the family's filing date runs on the tribunal route", () => {
    const [clock] = familyClocks("mact", { severity: "death", accidentDate: "2026-12-12" }, "2026-12-27", "en-IN");
    assert.deepEqual([clock.id, clock.dueAt], ["file_petition", "2027-06-12"]);
  });
});

describe("letters", () => {
  const file: CaseFile = {
    ...emptyCase("en-IN"), route: "hit_and_run", facts: { ...death, district: "Jaipur", state: "Rajasthan", firNumber: "0412/2026" }, now: "2027-02-05", submittedAt: "2026-12-27",
    documents: [doc("fir", { policeStation: "PS Shahpura" }), doc("claimant_id", { name: "Sunita Devi", idNumber: "XXXX XXXX 2608" })],
  };
  file.clocks = checkClocks(officeClocks("hit_and_run", "2026-12-27", "en-IN"), file.now);

  test("first letter goes to the district, the second to the state council", () => {
    const first = nextEscalation(file, file.clocks[0])!;
    assert.equal(first.level, 1);
    const letter = escalationLetter(file, file.clocks[0], first);
    assert.match(letter.body, /Claims Settlement Commissioner/);
    assert.match(letter.body, /9 days late/);

    const sent: CaseFile = { ...file, drafts: [{ ...letter, approved: true }] };
    assert.equal(nextEscalation(sent, sent.clocks[0]), undefined);
    const later: CaseFile = { ...sent, now: "2027-02-20" };
    const second = nextEscalation(later, later.clocks[0])!;
    assert.equal(second.level, 2);
    assert.match(escalationLetter(later, later.clocks[0], second).body, /State Road Safety Council/);
  });
  test("a letter nobody approved is replaced, not stacked", () => {
    const letter = escalationLetter(file, file.clocks[0], nextEscalation(file, file.clocks[0])!);
    const later: CaseFile = { ...file, now: "2027-02-25", drafts: [{ ...letter, approved: false }] };
    assert.equal(nextEscalation(later, later.clocks[0])?.replaces, letter.id);
  });
  test("forms leave blanks instead of guessing, and never print a full Aadhaar", () => {
    const [formI, formIV] = formDrafts(file);
    assert.match(formI.body, /____/);
    assert.match(formI.body, /XXXX XXXX 2608/);
    assert.match(formIV.body, /section 163/);
  });
  test("a vehicle found after the claim was handed in adds a letter to the first office", () => {
    const found: CaseFile = { ...file, route: "mact", facts: { ...file.facts, vehicleKnown: true, vehicleNumber: "RJ14 GA 7788" }, earlierClaim: { route: "hit_and_run", submittedAt: "2026-12-27" } };
    const letter = formDrafts(found).find((d) => d.id === "inform_office")!;
    assert.match(letter.body, /On 27 December 2026 I submitted/);
    assert.match(letter.body, /RJ14 GA 7788/);
    assert.equal(formDrafts({ ...found, earlierClaim: undefined }).some((d) => d.id === "inform_office"), false);
  });
  test("a relation is not a name", () => {
    for (const word of ["father", "My husband", "पिताजी", "मेरे भाई"]) assert.equal(isOnlyRelation(word), true, word);
    for (const name of ["Sunita Devi", "रमेश", "Mohan Lal"]) assert.equal(isOnlyRelation(name), false, name);
  });
  test("the insurer gets the FIR only, never the ID or passbook", () => {
    const known: CaseFile = { ...file, route: "mact", facts: { ...file.facts, vehicleKnown: true } };
    const letter = formDrafts(known).find((d) => d.id === "cover_letter")!;
    assert.match(letter.body, /insured with you/);
    assert.doesNotMatch(letter.body, /passbook|ID of/i);
  });
  test("a number the readers disagreed on stays blank on the form", () => {
    const unsure: CaseFile = {
      ...file, facts: { ...file.facts, firNumber: undefined }, documents: [doc("fir", { firNumber: "0792/2026", policeStation: "PS Shahpura" })],
      issues: [doubtIssue("fir", "firNumber", ["0792/2026", "0712/2026"], "en-IN")],
    };
    assert.ok(!formDrafts(unsure).some((d) => /07[19]2/.test(d.body)));
  });
  test("the request for a post-mortem goes to the police when no hospital is known", () => {
    assert.match(requestLetter(file, "post_mortem").body, /Station House Officer\nPS Shahpura/);
  });
});

describe("masking", () => {
  test("Aadhaar keeps only the last four digits", () => {
    for (const text of ["0000 9154 2608", "000091542608", "0000-9154-2608", "०००० ९१५४ २६०८"]) assert.equal(maskAadhaar(text), "XXXX XXXX 2608", text);
  });
  test("phone, FIR and account numbers are not mistaken for Aadhaar", () => {
    for (const text of ["9876543210", "0412/2026", "41700100023958", "₹2,00,000"]) assert.equal(maskAadhaar(text), text);
  });
  test("account numbers keep the last four", () => assert.equal(maskAccount("41700100023958"), "XXXXXXXXXX3958"));
});
