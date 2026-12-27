import type { DocType } from "@/lib/types";

/**
 * What the vision model read from the bundled synthetic samples, by SHA-256 of
 * the image. Used only when no vision model answers, and the screen says so.
 * Written by scripts/samples/readings.mts. Do not edit by hand.
 */
export const SAMPLE_READINGS: Record<string, { file: string; type: DocType; fields: Record<string, string> }> = {
  "dd82bfa42e42c0db23e8e76fb961d63ca40116de397c3e950800a54910cfa925": {
    "file": "hr-1-fir.png",
    "type": "fir",
    "fields": {
      "firNumber": "0412/2026",
      "firDate": "2026-12-10",
      "policeStation": "SHAHPURA POLICE STATION",
      "district": "Jaipur Rural",
      "state": "Rajasthan",
      "accidentDate": "2026-12-09",
      "accidentTime": "21:15 hrs",
      "accidentPlace": "NH-48, near Shahpura toll plaza, District Jaipur, Rajasthan",
      "victimName": "Ramesh Kumar Meena",
      "parentOrSpouse": "Bhanwar Lal Meena",
      "informantName": "Kailash Meena"
    }
  },
  "55e975213d7a5949f3e3333d5b5a116eb7de0b2201fd5dd80be7fff7ee6c89d3": {
    "file": "hr-2-death-certificate.png",
    "type": "death_certificate",
    "fields": {
      "victimName": "Ramesh Kumar Meena",
      "parentOrSpouse": "Bhanwar Lal Meena",
      "gender": "Male",
      "dateOfDeath": "2026-12-10",
      "placeOfDeath": "Government Hospital, Shahpura",
      "registrationNumber": "D-2026-008817",
      "address": "Ward 7, Village Manoharpur, Tehsil Shahpura, District Jaipur, Rajasthan 303103"
    }
  },
  "c402935b70d4f49e43998a74ee53a57637de80545159b53dbd2eb5ec96a7da7f": {
    "file": "hr-3-victim-id.png",
    "type": "victim_id",
    "fields": {
      "name": "Ramesh Kumar Meena",
      "parentOrSpouse": "Bhanwar Lal Meena",
      "dateOfBirth": "1985-07-02",
      "gender": "Male",
      "address": "Ward 7, Village Manoharpur, Tehsil Shahpura, Jaipur, Rajasthan 303103",
      "idNumber": "XXXX XXXX 7736"
    }
  },
  "f8fdfa7f27fc35d074b34288967a49dbe07c89de523bc1fcdb51d3ca8ed54758": {
    "file": "hr-4-claimant-id.png",
    "type": "claimant_id",
    "fields": {
      "name": "Sunita Devi",
      "parentOrSpouse": "Ramesh Kumar Meena",
      "dateOfBirth": "1989-03-15",
      "gender": "Female",
      "address": "Ward 7, Village Manoharpur, Tehsil Shahpura, Jaipur, Rajasthan 303103",
      "idNumber": "XXXX XXXX 2608"
    }
  },
  "3e2390a5b41771360a8e7a4bc3a543450b4d758a700808aa195cfc69e1ccbaac": {
    "file": "hr-5-passbook.png",
    "type": "bank_passbook",
    "fields": {
      "accountHolder": "Sunita Meena",
      "bankName": "ARAVALI GRAMIN BANK",
      "branch": "Manoharpur",
      "accountNumber": "XXXXXXXXXX3958",
      "ifsc": "ARGB0000417"
    }
  },
  "2fc1101fc6d3a018d528d0f38a7844cb577fc9159e4300e4c64af7d256abf8fe": {
    "file": "hr-6-post-mortem.png",
    "type": "post_mortem",
    "fields": {
      "victimName": "Ramesh Kumar Meena",
      "hospital": "GOVERNMENT HOSPITAL, SHAHPURA",
      "reportNumber": "PM/2026/219",
      "reportDate": "2026-12-10",
      "injuries": "Fracture of the skull, fracture of left ribs 4 to 7, multiple abrasions",
      "causeOfDeath": "Head injury caused by a road traffic accident"
    }
  },
  "23dd88cd18351d2b48402b58a7e0a27e93106d4aece970476976b1312468a000": {
    "file": "hr-7-passbook-corrected.png",
    "type": "bank_passbook",
    "fields": {
      "accountHolder": "Sunita Devi",
      "bankName": "ARAVALI GRAMIN BANK",
      "branch": "Manoharpur",
      "accountNumber": "XXXXXXXXXX3958",
      "ifsc": "ARGB0000417"
    }
  },
  "a7f2bec4a89580fb99d6b0de86748c2ce3b6bb7bb1496f1c91dd707225884b80": {
    "file": "in-1-fir.png",
    "type": "fir",
    "fields": {
      "firNumber": "0688/2026",
      "firDate": "2026-12-12",
      "policeStation": "GHAZIPUR POLICE STATION",
      "district": "Lucknow",
      "state": "Uttar Pradesh",
      "accidentDate": "2026-12-12",
      "accidentTime": "17:45 hrs",
      "accidentPlace": "Polytechnic crossing, Faizabad Road, District Lucknow, Uttar Pradesh",
      "victimName": "Imran Ansari",
      "parentOrSpouse": "Abdul Rauf Ansari",
      "informantName": "Salman Ansari",
      "vehicleNumber": "UP32 ZZ 0419",
      "insurer": "Sahyog General Insurance (sample)"
    }
  },
  "f20797c62b9ac9a51158288b17b235278fea65209d215838a077e6815523595c": {
    "file": "in-2-discharge-summary.png",
    "type": "discharge_summary",
    "fields": {
      "victimName": "Imran Ansari",
      "hospital": "GOMTI CITY HOSPITAL (SAMPLE)",
      "admissionDate": "2026-12-12",
      "dischargeDate": "2026-12-19",
      "injuries": "Closed fracture of the shaft of right tibia and fibula",
      "treatment": "Intramedullary nailing of right tibia on 13/12/2026"
    }
  },
  "2ee523424b85d91861716f04f3d523b81ea816cb53a5d968719794a04eb6077d": {
    "file": "in-3-hospital-bill.png",
    "type": "hospital_bill",
    "fields": {
      "victimName": "Imran Ansari",
      "hospital": "GOMTI CITY HOSPITAL (SAMPLE)",
      "billNumber": "GCH/26/11873",
      "billDate": "2026-12-19",
      "totalAmount": "1,18,400",
      "paidByScheme": "95,000",
      "paidByFamily": "23,400"
    }
  },
  "018fd3e1fb87590c0e5e458c787b72ec63a331b157c426f50a66da31dfa46223": {
    "file": "in-4-victim-id.png",
    "type": "victim_id",
    "fields": {
      "name": "Mohd Imran Ansari",
      "parentOrSpouse": "Abdul Rauf Ansari",
      "dateOfBirth": "1997-11-23",
      "gender": "Male",
      "address": "14/2 Munshi Pulia, Indira Nagar, Lucknow, Uttar Pradesh 226016",
      "idNumber": "XXXX XXXX 5512"
    }
  },
  "51ee94e911240b91738a3bebfb926b82d6101c8a8a336f431056076ef7b91636": {
    "file": "in-5-passbook.png",
    "type": "bank_passbook",
    "fields": {
      "accountHolder": "Mohammad Imran Ansari",
      "bankName": "GANGA VALLEY BANK",
      "branch": "Indira Nagar, Lucknow",
      "accountNumber": "XXXXXXXXXX7731",
      "ifsc": "GVBK0002216"
    }
  },
  "7f2c7b334fcb7f57ce4371c04efa33ee222ef7670f6b04668ed03df2d14de15d": {
    "file": "in-6-injury-report.png",
    "type": "injury_report",
    "fields": {
      "victimName": "Imran Ansari",
      "hospital": "GOMTI CITY HOSPITAL (SAMPLE)",
      "reportNumber": "MLC/26/2904",
      "reportDate": "2026-12-12",
      "injuries": "Swelling and deformity of right lower leg. X-ray shows fracture of right tibia and fibula.",
      "natureOfInjury": "Grievous"
    }
  }
};
