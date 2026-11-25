import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Jastuci po želji — 3D prikaz",
  description:
    "Postavite svoju sliku na jastuk i vidite rezultat u interaktivnom 3D prikazu.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  // lang is sr-Latn so OpenType `locl` can select Serbian glyph forms, and so the font
  // stack is required to cover latin-ext (otherwise đ ć č ž š fall back to another face).
  return (
    <html lang="sr-Latn">
      <body className="antialiased">{children}</body>
    </html>
  );
}
