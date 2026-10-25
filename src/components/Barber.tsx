import type { CSSProperties } from "react";
import styles from "./Barber.module.css";

// Back-to-front, as in the Barber specimen ("Using layers", p.10). Reorder here if the render looks off.
const LAYERS = ["fill", "outline", "right", "shadow"] as const;

type Props = {
  children: string;
  // px, or a CSS length like clamp(...) for fluid titles. A string is always layered, so keep its minimum >= 44px.
  size: number | string;
  as?: "h1" | "h2" | "h3" | "p" | "span" | "div";
  className?: string;
  style?: CSSProperties;
};

// Barber display text. Layered at 44px and up; single-colour Complete below that.
// Only the first layer is read out; the other copies are aria-hidden.
export function Barber({ children, size, as: Tag = "span", className = "", style }: Props) {
  const text = children.toUpperCase();
  const box = { ...style, fontSize: size };

  if (typeof size === "number" && size < 44) {
    return (
      <Tag className={`${styles.complete} ${className}`} style={box}>
        {text}
      </Tag>
    );
  }

  return (
    <Tag className={`${styles.stack} ${className}`} style={box}>
      {LAYERS.map((layer, i) => (
        <span key={layer} className={`${styles.layer} ${styles[layer]}`} aria-hidden={i > 0 || undefined}>
          {text}
        </span>
      ))}
    </Tag>
  );
}
