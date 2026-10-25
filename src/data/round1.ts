// Round 1: Decode. Server-only: never import from a client component (answers live here).
// Each cipher was checked against its answer with the stated method. The story text is in src/screens/Round1.tsx.

export const ROUND1_LEVELS = [
  {
    minutes: 7, // Caesar +3
    cipher: "WKH QDPH ZDV OHDNHG DIWHU PLGQLJKW EB VRPHRQH LQ WKH RIILFH",
    answer: "THE NAME WAS LEAKED AFTER MIDNIGHT BY SOMEONE IN THE OFFICE",
    clue: "The shift is 3, so move each letter back 3.",
  },
  {
    minutes: 9, // Caesar +7
    cipher: "MPCL WLVWSL JVBSK OHCL ZLLU TF MPSL AOHA UPNOA",
    answer: "FIVE PEOPLE COULD HAVE SEEN MY FILE THAT NIGHT",
    clue: "The shift is 7, because Sparrow works on the seventh floor.",
  },
  {
    minutes: 10, // Atbash
    cipher: "GSV OVZP FHVW Z YLIILDVW XZIW ZG GDL GVM ZN",
    answer: "THE LEAK USED A BORROWED CARD AT TWO TEN AM",
    clue: "A becomes Z.",
  },
  {
    minutes: 14, // reverse word order, then Atbash
    cipher: "GSVM YVULIV NLOV GSV URMW HL MLLM ZG KFYORX TL R",
    answer: "I GO PUBLIC AT NOON SO FIND THE MOLE BEFORE THEN",
    clue: "Step 1: read the words from right to left. Step 2: flip the alphabet (A becomes Z).",
  },
] as const;

export const ROUND1_LIMITS_MS = ROUND1_LEVELS.map((l) => l.minutes * 60_000);
export const ROUND1_TOTAL_MS = ROUND1_LIMITS_MS.reduce((a, b) => a + b, 0); // 40 min
