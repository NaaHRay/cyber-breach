import { Barber } from "@/components/Barber";

// Design check: Barber layering in each palette, plus the Departure Mono scale.
export default function TypeSpecimen() {
  return (
    <main>
      {(["ink", "paper", "ink bold"] as const).map((mode) => (
        <section key={mode} className={mode} style={{ padding: "32px 16px", display: "grid", gap: 16 }}>
          <p className="label">{mode}</p>
          <Barber size={88} as="h2">
            Cyber Breach
          </Barber>
          <Barber size={44}>Round 1 · 07:00</Barber>
          <Barber size={33}>Complete at 33px</Barber>
          <p className="heading">Departure Mono 33 · section heading</p>
          <p>Departure Mono 22 · body, buttons, ciphertext</p>
          <p className="label">Departure Mono 11 · label</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
            <button className="btn">Button</button>
            <span className="state-solved" style={{ padding: "4px 16px" }}>✓ SOLVED</span>
            <span className="state-wrong" style={{ padding: "4px 16px" }}>TRY AGAIN</span>
            <span className="state-locked" style={{ padding: "4px 16px" }}>LOCKED</span>
          </div>
        </section>
      ))}
    </main>
  );
}
