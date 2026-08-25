# TMSA Preparation Tools

Two self-hosted, browser-based tools, built from your two workbooks:

1. **`tanker-operator/`** — TMSA Preparation - Tanker Operator: Dashboard, a
   52-checkpoint Master Assessment across 13 elements, Evidence Matrix, Action
   Tracker, Oil Major Readiness.
2. **`all-elements/`** — TMSA Preparation - All Elements: Dashboard, and an
   Element Guidance library of 287 KPIs across all 14 elements (core question,
   best-practice guidance, editable references, Stage Declaration, compliance
   tracking).

A root landing page (`index.html`) links to both. **There is no backend, no
server, no account, and no cost** — plain HTML/CSS/JS, hosted for free on
GitHub Pages. Every edit is saved to your browser's local storage.

> Neutral TMSA-style preparation tools — not an official OCIMF checklist.

---

## Multiple vessels / offices — how responses work

Each tool lets you create **any number of named responses** — one per vessel
or DOC/office. Click **New Response**, type its name in the field that appears
under the top bar (**Vessel / Office Name** in the Tanker Operator tool,
**Document Name** in the All Elements tool), and everything you fill in from
there is saved under that name. Switch between them from the **All Responses**
page, which also shows a quick compliance summary for each.

**"Responses should go in a repository"** — since this is a static site with
no backend, there's no way for the browser to write directly back into your
GitHub repo. The practical equivalent: click **Excel** or **JSON** to download
a file for the response (named after the vessel/office and date), then drop
that file into a `/responses` folder in your repo — via GitHub's **Add file →
Upload files**, or `git add && git commit && git push` if you're on a
terminal. That gives you a permanent, version-controlled archive of every
completed assessment, viewable and downloadable by anyone with repo access.
**Import** brings a JSON file back into the tool if you need to keep editing it.

---

## 1. Put this on GitHub

### Create the repository
1. [github.com](https://github.com) → **+** → **New repository**.
2. Name it (e.g. `tmsa-tools`), set **Public** (required for free Pages
   hosting), leave "Add a README" unchecked.
3. **Create repository**.

### Upload the files
Drag the **entire contents** of this folder (not the outer folder itself —
`index.html`, `assets/`, `tanker-operator/`, `all-elements/`, `.github/`,
`.nojekyll`, etc.) into **Add file → Upload files**, then commit.

GitHub's uploader sometimes drops hidden files like `.nojekyll` and `.github/`
silently — if that happens, use Git from a terminal instead, which handles
everything reliably in one step:
```bash
cd tmsa-tools
git init
git add -A
git commit -m "Initial upload"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/tmsa-tools.git
git push -u origin main
```

### Turn on GitHub Pages
**Settings → Pages → Build and deployment → Source**:
- **Deploy from a branch** → branch **main**, folder **/ (root)** → **Save**
  (simplest — no Actions run needed), **or**
- **GitHub Actions** — uses the included `.github/workflows/deploy.yml`;
  push to `main` and check the **Actions** tab to watch it deploy.

Either way, within a minute or two your site is live at:
```
https://YOUR-USERNAME.github.io/tmsa-tools/
```
Open that link — the landing page links to both tools. Every future push to
`main` updates the live site automatically.

---

## 2. Preview it locally before pushing (optional)

The app fetches its own source file at runtime, which the `file://` protocol
blocks. Run a tiny local server from inside the folder instead:
```bash
cd tmsa-tools
python3 -m http.server 8000
```
Then open `http://localhost:8000`.

---

## 3. What's in this folder

```
tmsa-tools/
├── index.html                    ← landing page linking both tools
├── assets/
│   ├── styles.css                  shared design tokens / theme
│   ├── tailwind.css                precompiled utility CSS (no build step)
│   └── vendor/                     React, SheetJS (xlsx), Babel — self-hosted,
│                                    so this keeps working on networks that
│                                    block public CDNs
├── tanker-operator/
│   ├── index.html
│   ├── data/seed-data.js           seeded from TMSA_Preparation_-_Tanker_Operator.xlsx
│   └── src/app.js
├── all-elements/
│   ├── index.html
│   ├── data/seed-data.js           seeded from the All-Elements workbook
│   └── src/app.js
├── .github/workflows/deploy.yml    optional GitHub Actions deploy
├── .nojekyll
└── package.json / tailwind.config.js   only needed if you later edit an
                                          app.js and want to regenerate
                                          assets/tailwind.css
```

No Node.js/npm needed to deploy or use either tool.

---

## 4. Using each tool

Both follow the same pattern: a sidebar for navigation, a top bar for
**New Response** / **Import** / **Export**, and a small header strip under the
top bar for the active response's name and key details.

- **Dashboard** — plain stat cards and an element-by-element breakdown table,
  matching your source workbooks' own dashboard layout (no charts/gauges —
  kept deliberately simple). Click a row to jump to that element.
- **Tanker Operator → Master Assessment** — search, filter, inline-edit each
  checkpoint; click a row for the full detail drawer.
- **Tanker Operator → Evidence Matrix / Action Tracker / Oil Major Readiness**
  — same inline-editing pattern; Action Tracker supports adding new items.
- **All Elements → Element Guidance** — pick an element from the list, then
  each KPI expands into three tabs: **Guidance** (read-only best-practice
  text), **References** (editable External/Internal References — blank by
  default except where your workbook had them pre-filled), **Tracking**
  (Compliance Code, Evidence Date, Hyperlink, Parked, Stage Declaration).
- **All Responses** (both tools) — every saved response/document with a quick
  compliance readout, **Open** to switch to it, or delete it.
- **Export** — **JSON** (exact backup, re-importable), **Excel** (a real
  multi-sheet workbook for that one response), **All** (a combined summary
  workbook across every saved response).

RAG thresholds (used for the readiness/compliance badges) follow your All
Elements workbook's own legend: **Green ≥ 80%**, **Amber 50–79%**, **Red < 50%**.

---

## 5. Troubleshooting

- **Blank page / "Could not load the application"** — you opened `index.html`
  directly from disk; serve it locally (Section 2) or use the live Pages URL.
- **Pages says no site here right after enabling it** — wait 1–2 minutes and refresh.
- **A future edit to an `app.js` doesn't look styled right** — you added a new
  Tailwind class not yet in the precompiled CSS. Regenerate it:
  ```bash
  npm install -D tailwindcss@3
  npx tailwindcss -i ./assets/tailwind-input.css -o ./assets/tailwind.css --minify
  ```
  (recreate `assets/tailwind-input.css` first if missing — three lines:
  `@tailwind base; @tailwind components; @tailwind utilities;`)
