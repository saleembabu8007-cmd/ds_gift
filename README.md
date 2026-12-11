# DoctorShield · 2026 Year-End Appreciation

Two separate deliverables for the year-end campaign that gifts doctors the *Beyond Medical Indemnity* e-book.

```
DS_YearEnd Appreciation 2026/
├── 01_Email_Campaign/        the approved HTML email
│   ├── YearEnd Appreciation - 2026.html      ← send this file
│   ├── assets/                               email images (+ _source: logo SVG, original gift-box render, background sources)
│   ├── backup/                               untouched copy of the approved email
│   └── previews/                             local preview (images from ../assets) and desktop/mobile screenshots
│
└── 02_Interactive_Webpage/   the gift-opening page the email's button leads to
    ├── index.html, config.js
    ├── assets/ (images, gift-box, ebook, fonts)
    ├── previews/, tools/
    └── README.md                             ← preview, deploy, configure, connect
```

## Status and what's left

| Item | Where | Status |
| --- | --- | --- |
| Email images hosted | Upload `01_Email_Campaign/assets/*.png, *.jpg` to `https://my-individualindemnity.doctorshield.com/assets/marketing-email/dec/` | To do |
| Email CTA → page | Replace `CAMPAIGN_PAGE_URL` (2×) in the email with the hosted page URL | To do, once the page URL is confirmed |
| Unsubscribe link | Replace `UNSUBSCRIBE_URL` in the email | To do |
| Page hosted | Upload `02_Interactive_Webpage/` (see its README) | To do |
| E-book link | Set `ebookUrl` in `02_Interactive_Webpage/config.js` | To do |

The two folders do not depend on each other: the email uses absolute image URLs, and the page only uses
files inside its own folder.
