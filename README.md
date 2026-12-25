# Executive Portal – synthetic public test build (v1.2.0)

Progressive Web App prototype with six screens: Home, Business Performance, Cash Position,
Retained Earnings & Dividends, Financial Position, and My Corporate Shareholder Account.

**All figures, entities and shareholder names in this build are synthetic.** Do not add real financial data to a public repository.

## Folder structure
```
index.html            static app shell (header, navigation, icons, error fallback)
styles.css            mobile-first design + desktop layout + print statement
app.js                KPI engine, charts, screens, filters, routing
data.json             synthetic annual dataset FY2021–FY2025 (thousands, local currency)
manifest.json         PWA manifest (relative scope for GitHub Pages project sites)
service-worker.js     versioned offline cache
icons/                app icons (192, 512, maskable, Apple touch, favicon, header mark)
.nojekyll             stops GitHub Pages from processing the site with Jekyll
```

## Deploy to GitHub Pages
1. Create a new repository on github.com (it can be public, because the data is synthetic).
2. Upload **the contents** of this folder to the repository root, not the folder itself. `index.html` must be at the top level.
3. Go to Settings → Pages → Build and deployment → Source: *Deploy from a branch* → Branch: `main` / `(root)` → Save.
4. After 1–2 minutes the site is live at `https://<username>.github.io/<repository>/`.

## Install on a phone
- **iPhone (Safari):** open the URL → Share → *Add to Home Screen* → Add.
- **Android (Chrome):** open the URL → ⋮ menu → *Install app* / *Add to Home screen*.

## Publishing an update
Change the version in **two places** so phones pick up the new build:
- `index.html`: `styles.css?v=1.2.0` and `app.js?v=1.2.0`
- `service-worker.js`: `const VERSION = '1.2.0'`

Data-only changes (`data.json`) are fetched network-first and do not need a version bump.
