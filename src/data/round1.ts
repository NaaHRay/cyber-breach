// Round 1: Decode. Server-only: never import from a client component (answers and clues live here).
// Each cipher was checked against its answer with the stated method. The story text is in src/screens/Round1.tsx.
// cluePrice > 0: a paid clue, taken off the level's score only when the team solves it.

export const ROUND1_LEVELS = [
  {
    minutes: 5, // Caesar +3
    cipher: "WKH QDPH ZDV OHDNHG DIWHU PLGQLJKW EB VRPHRQH LQ WKH RIILFH",
    answer: "THE NAME WAS LEAKED AFTER MIDNIGHT BY SOMEONE IN THE OFFICE",
    clue: "The shift is 3, so move each letter back 3.",
    cluePrice: 0,
  },
  {
    minutes: 6, // Caesar +7
    cipher: "MPCL WLVWSL JVBSK OHCL ZLLU TF MPSL AOHA UPNOA",
    answer: "FIVE PEOPLE COULD HAVE SEEN MY FILE THAT NIGHT",
    clue: "The shift is 7, because Sparrow works on the seventh floor.",
    cluePrice: 0,
  },
  {
    minutes: 6, // Atbash
    cipher: "GSV OVZP FHVW Z YLIILDVW XZIW ZG GDL GVM ZN",
    answer: "THE LEAK USED A BORROWED CARD AT TWO TEN AM",
    clue: "A becomes Z.",
    cluePrice: 0,
  },
  {
    minutes: 7, // reverse the whole text
    cipher: "NEPO OT DRAC A SDEEN ROOLF YM OT ROOD EHT",
    answer: "THE DOOR TO MY FLOOR NEEDS A CARD TO OPEN",
    clue: "Read the whole text backwards, from the last letter to the first.",
    cluePrice: 30,
  },
  {
    minutes: 8, // swap letters in pairs inside each word
    cipher: "NOYL OSEMNOE NIISED HTE UBLIIDGN OCLUD AHEV SUDE HTTA ACDR",
    answer: "ONLY SOMEONE INSIDE THE BUILDING COULD HAVE USED THAT CARD",
    clue: "Swap letters in pairs inside each word: 1st with 2nd, 3rd with 4th. A lone last letter stays.",
    cluePrice: 30,
  },
  {
    minutes: 8, // reverse word order, then Atbash
    cipher: "GSVM YVULIV NLOV GSV URMW HL MLLM ZG KFYORX TL R",
    answer: "I GO PUBLIC AT NOON SO FIND THE MOLE BEFORE THEN",
    clue: "Step 1: read the words from right to left. Step 2: flip the alphabet (A becomes Z).",
    cluePrice: 0,
  },
] as const;

export const ROUND1_LIMITS_MS = ROUND1_LEVELS.map((l) => l.minutes * 60_000);
export const ROUND1_TOTAL_MS = ROUND1_LIMITS_MS.reduce((a, b) => a + b, 0); // 40 min
