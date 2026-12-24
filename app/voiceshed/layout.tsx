import type { Metadata, Viewport } from 'next';
import sans from '@/fonts/geist/geist.module.css';
import sansLatin from '@/fonts/geist/geist-latin.woff2';
import mono from '@/fonts/geist-mono/geist-mono.module.css';
import monoLatin from '@/fonts/geist-mono/geist-mono-latin.woff2';
import serif from '@/fonts/instrument-serif/instrument-serif.module.css';
import serifLatin from '@/fonts/instrument-serif/instrument-serif-latin.woff2';
import serifItalicLatin from '@/fonts/instrument-serif/instrument-serif-italic-latin.woff2';
import music from '@/fonts/noto-music/noto-music.module.css';
import { preloadFonts } from '@/fonts/preload';
import '@voiceshed/styles/voiceshed.css';

// Our own copies (see fonts/), so they're /_next/static files the service
// worker keeps: the app looks the same with no connection. Noto Music is the
// fallback for ♭ ♯ ♮, which the other faces don't have.

export const metadata: Metadata = {
  title: 'Voiceshed · jazz piano voicings, faster',
  description: 'Flashcards and timed drills for jazz piano voicings: play, spell and name them against the clock. Works offline.',
  // Installable, so it opens full screen and offline like an app.
  manifest: '/voiceshed/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Voiceshed', statusBarStyle: 'default' },
  icons: {
    icon: [
      { url: '/voiceshed/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/voiceshed/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/voiceshed/apple-touch-icon.png',
  },
};

// Phone first: draw under the system bars (the CSS pads by the safe-area
// insets) and colour them to match the ground in either theme.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f1e8d6' },
    { media: '(prefers-color-scheme: dark)', color: '#16120e' },
  ],
};

export default function VoiceshedLayout({ children }: { children: React.ReactNode }) {
  preloadFonts(sansLatin, monoLatin, serifLatin, serifItalicLatin);
  return <div className={`vsh ${serif.variable} ${sans.variable} ${mono.variable} ${music.variable}`}>{children}</div>;
}
