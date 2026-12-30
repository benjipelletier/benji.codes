import type { Metadata, Viewport } from 'next';
import inter from '@/fonts/inter/inter.module.css';
import interLatin from '@/fonts/inter/inter-latin.woff2';
import { preloadFonts } from '@/fonts/preload';
import '@takes/styles/takes.css';

export const metadata: Metadata = {
  title: 'Takes',
  description: 'Records a practice session and lays out what was played.',
  robots: { index: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f3f5f9' },
    { media: '(prefers-color-scheme: dark)', color: '#11151d' },
  ],
};

export default function TakesLayout({ children }: { children: React.ReactNode }) {
  preloadFonts(interLatin);
  return (
    <div lang="en" className={`takes ${inter.variable}`}>
      <div className="tk-page">{children}</div>
    </div>
  );
}
