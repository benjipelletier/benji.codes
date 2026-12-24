# Fonts the site keeps itself

`/mom`, `/voiceshed` and `/chongfuxi` use these. They used to come through
`next/font/google`, which asks Google for its font list on every build. On
2026-12-24 Google answered some builds with links of the form
`/l/font?kit=…&skey=…&v=…`; Turbopack (Next 16.2.6) can't take the `&`s in them, and the
whole site's build failed with "next/font/google queries have exactly one
entry". With the files here, a build asks Google for nothing.

Each folder has Google's own woff2 slices, unmodified, a CSS module with the
same `@font-face` rules and size-matched fallback `next/font` made, one
`.variable` class that sets the CSS variable the page reads, and the font's
licence (SIL Open Font License 1.1). `preload.ts` asks for a page's Latin
slices with the page, as `next/font` did.

Don't import `next/font/google` anywhere in the site: one use brings the
build failure back.
