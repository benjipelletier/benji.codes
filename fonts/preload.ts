/// <reference path="./woff2.d.ts" />
import { preload } from 'react-dom';

/** Asks for a page's Latin faces with the page itself, as next/font does. */
export function preloadFonts(...urls: string[]) {
  for (const url of urls) preload(url, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
}
