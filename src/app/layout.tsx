import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const mono = localFont({ src: "../../public/fonts/DepartureMono-Regular.woff2", variable: "--font-mono" });
const barberFill = localFont({ src: "../../public/fonts/Barber-Fill.woff2", variable: "--font-barber-fill" });
const barberOutline = localFont({ src: "../../public/fonts/Barber-Outline.woff2", variable: "--font-barber-outline" });
const barberRight = localFont({ src: "../../public/fonts/Barber-Right.woff2", variable: "--font-barber-right" });
const barberShadow = localFont({ src: "../../public/fonts/Barber-Shadow.woff2", variable: "--font-barber-shadow" });
const barberComplete = localFont({ src: "../../public/fonts/Barber-Complete.woff2", variable: "--font-barber-complete" });

export const metadata: Metadata = {
  title: "Cyber Breach",
  description: "Talent Hunt '26 · AIML Lab",
};

const fontVars = [mono, barberFill, barberOutline, barberRight, barberShadow, barberComplete]
  .map((f) => f.variable)
  .join(" ");

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={fontVars}>
      <body>{children}</body>
    </html>
  );
}
