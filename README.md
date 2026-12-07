# Pramaan Directory — Official Indian Doctors & Advocates Fetch & Redirect Framework

A dynamic, auto-updating web directory and official-source fetch/redirect framework showcasing publicly verified **Indian Doctors** and **Indian Senior Advocates / Jurists** across **300+ Indian cities**, complete with **Dark Mode**, modular government/public connectors, live client-side registry fetching, and automated GitHub Actions updates.

## Scale & Coverage
- **Doctors**: 350+ verified Indian doctors & surgeons across **100+ Indian cities** (combining curated surgical milestone profiles with verified public medical records).
- **Lawyers & Advocates**: 1,640+ verified Senior Advocates and jurists across **280+ Indian cities**, including the official **Supreme Court of India** cumulative Senior Advocates list (`sci.gov.in`) and High Court records.
- **1-Click Official Redirects**: Every record links directly to its official government/court PDF, hospital profile, or public registry, alongside an integrated **Official Gov Fetch & Redirect** hub.

## Features
- **Official Gov Fetch & Redirect Framework**:
  - **Official Portal Redirects**: Instant redirects (with city/name context) to **NMC Indian Medical Register (IMR)**, **ABDM Healthcare Professionals Registry (HPR)**, **ABDM Health Facility Registry (HFR)**, **data.gov.in**, **Supreme Court of India Senior Advocates**, **eCourts India**, **Bar Council of India**, and **Indian Kanoon**.
  - **Live Client-Side Fetchers**: Query **Wikidata India SPARQL** by city/profession or connect directly to **Open Government Data (`api.data.gov.in`)** datasets from the browser and merge records into the directory.
  - **Modular CLI / CI Connectors** (`scripts/connectors/`):
    - `sci-senior-advocates.mjs` — Discovers, downloads, and parses the official Supreme Court of India Senior Advocates PDF using a zero-dependency Node.js PDF CMap extractor (`scripts/lib/pdf-text.mjs`).
    - `wikidata-india.mjs` — Queries verified Indian doctors and lawyers with normalized Indian city names (`scripts/lib/city-normalizer.mjs`).
    - `data-gov-in.mjs` — Connects to `api.data.gov.in/resource/{resourceId}` when `DATA_GOV_API_KEY` and resource IDs are configured in `data/feeds.json`.
- **Light & Dark Mode**: Automatic system theme detection (`prefers-color-scheme: dark`), persistent Sun/Moon toggle, and adaptive Chart.js colors.
- **Dynamic Auto-Sync**: Automatic background refresh (`1m`, `5m`, `15m`, `30m`, or `Off`), tab-focus/network-reconnect sync, custom remote JSON feed support, `.json` file import, and `data/directory-bundle.js` offline fallback.

## Project Structure
- `index.html` — Frontend directory, Dark Mode, Live Auto-Sync, and Gov Fetch & Redirect UI
- `data/doctors.json` — Verified doctors dataset
- `data/lawyers.json` — Verified Senior Advocates & jurists dataset
- `data/directory-bundle.js` — Pre-built JS bundle for offline / `file://` support
- `data/feeds.json` — External JSON feeds and `data.gov.in` resource configuration
- `data/meta.json` — Record counts, city counts, and connector sync metadata
- `scripts/update-directory.mjs` — Orchestrator running all official connectors
- `scripts/connectors/` — Pluggable source adapters (`sci-senior-advocates.mjs`, `wikidata-india.mjs`, `data-gov-in.mjs`)
- `scripts/lib/` — Shared utilities (`city-normalizer.mjs`, `pdf-text.mjs`)
- `.github/workflows/auto-update.yml` — Scheduled daily GitHub Actions auto-update workflow

## Running Locally
Serve over HTTP so browser `fetch()` syncs with `data/*.json`:
```bash
npx serve .
```
Refresh datasets from all official connectors (Node.js 18+):
```bash
node scripts/update-directory.mjs
```
Optional: include Open Government Data (`data.gov.in`) resources configured in `data/feeds.json`:
```bash
DATA_GOV_API_KEY=your_key node scripts/update-directory.mjs
```

## Publish on GitHub Pages
1. Push the repository (`index.html`, `data/`, `scripts/`, `.github/`, `README.md`) to GitHub.
2. Go to **Settings → Pages → Build and deployment**, select **Deploy from a branch** (`main` / `/ (root)`), and save.
3. Enable **Read and write permissions** under **Settings → Actions → General → Workflow permissions** so the daily workflow automatically commits updated `data/*.json` and `data/directory-bundle.js`.
