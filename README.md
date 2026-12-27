# Haqdaar · हक़दार

**The driver fled. The law still owes the family ₹2,00,000.** Haqdaar is an AI agent that takes a road-accident family from the incident to a complete claim file, then watches the deadlines.

- **Live app:** https://haqdaar-five.vercel.app
- **One click demo:** open the app and choose *Try a sample family*. No login. All sample papers are synthetic.

## The problem

India recorded 68,584 hit-and-run accidents in 2024. In FY 2024-25, 6,987 hit-and-run compensation claims were registered ([Lok Sabha Q.6419, as tabulated by ABC Live](https://abclive.in/2026/04/25/lok-sabha-hit-and-run-cases/)). The two figures cover different periods and not every accident is eligible, but claims remain a small fraction.

Portals accept applications. They do not tell a grieving family which route applies, which paper is missing, why two spellings of a name will get the file sent back, or what to do when an office goes quiet.

## What the agent does

The family talks or types in English, Hindi or one of 21 other Indian languages (read-aloud in 11), and photographs whatever papers they have.

```mermaid
flowchart LR
  A[Family speaks or uploads] --> B{Agent plans}
  B --> C[record_facts]
  B --> D[decide_route]
  B --> E[read_document]
  B --> F[compare_names]
  B --> G[compute_payable]
  B --> H[draft_forms]
  C & D & E & F & G & H --> I[Case check]
  I -- something still open --> B
  I -- clean --> J[Reply to family]
  J --> K[Family approves drafts]
  K --> L[start_clocks]
  L -- deadline passes --> M[draft_escalation]
```

- **Chooses the route:** PM RAHAT cashless treatment first, then the hit-and-run scheme (vehicle unknown) or the Motor Accident Claims Tribunal (vehicle known).
- **Reads papers** from photos and finds what is missing or inconsistent. A mismatched name produces a declaration draft.
- **Drafts** Form I, Form IV, a cover letter and a checklist.
- **Stops for approval.** Nothing is final until the family says so, and Haqdaar never claims to have filed anything.
- **Keeps watching.** Once the family records the hand-in date, it tracks each statutory clock and drafts an escalation when one lapses.

Every step appears live on screen, so you can see what the agent did and why.

## Why the answers can be trusted

Money, deadlines, eligibility and document checklists are plain code in [`lib/rules`](lib/rules), each with its legal source. The model decides *which* tool to use; it does not invent amounts or dates. A reply that does not match the case file is rejected and rewritten.

The rules reflect the law checked on 27 December 2026, including:

- the 2 March 2026 amendment to the hit-and-run scheme (G.S.R. 153(E)), which removed the treatment-cost deduction,
- the 15 August 2026 proviso to section 166(3) of the Motor Vehicles Act.

## Stack

Next.js 16, React 19, TypeScript, Sarvam (planning, document reading, speech and translation), Capacitor for Android, Vercel.

## Run it

```bash
npm install
cp .env.example .env.local   # add your SARVAM_API_KEY
npm run dev
```

Android app (needs JDK 21 and the Android SDK):

```bash
cd mobile && npm install && npx cap sync android
cd android && ./gradlew assembleDebug
```

## Privacy and limits

- The case stays on the phone. The server stores nothing; photos are sent to Sarvam to be read.
- Aadhaar numbers are masked.
- **This is not legal advice.** Haqdaar does not file anything with any government portal. A person submits the papers.
- It has not yet been tested with real families or real claim offices.
