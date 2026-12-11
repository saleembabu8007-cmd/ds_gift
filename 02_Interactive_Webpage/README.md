# DoctorShield · Year-End Appreciation 2026 — gift-opening page

A standalone, static campaign page. The doctor arrives from the email, unwraps a gift box, and the
*Beyond Medical Indemnity* e-book rises out of it, followed by a short thank-you and a **Read your e-book** button.

No framework, no build step and no external services: plain HTML, CSS and JavaScript with local assets.

```
02_Interactive_Webpage/
├── index.html              page, styles and interaction (one file)
├── config.js               the e-book link — the only file you normally edit
├── assets/
│   ├── images/             DoctorShield logo (SVG)
│   ├── gift-box/           8 transparent WebP layers of the gift box (920 × 800, stacked)
│   ├── ebook/              e-book cover (WebP, 1418 × 2000)
│   └── fonts/              Inter, self-hosted (Latin subset) + licence notice
├── previews/               desktop and mobile screenshots of the welcome and e-book states
└── tools/gift-box-layers/  scripts that produced the gift-box layers (not needed for hosting)
```

## Preview locally

Serve the folder over http (opening `index.html` straight from disk mostly works, but the bow's satin
highlight uses a CSS mask that browsers block on `file://`). Any static server works, for example:

```
npx serve .
```

or `python -m http.server 8080` from inside this folder, then open the address it prints.

Useful preview links:

| URL | What it does |
| --- | --- |
| `index.html` | Normal experience |
| `index.html#ebook` | Opens straight to the e-book (also a good direct link for returning visitors) |
| `index.html?slow=6` | Plays the opening six times slower, for reviewing the motion |

## Deploy

Upload the whole `02_Interactive_Webpage` folder (everything except `tools/` and `previews/`, which are
optional) to any static host or a sub-folder of a DoctorShield domain, for example
`https://<domain>/campaigns/year-end-2026/`. All paths are relative, so it works at the domain root or in a
sub-directory. HTTPS is recommended. No server-side code, database or environment variables are needed.

Recommended caching: long cache for `assets/`, short or no cache for `index.html` and `config.js`.

## Configure the e-book link

Edit `config.js`:

```js
window.DS_CAMPAIGN = {
  ebookUrl: "https://<domain>/<path>/beyond-medical-indemnity.pdf"
};
```

- Use the final PDF or e-book viewer URL. A relative path also works if you place the PDF inside this folder,
  e.g. `"assets/ebook/beyond-medical-indemnity.pdf"`.
- The button opens the link in a new tab, so the campaign page stays open.
- While the value is still `"EBOOK_URL"`, the button shows a short "link has not been added yet" notice
  instead of opening anything, so nothing broken or fake goes live by accident.

## Connect the email

In `01_Email_Campaign/YearEnd Appreciation - 2026.html`, replace both occurrences of `CAMPAIGN_PAGE_URL`
(the Outlook button and the standard button) with the hosted address of this page, e.g.
`https://<domain>/campaigns/year-end-2026/`. Add your ESP's tracking parameters if needed; the page ignores
unknown query parameters.

## Update the text

All visible copy is plain text in `index.html`:

- Welcome: the `<h1>` and `.sub` paragraph inside `<section class="intro">`
- Instruction: the three `.hint` spans (tap / click / keyboard wording)
- Final message: `<section class="reveal">` — heading, the two "A Year of Knowledge" lines, the closing
  sentence and the button label
- Screen-reader announcement: `statusEl.textContent = …` in the script (two places)
- Page title and description: `<title>` and `<meta name="description">`

## Replace visual assets

- **Logo** — replace `assets/images/doctorshield-logo.svg` (keep the file name, or update the `<img>`).
- **E-book cover** — replace `assets/ebook/beyond-medical-indemnity-cover.webp` with a portrait cover of the
  same 1418 : 2000 proportion (or update `aspect-ratio` on `.book-slot`).
- **Gift box** — the box is eight aligned layers on one 920 × 800 canvas: shadow, base (with the walls the
  lid hides), interior, lid shadow, lid, two ribbon bands and the bow. They were cut from the approved email
  gift-box render with `tools/gift-box-layers` (`node decompose.js <render.png> <outDir>`, then
  `node defringe.js` on each layer; needs `npm i sharp`). The rim coordinates of the open box are in the
  `RIM` constant in `index.html` and in `.glow-in`'s `clip-path`; a different render needs new geometry in
  `decompose.js` and those two places.

## Accessibility and motion

- The gift is a real `<button>`: click, tap, Enter or Space all open it. A visible focus ring and a keyboard
  hint appear when it is focused.
- "Skip to your e-book" is the first focusable element and opens the e-book state immediately.
- With *reduce motion* switched on in the operating system, idle movement, particles and the opening
  choreography are replaced by a short cross-fade.
- After the reveal, focus moves to "Thank you, Doctor." and a polite live region announces the e-book.
- No sound, no autoplay media, no flashing. Background movement pauses once the e-book is shown.

## Sound

Five short cues in `assets/sounds/` (tap, ribbon, lid, reveal, settle; about 590 KB of WAV in total). They are
synthesised by `tools/sounds/make-sounds.js` (`node make-sounds.js ../../assets/sounds`), so there is no third-party
audio to license. They download in the background after the page loads and never play before the visitor's
first tap or key press. The speaker button in the top-right corner mutes them, and the choice is remembered
on that device. The page works the same with sound off, blocked or unsupported.

## External dependencies

None at runtime. Inter is bundled under the SIL Open Font License (see `assets/fonts/OFL-NOTICE.txt`).

## Browser support and known limitations

- Current Chrome, Edge, Safari (16+) and Firefox on desktop and mobile. Uses WebP, CSS container query units,
  `dvh` units, CSS masks and the Web Animations API, all supported by these versions.
- Older browsers without container query units show a slightly differently sized gift box; the e-book and
  button remain available.
- If JavaScript is disabled, a `<noscript>` fallback shows the e-book state directly (cover, message and
  button). The button then uses the `href` written in `index.html` (`#cta`), not `config.js`, so put the
  final link there too if you want it to work without JavaScript. This fallback has not been tested in a
  browser with scripts turned off.
- The opening animation is measured from the layout at the moment of the tap. Rotating a phone mid-animation
  can leave the book slightly off its path for the remaining second; it always settles in the correct place.
- No social-sharing (Open Graph) image is set, because the final page URL is not confirmed; add
  `og:image` with an absolute URL once it is.
