# TRACE Sri Lanka — Startup Ecosystem Directory

A full-stack React + Node.js/Express directory web application showcasing startups associated with **TRACE Sri Lanka** ([trace.lk](https://www.trace.lk)). The backend parses a maintained CSV (`Startups.csv`) or live Google Sheet CSV export, strictly strips all personal contact and financial columns on the server, and serves clean public startup profiles to a responsive React showcase.

---

## Project Structure

```text
Trace Startups/
├── Startups.csv                     # Master startup dataset (Row 1: summary, Row 2: headers)
├── public/
│   └── logos/                       # Local startup logo image files (.png, .jpg, .svg, .webp)
├── backend/
│   ├── config/
│   │   └── sheetMapping.js          # Centralized CSV column mapping & privacy allowlist
│   ├── src/
│   │   ├── routes/startups.js       # GET /api/startups endpoint
│   │   ├── services/startupService.js
│   │   ├── utils/
│   │   │   ├── csvParser.js         # RFC-4180 CSV parser (handles multiline quoted rows)
│   │   │   └── normalizers.js       # Domain splitter, URL validator, logo resolver
│   │   └── server.js                # Express app (API + static /logos + production build)
│   └── tests/
│       └── startupService.test.js   # Unit & privacy verification tests
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── FilterBar.jsx        # Domain-first filters, search, stage, alumni, Filter/Reset
│   │   │   ├── StartupCard.jsx      # Startup card with tags, badges, website, contact CTA
│   │   │   └── StartupLogo.jsx      # Image logo with branded monogram fallback
│   │   ├── utils/startupHelpers.js  # TRACE contact URL builder & monogram generator
│   │   ├── App.jsx
│   │   └── index.css
│   └── vite.config.js               # Proxies /api & /logos to backend; shares ../public
├── .env.example
└── package.json
```

---

## Privacy & Scope Enforcement

- **Zero Personal Contact Information**: Columns `Contact Person`, `Job / Role`, `Contact`, `Email 1`, and `Email 2` are explicitly blocked in `backend/config/sheetMapping.js` and never mapped or transmitted in API responses.
- **Zero Financial / Equity Data**: Estimated budget, funding sought, valuation, and equity percentage fields are excluded from both backend responses and frontend UI.
- **Contact Routing**: Every startup card includes a **Request More Details** button linking to `VITE_TRACE_CONTACT_URL` (default `https://www.trace.lk/contact`) with `?startup=<Company Name>` appended for inquiry tracking.

---

## Getting Started

### 1. Install Dependencies

```bash
npm run install:all
```

### 2. Configure Environment (Optional)

Copy `.env.example` to `.env` at the project root (and/or `frontend/.env` for Vite build-time variables):

```env
PORT=4000
CSV_PATH=./Startups.csv
GOOGLE_SHEET_CSV_URL=
CACHE_TTL_MS=300000

# Frontend variables (place in frontend/.env or root .env before building)
VITE_TRACE_CONTACT_URL=https://www.trace.lk/contact
VITE_API_BASE_URL=
```

### 3. Run in Development

Starts both the Express API (`http://localhost:4000`) and the Vite React dev server (`http://localhost:5173`):

```bash
npm run dev
```

### 4. Run Tests & Production Build

```bash
# Run backend parser, URL normalization, and privacy tests
npm test

# Build the React frontend into frontend/dist
npm run build

# Serve both the API and built React app from Express on PORT (default 4000)
npm start
```

---

## Maintaining Data & Assets

### Updating `Startups.csv`

Edit `Startups.csv` in the project root. The backend watches file modification time and reloads automatically on the next request—no server restart required.

- **Row 1** (`Total,300,...`) is skipped automatically.
- **Row 2** is read as column headers.
- **Active/ Inactive Status**: Only startups marked `Active` are displayed by default (users can toggle to view all directory entries in the filter bar).
- **Domain & `Other` Sub-Domains**: Multi-domain entries (including `"Business, Management & Economics"`) are split cleanly into tags. When `Domain` is `Other`, the adjacent specification column is combined as a sub-domain tag.
- **Web URLs**: Bare domains (e.g., `ideatech.lk`) are normalized to `https://ideatech.lk/`. Placeholders such as `UNDER CONSTRUCTION`, `No`, `N/A`, `nil`, and `Not yet` are automatically ignored so no broken website buttons appear.

### Linking a Live Google Sheet

1. Open your Google Sheet and copy its spreadsheet ID from the URL (`https://docs.google.com/spreadsheets/d/<SHEET_ID>/edit`).
2. Ensure the sheet is accessible for CSV export (**Share → Anyone with the link → Viewer**, or **File → Share → Publish to web → CSV**).
3. Set `GOOGLE_SHEET_CSV_URL` in `.env`:
   ```env
   GOOGLE_SHEET_CSV_URL=https://docs.google.com/spreadsheets/d/<SHEET_ID>/export?format=csv&gid=0
   ```
4. Adjust `CACHE_TTL_MS` (default `300000` = 5 minutes) to control refresh frequency. If the Google Sheet request fails temporarily, the backend logs a warning and falls back to `Startups.csv`.

### Uploading Startup Logo Files

Place `.png`, `.jpg`, `.jpeg`, `.svg`, or `.webp` files inside `/public/logos/`:

- **Option A (Auto-match by brand name)**: If the `Logo` column says `Tickpop` (or the company name is `Tickpop (Pvt) Ltd`), dropping `tickpop.png` into `/public/logos/` automatically displays it without editing the CSV.
- **Option B (Explicit filename or path)**: Set the `Logo` column to `tickpop.png` or `/logos/tickpop.png`.
- **Option C (Remote URL)**: Paste a full `https://...` image URL into the `Logo` column.
- **Fallback**: Any text label or blank `Logo` cell automatically renders a crisp branded monogram badge.

### Setting `VITE_TRACE_CONTACT_URL`

To point **Request More Details** buttons to a custom TRACE form or landing page, create `frontend/.env` with:

```env
VITE_TRACE_CONTACT_URL=https://www.trace.lk/contact
```

Each card appends `?startup=<Company Name>` (URL-encoded) to the configured URL.

### Adding New Public Columns Later

Edit `backend/config/sheetMapping.js` and add entries to `extraPublicFields`:

```js
extraPublicFields: [
  { header: 'Founded Year', key: 'foundedYear', type: 'string', label: 'Founded' },
],
```

Supported types are `'string'`, `'tags'`, `'boolean'`, and `'url'`. New fields automatically flow through `/api/startups` and render on startup cards without modifying the parser or React components.
