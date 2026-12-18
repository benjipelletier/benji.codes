import type { Metadata } from "next";
import { Caveat, DM_Sans, Fraunces } from "next/font/google";
import ReasonsJar from "./ReasonsJar";
import { MOM } from "./reasons";

const caveat = Caveat({ subsets: ["latin"], weight: ["600", "700"], variable: "--f-hand" });
const sans = DM_Sans({ subsets: ["latin"], weight: ["400", "600"], variable: "--f-sans" });
const serif = Fraunces({ subsets: ["latin"], style: ["italic"], axes: ["SOFT", "WONK", "opsz"], variable: "--f-serif" });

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
  return (
    <div className={`${caveat.variable} ${sans.variable} ${serif.variable}`}>
      <ReasonsJar />
      {/* A second section (the photo map) can go here later. */}
    </div>
  );
}
