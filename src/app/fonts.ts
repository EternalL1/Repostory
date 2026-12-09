import localFont from 'next/font/local'

// GitHub's open-source Mona Sans + Monaspace Neon (OFL), served from our own domain so text looks the same on every
// OS. next/font preloads them with the page instead of discovering them after the CSS, and gives Mona Sans a fallback
// sized to its metrics, so the first paint is in the right font or in one that swaps without the lines moving.
// (next/font needs every option written out as a literal: no shared constants or template strings here.)

// the one variable file behind all of the sans text: weights 200–900 and widths 75–125%. The width axis is Mona
// Sans's character (the theme's type-display utility sets display type semi-expanded); font-stretch reaches it
export const monaSans = localFont({
  src: '../../node_modules/@fontsource-variable/mona-sans/files/mona-sans-latin-standard-normal.woff2',
  weight: '200 900',
  variable: '--font-mona',
  declarations: [{ prop: 'font-stretch', value: '75% 125%' }],
  adjustFontFallback: 'Arial',
})

// Monaspace Neon as one family in two parts: the regular weight is preloaded (the link box, hashes, the git log
// command), the heavier ones load when a screen uses them. Bold mono is real weights, not faux bold: the When clock,
// the coder card, the calendar's dates. No sized fallback: next/font only sizes sans and serif ones.
// The family is named after this constant ("monaspace", what --font-monaspace points at); the heavy part declares
// the same name so its weights join this family instead of starting their own.
export const monaspace = localFont({
  src: '../../node_modules/@fontsource/monaspace-neon/files/monaspace-neon-latin-400-normal.woff2',
  weight: '400',
  variable: '--font-monaspace',
  adjustFontFallback: false,
})
export const monaspaceHeavy = localFont({
  src: [
    { path: '../../node_modules/@fontsource/monaspace-neon/files/monaspace-neon-latin-500-normal.woff2', weight: '500' },
    { path: '../../node_modules/@fontsource/monaspace-neon/files/monaspace-neon-latin-700-normal.woff2', weight: '700' },
    { path: '../../node_modules/@fontsource/monaspace-neon/files/monaspace-neon-latin-800-normal.woff2', weight: '800' },
  ],
  variable: '--font-monaspace-heavy',
  declarations: [{ prop: 'font-family', value: 'monaspace' }],
  adjustFontFallback: false,
  preload: false,
})

/** On <html>: declares the font variables the theme's --font-sans / --font-mono read. */
export const fontVariables = `${monaSans.variable} ${monaspace.variable} ${monaspaceHeavy.variable}`
