// Round 3: The Mole. Server-only: never import from a client component.
// Holds the answer (MOLE), which reasons are correct, and the evidence documents teams pay for.
import type { EvidenceKey, Suspect } from "@/lib/round3";

export const MOLE: Suspect = "nisha";

// Bought documents, shown in the team's notebook.
export const EVIDENCE_DOCS: Record<EvidenceKey, string> = {
  door: `SEVENTH FLOOR DOOR LOG   (clock synced to network time)
12:20 AM   OPEN   card D-101
12:28 AM   CLOSE  card D-101
 2:10 AM   OPEN   card P-204
 2:19 AM   CLOSE  card P-204
Cards: D-101 Dev · P-204 Priya · K-317 Karan · N-422 Nisha · S-009 Sam`,
  cab: `QUICKRIDE RECEIPT
Rider:   Priya
Pickup:  Zentra Tower, 11:40 PM
Drop:    Home, 12:15 AM`,
  gate: `BUILDING GATE LOG
 8:06 PM   Sam      IN
11:46 PM   Priya    OUT
11:56 PM   Karan    OUT
12:36 AM   Dev      OUT
 1:56 AM   Dev      IN
 2:11 AM   Dev      OUT
 2:36 AM   Nisha    OUT      (Nisha came in at 8:40 AM, no earlier exit)
Maintenance note: this gate clock is not synced and runs 6 minutes fast.`,
  lift: `LIFT LOG   (clock synced)
12:29 AM   7F -> G
 1:52 AM   G -> 3F
 2:00 AM   3F -> G
 2:09 AM   G -> 7F
 2:20 AM   7F -> G
Stairs door: alarmed. No alarm tonight.`,
  courier: `OVERNIGHT COURIER, Delivery slip
Delivered to: Zentra reception (ground floor)
Time:         2:12 AM
Signed:       Sam (night receptionist)`,
  printer: `RECEPTION PRINTER, Job history
2:14 AM   "Sparrow_file.pdf"   1 page
          Sent from:  WS-7F-LIAISON
          Printed at: Reception (ground floor)`,
  email: `From:    liaison@zentra (shared mailbox)
To:      contact@clientcorp
Sent:    2:18 AM, from WS-7F-LIAISON
Subject: Update
Done. The person you asked about works on the seventh floor.
Details attached.`,
  vpn: `REMOTE ACCESS LOG
2:12 AM   user: karan   from: home network   session: 6 min
          Opened: Weekly_report.xlsx`,
  tip: `"Priya told me she left her card in her desk drawer when she went home. It wasn't
there in the morning."`,
};

// Reasons for clearing a suspect. Ids are opaque so the page source doesn't hint which are right;
// listed in display order (right and wrong mixed). needs = evidence the team must own to see it.
export type Reason = { id: string; suspect: Suspect; text: string; needs: EvidenceKey | null; correct: boolean };
export const REASONS: Reason[] = [
  { id: "q7tz", suspect: "priya", needs: "door", correct: false, text: "Her card opened the door at 2:10 AM." },
  { id: "m2ka", suspect: "priya", needs: "cab", correct: true, text: "She was in a cab home by 12:15 AM, so someone else used her card." },
  { id: "x9fe", suspect: "priya", needs: "cab", correct: false, text: "She left before midnight and has no alibi." },
  { id: "b4wr", suspect: "priya", needs: "gate", correct: true, text: "She left at 11:40 PM and never came back." },

  { id: "h6dn", suspect: "dev", needs: "gate", correct: false, text: "He left at 12:30 AM and never came back." },
  { id: "c1vs", suspect: "dev", needs: "gate", correct: true, text: "The gate clock runs 6 minutes fast, so he left at 2:05 AM, before the door opened at 2:10." },
  { id: "t8gy", suspect: "dev", needs: "gate", correct: false, text: "He was still inside at 2:11 AM." },

  { id: "w3jq", suspect: "karan", needs: "gate", correct: false, text: "He left at 11:56 PM and could have come back unseen." },
  { id: "e5ub", suspect: "karan", needs: "vpn", correct: true, text: "His 2:12 AM session came from his home network." },
  { id: "r0lm", suspect: "karan", needs: "gate", correct: true, text: "He left the building at about 11:50 PM." },
  { id: "n7cx", suspect: "karan", needs: "vpn", correct: false, text: "His VPN session shows he was working in the office." },

  { id: "f2pd", suspect: "sam", needs: "printer", correct: false, text: "The Sparrow file was printed at his reception desk." },
  { id: "j8sa", suspect: "sam", needs: "courier", correct: true, text: "He signed for a courier at reception at 2:12 AM, so he was on the ground floor." },
  { id: "k4ho", suspect: "sam", needs: "gate", correct: false, text: "He was inside all night, so he must have done it." },

  // Only offered when the team accuses someone else; every option is wrong.
  { id: "u6ri", suspect: "nisha", needs: "door", correct: false, text: "Her card N-422 never opened the door." },
  { id: "y3ze", suspect: "nisha", needs: "gate", correct: false, text: "She left at 2:36 AM, well after the leak." },
  { id: "g9tb", suspect: "nisha", needs: null, correct: false, text: "As client liaison she has no reason to leak." },
];

// Evidence ticks prove it if they include the printer log or the client email,
// or both the gate log and the courier slip (the elimination route).
export const evidenceOk = (ticks: readonly EvidenceKey[]) =>
  ticks.includes("printer") || ticks.includes("email") || (ticks.includes("gate") && ticks.includes("courier"));

export const SOLUTION = [
  "The mole is NISHA.",
  "1. Priya's card opened the door at 2:10 AM, but she left at 11:40 PM (cab receipt, gate log) and never came back, so someone else used her card.",
  "2. The gate clock runs 6 minutes fast. Corrected, Dev left at 2:05 AM, before the door opened, and the lift log shows his 1:52 trip went to the third floor.",
  "3. Karan left at 11:50 PM. His VPN session was from home and only opened a weekly report, so it's a false lead.",
  "4. That leaves Nisha and Sam inside at 2:10 AM. Sam signed for the courier at reception at 2:12 AM, and no lift went down between 2:09 and 2:20, so he wasn't upstairs.",
  "5. The printer job (2:14) and the client email (2:18) both came from WS-7F-LIAISON, Nisha's desk, and the lift took her down at 2:20.",
];
