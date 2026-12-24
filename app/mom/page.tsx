import type { Metadata } from "next";
import caveat from "@/fonts/caveat/caveat.module.css";
import caveatLatin from "@/fonts/caveat/caveat-latin.woff2";
import sans from "@/fonts/dm-sans/dm-sans.module.css";
import sansLatin from "@/fonts/dm-sans/dm-sans-latin.woff2";
import serif from "@/fonts/fraunces/fraunces.module.css";
import serifLatin from "@/fonts/fraunces/fraunces-italic-latin.woff2";
import { preloadFonts } from "@/fonts/preload";
import ReasonsJar from "./ReasonsJar";
import { MOM } from "./reasons";

const TITLE = `Happy birthday, ${MOM}`;
const LINE = "63 reasons I love you, one for every year. \u2764\ufe0f Benji";
const IMAGE = { url: "https://benji.codes/mom/og-christmas.jpg", width: 1200, height: 630, alt: `${MOM} and Benji among the Christmas lights` };

export const metadata: Metadata = {
  title: TITLE,
  description: LINE,
  robots: { index: false, follow: false },
  openGraph: { title: TITLE, description: LINE, url: "https://benji.codes/mom", siteName: "benji.codes", type: "website", images: [IMAGE] },
  twitter: { card: "summary_large_image", title: TITLE, description: LINE, images: [IMAGE] },
};

export default function MomPage() {
  preloadFonts(caveatLatin, sansLatin, serifLatin);
  return (
    <div className={`${caveat.variable} ${sans.variable} ${serif.variable}`}>
      <ReasonsJar />
      {/* A second section (the photo map) can go here later. */}
    </div>
  );
}
