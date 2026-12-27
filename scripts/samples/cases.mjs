/**
 * Synthetic cases. Every person, number and office entry here is invented.
 * The identity numbers start with 0, which no real Aadhaar number does.
 */
const table = (rows) =>
  `<table>${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join("")}</table>`;

const page = ({ office, sub, title, titleHi, body, stamp, tone = "paper" }) => ({
  tone,
  html: `<header><div class="office">${office}</div><div class="sub">${sub}</div></header>
<h1>${title}${titleHi ? `<span>${titleHi}</span>` : ""}</h1>
${body}
${stamp ? `<div class="stamp">${stamp}</div>` : ""}`,
});

const idCard = ({ name, hindi, parent, dob, gender, address, number }) => ({
  tone: "card",
  html: `<header><div class="office">IDENTITY CARD (Aadhaar style sample)</div><div class="sub">पहचान पत्र नमूना</div></header>
<div class="id"><div class="photo"><svg viewBox="0 0 80 100"><circle cx="40" cy="36" r="19"/><path d="M8 100c0-24 14-38 32-38s32 14 32 38z"/></svg></div>
<div>${table([["Name / नाम", `<b>${name}</b><br>${hindi}`], ["Relation", parent], ["Date of birth", dob], ["Gender", gender], ["Address", address]])}</div></div>
<div class="number">${number}</div>`,
});

const passbook = ({ bank, branch, ifsc, holder, account, address, opened }) => ({
  tone: "passbook",
  html: `<header><div class="office">${bank}</div><div class="sub">SAVINGS BANK PASSBOOK / बचत खाता पासबुक</div></header>
${table([["Account holder", `<b>${holder}</b>`], ["Account number", account], ["IFSC", ifsc], ["Branch", branch], ["Address", address], ["Account opened", opened], ["Mode of operation", "Single"]])}
<div class="stamp">Branch Manager<br>${branch}</div>`,
});

const letterBody = (text) => `<p>${text}</p>`;

