import type { Metadata } from "next";
import { Instrument_Sans, Newsreader } from "next/font/google";

import "./globals.css";

/**
 * latin-ext is not optional for Serbian: without it đ ć č ž š fall back to a different
 * face mid-word and the whole interface looks broken. Verified that Instrument Sans ships
 * latin-ext covering U+0100-02BA, which contains all five.
 */
const instrument = Instrument_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-instrument",
  display: "swap",
});

/**
 * The display face, used for the product name and the price only. Verified that its
 * latin-ext range (U+0100-02BA) covers Ć ć Č č Đ đ Š š Ž ž -- a display serif with gaps
 * there would break exactly the words a Serbian customer reads first.
 */
const newsreader = Newsreader({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-newsreader",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Jastuci po želji",
  description:
    "Postavite svoju sliku na jastuk i vidite je u 3D prikazu pre nego što naručite.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  // lang carries the script subtag so OpenType `locl` can pick Serbian letterforms.
  return (
    <html lang="sr-Latn" className={`${instrument.variable} ${newsreader.variable}`}>
      <body>{children}</body>
    </html>
  );
}
