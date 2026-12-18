import type { Metadata } from "next";
import { Caveat, DM_Sans, Fraunces } from "next/font/google";
import ReasonsJar from "./ReasonsJar";
import { MOM } from "./reasons";

const caveat = Caveat({ subsets: ["latin"], weight: ["600", "700"], variable: "--f-hand" });
const sans = DM_Sans({ subsets: ["latin"], weight: ["400", "600"], variable: "--f-sans" });
const serif = Fraunces({ subsets: ["latin"], style: ["italic"], axes: ["SOFT", "WONK", "opsz"], variable: "--f-serif" });

export const metadata: Metadata = {
  title: `Happy birthday, ${MOM}`,
  robots: { index: false, follow: false },
};

export default function MomPage() {
  return (
    <div className={`${caveat.variable} ${sans.variable} ${serif.variable}`}>
      <ReasonsJar />
      {/* A second section (the photo map) can go here later. */}
    </div>
  );
}