export const cases = [
  {
    id: "hit-and-run-death",
    title: "Hit and run, husband died",
    language: "en-IN",
    opening:
      "My husband Ramesh Kumar Meena was hit by a truck on the night of 9 December 2026 on NH-48 near Shahpura in Jaipur district, Rajasthan. The truck did not stop and nobody saw the number. He died in the hospital the next morning. I am his wife, Sunita Devi. I do not know what to do now.",
    documents: [
      {
        file: "hr-1-fir.png", hint: "fir", title: "FIR copy",
        ...page({
          office: "SHAHPURA POLICE STATION", sub: "District Jaipur Rural, Rajasthan",
          title: "FIRST INFORMATION REPORT", titleHi: "प्रथम सूचना रिपोर्ट",
          body: table([
            ["FIR No.", "<b>0412/2026</b>"], ["Date and time of FIR", "10/12/2026, 09:40 hrs"],
            ["Acts and sections", "BNS 281, 106(1); MV Act 134, 187"],
            ["Date and time of occurrence", "09/12/2026, about 21:15 hrs"],
            ["Place of occurrence", "NH-48, near Shahpura toll plaza, District Jaipur, Rajasthan"],
            ["Victim", "Ramesh Kumar Meena, S/o Bhanwar Lal Meena, male, 41 years"],
            ["Informant", "Kailash Meena, brother of the victim"],
            ["Vehicle", "Unknown truck. Registration number not known."],
            ["Accused", "Unknown driver, fled from the spot"],
          ]) + letterBody("Brief facts: The victim was walking home along the service road when an unknown truck coming from the Kotputli side hit him from behind and drove away without stopping. He was taken to the Government Hospital, Shahpura by ambulance and died during treatment on 10/12/2026 at about 05:30 hrs."),
          stamp: "Station House Officer<br>PS Shahpura",
        }),
      },
      {
        file: "hr-2-death-certificate.png", hint: "death_certificate", title: "Death certificate",
        ...page({
          office: "MUNICIPAL COUNCIL, SHAHPURA", sub: "Registrar of Births and Deaths, District Jaipur, Rajasthan",
          title: "DEATH CERTIFICATE", titleHi: "मृत्यु प्रमाण पत्र",
          body: table([
            ["Name of deceased", "<b>Ramesh Kumar Meena</b>"], ["Gender", "Male"], ["Date of death", "10/12/2026"],
            ["Place of death", "Government Hospital, Shahpura"], ["Father's name", "Bhanwar Lal Meena"],
            ["Address", "Ward 7, Village Manoharpur, Tehsil Shahpura, District Jaipur, Rajasthan 303103"],
            ["Registration number", "D-2026-008817"], ["Date of registration", "14/12/2026"],
          ]),
          stamp: "Registrar<br>Births and Deaths",
        }),
      },
      {
        file: "hr-3-victim-id.png", hint: "victim_id", title: "Husband's ID",
        ...idCard({ name: "Ramesh Kumar Meena", hindi: "रमेश कुमार मीणा", parent: "S/o Bhanwar Lal Meena", dob: "02/07/1985", gender: "Male", address: "Ward 7, Village Manoharpur, Tehsil Shahpura, Jaipur, Rajasthan 303103", number: "0000 4821 7736" }),
      },
      {
        file: "hr-4-claimant-id.png", hint: "claimant_id", title: "Your ID",
        ...idCard({ name: "Sunita Devi", hindi: "सुनीता देवी", parent: "W/o Ramesh Kumar Meena", dob: "15/03/1989", gender: "Female", address: "Ward 7, Village Manoharpur, Tehsil Shahpura, Jaipur, Rajasthan 303103", number: "0000 9154 2608" }),
      },
      {
        file: "hr-5-passbook.png", hint: "bank_passbook", title: "Your bank passbook",
        ...passbook({ bank: "ARAVALI GRAMIN BANK (SAMPLE)", branch: "Manoharpur", ifsc: "ARGB0000417", holder: "Sunita Meena", account: "41700100023958", address: "Ward 7, Village Manoharpur, District Jaipur", opened: "21/08/2014" }),
      },
    ],
    later: [
      {
        file: "hr-6-post-mortem.png", hint: "post_mortem", title: "Post-mortem report (arrives later)",
        ...page({
          office: "GOVERNMENT HOSPITAL, SHAHPURA", sub: "Department of Forensic Medicine, District Jaipur, Rajasthan",
          title: "POST-MORTEM REPORT", titleHi: "पोस्टमार्टम रिपोर्ट",
          body: table([
            ["Report number", "PM/2026/219"], ["Date of examination", "10/12/2026"], ["Name of deceased", "<b>Ramesh Kumar Meena</b>"],
            ["Age and gender", "41 years, male"], ["Police reference", "FIR 0412/2026, PS Shahpura"],
            ["Injuries found", "Fracture of the skull, fracture of left ribs 4 to 7, multiple abrasions"],
            ["Cause of death", "Head injury caused by a road traffic accident"],
          ]),
          stamp: "Medical Officer<br>Govt. Hospital, Shahpura",
        }),
      },
      {
        file: "hr-7-passbook-corrected.png", hint: "bank_passbook", title: "Passbook with corrected name (arrives later)",
        ...passbook({ bank: "ARAVALI GRAMIN BANK (SAMPLE)", branch: "Manoharpur", ifsc: "ARGB0000417", holder: "Sunita Devi", account: "41700100023958", address: "Ward 7, Village Manoharpur, District Jaipur", opened: "21/08/2014" }),
      },
    ],
  },
  {
    id: "injury-known-vehicle",
    title: "Leg fracture, car identified",
    language: "en-IN",
    opening:
      "I am Imran Ansari from Lucknow. On 12 December 2026 a car hit my scooter near Polytechnic crossing in Lucknow, Uttar Pradesh. My leg is fractured and I had an operation. The driver stopped and the police have the car number. How do I get compensation?",
    documents: [
      {
        file: "in-1-fir.png", hint: "fir", title: "FIR copy",
        ...page({
          office: "GHAZIPUR POLICE STATION", sub: "Commissionerate Lucknow, Uttar Pradesh",
          title: "FIRST INFORMATION REPORT", titleHi: "प्रथम सूचना रिपोर्ट",
          body: table([
            ["FIR No.", "<b>0688/2026</b>"], ["Date and time of FIR", "12/12/2026, 20:10 hrs"],
            ["Acts and sections", "BNS 281, 125(b)"], ["Date and time of occurrence", "12/12/2026, about 17:45 hrs"],
            ["Place of occurrence", "Polytechnic crossing, Faizabad Road, District Lucknow, Uttar Pradesh"],
            ["Victim", "Imran Ansari, S/o Abdul Rauf Ansari, male, 29 years"], ["Informant", "Salman Ansari, brother of the victim"],
            ["Vehicle", "Car, registration number <b>UP32 ZZ 0419</b>"], ["Insurer", "Sahyog General Insurance (sample), policy SGI-000-4471"],
            ["Driver", "Named in the statement, licence seen"],
          ]) + letterBody("Brief facts: The victim was riding his scooter when the car took a turn without a signal and hit him. The driver stopped and helped take him to the hospital."),
          stamp: "Station House Officer<br>PS Ghazipur",
        }),
      },
      {
        file: "in-2-discharge-summary.png", hint: "discharge_summary", title: "Discharge summary",
        ...page({
          office: "GOMTI CITY HOSPITAL (SAMPLE)", sub: "Orthopaedics, Lucknow, Uttar Pradesh",
          title: "DISCHARGE SUMMARY",
          body: table([
            ["Patient", "<b>Imran Ansari</b>"], ["Age and gender", "29 years, male"], ["Date of admission", "12/12/2026"], ["Date of discharge", "19/12/2026"],
            ["Diagnosis", "Closed fracture of the shaft of right tibia and fibula"],
            ["Treatment", "Intramedullary nailing of right tibia on 13/12/2026"],
            ["Advice", "No weight on the right leg for 8 weeks. Review on 02/01/2027."],
          ]),
          stamp: "Consultant<br>Orthopaedics",
        }),
      },
      {
        file: "in-3-hospital-bill.png", hint: "hospital_bill", title: "Hospital bill",
        ...page({
          office: "GOMTI CITY HOSPITAL (SAMPLE)", sub: "Billing desk, Lucknow, Uttar Pradesh",
          title: "FINAL BILL",
          body: table([
            ["Bill number", "GCH/26/11873"], ["Bill date", "19/12/2026"], ["Patient", "Imran Ansari"],
            ["Room and nursing", "21,000"], ["Surgery and theatre", "58,500"], ["Implant", "24,000"], ["Medicines and tests", "14,900"],
            ["Total amount", "<b>Rs 1,18,400</b>"], ["Paid under cashless scheme", "Rs 95,000"], ["Paid by patient", "Rs 23,400"],
          ]),
          stamp: "PAID<br>19/12/2026",
        }),
      },
      {
        file: "in-4-victim-id.png", hint: "victim_id", title: "Your ID",
        ...idCard({ name: "Mohd Imran Ansari", hindi: "मो. इमरान अंसारी", parent: "S/o Abdul Rauf Ansari", dob: "23/11/1997", gender: "Male", address: "14/2 Munshi Pulia, Indira Nagar, Lucknow, Uttar Pradesh 226016", number: "0000 3370 5512" }),
      },
      {
        file: "in-5-passbook.png", hint: "bank_passbook", title: "Your bank passbook",
        ...passbook({ bank: "GANGA VALLEY BANK (SAMPLE)", branch: "Indira Nagar, Lucknow", ifsc: "GVBK0002216", holder: "Mohammad Imran Ansari", account: "22160010047731", address: "14/2 Munshi Pulia, Indira Nagar, Lucknow", opened: "03/02/2019" }),
      },
    ],
    later: [
      {
        file: "in-6-injury-report.png", hint: "injury_report", title: "Injury report (arrives later)",
        ...page({
          office: "GOMTI CITY HOSPITAL (SAMPLE)", sub: "Emergency department, Lucknow, Uttar Pradesh",
          title: "MEDICO-LEGAL INJURY REPORT",
          body: table([
            ["MLC number", "MLC/26/2904"], ["Date and time", "12/12/2026, 18:20 hrs"], ["Name", "<b>Imran Ansari</b>"], ["Age and gender", "29 years, male"],
            ["Brought by", "Salman Ansari, brother"], ["Injuries", "Swelling and deformity of right lower leg. X-ray shows fracture of right tibia and fibula."],
            ["Nature of injury", "Grievous"], ["Caused by", "Road traffic accident"],
          ]),
          stamp: "Casualty Medical Officer",
        }),
      },
    ],
  },
  {
    id: "just-now-hindi",
    title: "अभी हुआ हादसा, भाई अस्पताल में",
    language: "hi-IN",
    opening:
      "मेरे भाई विकास यादव को आज शाम कानपुर में एक गाड़ी ने टक्कर मार दी। गाड़ी वाला भाग गया। भाई अस्पताल में भर्ती है, पैर टूट गया है और सिर में भी चोट है। अस्पताल वाले पैसे माँग रहे हैं। मेरा नाम अजय यादव है। मैं क्या करूँ?",
    documents: [],
    later: [],
  },
];
