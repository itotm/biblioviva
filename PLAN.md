# BiblioViva — Implementation Plan

> **Status:** the plan in force; its history is in git.
> **Audience:** an LLM coding agent that will build the software, plus the project owner who reviews decisions.
> **Language:** this document and all code/docs are in English; the product UI is in Italian.
> **Open questions:** collected in §11, numbered `Q1…`; a question is ticked once the owner has answered it. New doubts get a new number there.

BiblioViva is a lean, self-hosted library management system for a **school library** (up to ~10 000 books, ~1 000 patrons). It is inspired by Koha's bibliographic-record/item split and circulation model, but radically simplified. It is a **staff-only** tool (no public catalogue, no patron accounts). It runs as a single container (linux/amd64 and linux/arm64) or, on a Windows or Linux desk computer, as one installed program (§3.21), is reachable over Tailscale with HTTPS (needed for phone cameras), and is built with Bun, TypeScript, Svelte 5 (runes only), SvelteKit 3 (remote functions), Tailwind CSS 4, Skeleton v5, and SVAR DataGrid, on top of Bun's built-in SQLite. The UI is available in Italian and English.

---

## 0. How to use this plan (rules for the executing agent)

1. **Read §1–§4 before writing code.** §2 pins versions, §3 fixes the architecture, §4 fixes the data model. Do not deviate silently.
2. **Execute phases in order (§5)**, with these exceptions: Phase 11 (configuration from the admin UI) is required for the 0.9.0 release and is carried out **after Phase 8 and before Phase 9**, so the hardening, documentation and release of Phase 9 cover it (owner decision); Phase 12 (configurable barcodes and school structure) is also required for 0.9.0 and runs **after Phase 11 and before the remaining steps of Phase 9** (Q98); Phase 13 (photo census from class pictures) follows Phase 12 on the same terms (Q103). The numbers never change, even when a step runs out of its place: commits and `docs/STATUS.md` cite them (ADR-030). Inside a phase, steps are ordered by dependency. A step may start when everything in its *Depends on* list is done.
3. **A step is done only when** all its acceptance criteria hold, the tests required by §7 exist (unit tests for every service or pure module touched, a Playwright spec for every user-facing flow touched) and `bun run check`, `bun run lint`, `bun run test`, `bun run test:e2e` pass. Then tick the step's checkbox in this file and in `docs/TODO.md` (the short checklist of what is left, kept in step with this plan), append a line to `docs/STATUS.md`, and commit with `phase X.Y: <summary>` (one commit per step, smaller is fine).
4. **Never take product decisions on your own.** If a step touches an open question in §11 that is still unresolved, apply the question's *default*, and record it in `docs/DECISIONS.md` as an ADR (context / decision / consequences).
5. **Use only dependencies listed in §2.** Adding another one requires an ADR entry. The "avoid" list in §2.8 is binding. **Every dependency in `package.json` is pinned to an exact version** (no `^`, `~` or ranges), `bun.lock` is committed, and upgrades are deliberate, separate commits: the goal is full reproducibility.
6. **Remote functions are experimental** (SvelteKit 3 is stable, but remote functions are still marked experimental). When an API in this plan does not match the installed version, the official docs win (https://svelte.dev/docs/kit). Record every discrepancy in `docs/DECISIONS.md`.
7. **Languages:** code, comments, commit messages and docs in English. UI strings in Italian **and** English from day one through sveltekit-i18n JSON dictionaries (`src/lib/i18n/{it,en}/*.json`), both complete for every screen (§3.16). No hardcoded UI text in components.
8. **Privacy:** patrons are mostly minors. Never log names, photos or card numbers. Never commit real data. Seed data is synthetic.
9. **Lean by default:** server-side rendering first; client-side JS only where interaction needs it; heavy libraries (barcode scanner WASM, OpenCV) are lazy-loaded only on the pages that use them (§3.14 budgets).
10. **Version drift:** before starting each phase, check for newer *patch* releases of the pinned packages (especially `drizzle-orm@rc` and `drizzle-kit@rc`) and update the pins; never jump a major version without an ADR.
11. Items marked **[VERIFY]** are facts the plan could not confirm; check them when you reach that step and record the outcome.
12. **UX and visual design:** follow §3.18 on every screen. Light theme only (no dark mode anywhere), colourful and icon-rich, one design system; every new screen reuses the documented layout patterns and the icon map, and is checked against the living style guide (`/dev/ui`).
13. **`CLAUDE.md`** in the repository root summarises these rules for the coding agent; update it whenever a rule in this plan changes.
14. **Documentation for the school is written for non-technical readers**, in Italian first and English as a faithful mirror (setup guides of 8.7, admin and operator guides, user manual): numbered steps, one action per step, **screenshots generated from the app** with the demo data, never taken by hand (§3.23; the pages BiblioViva does not draw, such as the Tailscale admin console, are mocks drawn in the repository and taken the same way, ADR-046), links to the official pages of the tools (Tailscale, Docker, Raspberry Pi Imager) instead of paraphrasing them, plain words with a glossary. Technical documentation (`docs/deploy.md`, `config-reference.md`, authoring guides) stays in English.
15. **No dates or history in the plan, the documents and code comments.** They describe the current state, never when or in which order something was decided or changed; history lives in git, in the Date column of `docs/STATUS.md` and in the ADR titles of `docs/DECISIONS.md`. Dates that are data (example codes, holidays, sample calendars) are fine. A new step or phase takes the next free number, and rule 2 says when it runs.

---

## 1. Requirements summary and constraints

### 1.1 Functional scope (v1)

**Versions (owner decision).** The complete version described by this plan is released as **0.9.0**; **1.0.0** follows only after a few months of field testing at the school and the fixes it brings. "v1" in this plan names the scope of this plan (released as 0.9.0).

| Area | Requirements (from the owner) |
|---|---|
| Catalog | Bibliographic records (`biblio`) and physical copies (`item`) à la Koha, with few essential fields (§4). ISBN scanning with the phone camera, automatic metadata lookup via **Z39.50** (OPAC SBN pre-configured), cover photo with perspective straightening, item barcodes `YYYY-NNNNC` (Q7). School-library classification: fiction with a genre (favole, gialli, avventura, …) and, for primary schools only (config flag), an associated class; non-fiction with a very simple Dewey-like taxonomy of 1–2 levels; every genre and taxonomy node has an image (§3.17). |
| Labels | Template-based printing, like the cards, of internal barcode labels and spine bands ("fascette") for books, constrained by the size of the adhesive label sheets in use. The default reproduces the library's current printout: for each book a spine band and a barcode label stacked as one unit on a 70 × 48 mm label sheet (3 × 6, 9 books per A4), see §3.12 and `docs/reference/labels/`. |
| Print lists | Lists of patrons and lists of books defined easily from the UI (search, class, grid selection, scanning, quick filters), saved with a name and used as the source for printing cards and barcode/spine labels (§3.12, 2.8, 3.8). |
| UX | Simple, modern, easy to use yet powerful, pleasant to look at; strictly light theme with colours and icons (Lucide). Koha's dated and complicated interface is the anti-pattern (§3.18). |
| Tables and exports | Data tables with sorting, filtering, selection and virtual scrolling; every table exportable to CSV and ODS (§3.19). |
| Storage | Two container volumes: `/config` (configuration, reports, templates, classification images) and `/data` (database, photos and covers, imported files history, backups) (§3.20). Automatic daily database backup scheduled with a cron expression. |
| Platforms | Chromium is the browser of every everyday test run, and `bun run test:browsers` runs the suite on Firefox and WebKit too before 1.0 (owner decision, Q110); "mobile" means the same Chromium at a phone-sized viewport (412 × 915 CSS px, the size a recent phone reports regardless of its physical resolution), never a device emulator or a real device in CI (Q77). Container images for linux/amd64 and linux/arm64 only (32-bit excluded, §3.21, Q63). |
| Patrons | Students (class + section) and teachers. Card with barcode (counter + check digit, Q8). Photo (ID-style) taken from a phone in a dedicated census page. Card printing from an HTML template with database placeholders. Import of students (with class and section) and teachers from the CSV exported by the school register, with a start-of-year synchronisation mode (2.6). Admin-started class upgrade. Immediate anonymization of removed students (2.9, 7.1). |
| Circulation | Checkout by scanning the patron card (or typing a part of the name in the same field) and then the item barcodes (multiple items). Check-in. Renewals with configurable loan length and max renewals. Calendar with weekends and holidays. |
| Calendar | The days the library is closed (weekends, holidays, breaks), which drive the due dates, and **notable dates** that the staff write for everyone: a reading in a class, the deadlines of the bookmark contest, a meeting with an author (§3.8, step 9.25, Q125). |
| Class visits | For the schools where a class comes to the library with its teacher on fixed days (**off by default**, `circulation.classVisits`): a weekly timetable of the visits of the classes, single visits cancelled or moved, the desk working class by class, loans due at the class's visit on request, a register of the visits made (§3.8, step 9.70, Q170–Q176). |
| Reports | Predefined queries defined in JSON files (extensible). Statistics on loans (by class and section), patrons, books. |
| Notes | "Segnalazioni": short notes like post-its that any staff account can leave for the others and for the administrator; only the administrator archives them and puts some at the top of the dashboard (owner request, step 9.18, Q113). |
| Roles | `admin` sees/does everything; separate operator accounts for circulation, cataloging, membership/cards (Q10). Operator accounts are defined in `config.json` and are normally shared per role (Q20); students and teachers are the only patron types and live in the database (Q11). |
| Config | A folder of JSON files (§3.6), every setting editable from the admin UI (Phase 11). |
| Testing | Everything tested; Playwright is the owner's preferred framework (§7). |
| Localization | Italian and English supported from the start; one language for the whole installation (UI and printed material), set in `ui.locale` by the first-run wizard or the configuration, no per-user setting (Q52); simple, non-invasive library (sveltekit-i18n) (§3.16). |
| Audience | Staff only. No public or patron-facing interface: no OPAC, no self-service, no patron accounts (§3.15). |
| Cards | HTML templates with in-app preview; credit-card size; barcode, photo, texts and background image; front and back printed side by side, then cut and folded on the short edge, 4–5 per A4 sheet, or on the two sides of the sheet by a printer that prints both sides, 10 per A4, with a calibration of the backs (§3.12, step 9.27, Q127). |
| Platform | Web app, desktop + mobile. Container for x64 and arm64; an installer for Windows and an AppImage for Linux desk computers (§3.21). Tailscale integration with HTTPS. |
| Size | ≤ 10 000 books, ≤ 1 000 patrons; must be lean and fast. |

### 1.2 Non-negotiable technical constraints

- Bun runtime with `bun:sqlite` (no external DB server, no native npm add-ons).
- TypeScript everywhere; Svelte 5 **runes only**; SvelteKit **3** with **remote functions**.
- Tailwind CSS 4 (required). Skeleton v5 (Tailwind 4 design system + Svelte components on Zag.js state machines) as the UI kit (Q1 resolved).
- SVAR DataGrid for tables.
- Latest stable release of every dependency (no beta), except Drizzle 1.0 which is explicitly accepted as RC (SvelteKit 3 was too until its stable 3.0.0).
- Single OCI image for `linux/amd64` and `linux/arm64` (32-bit platforms: see §3.21).
- Exact version pins for every dependency; latest stable releases (Drizzle 1.0 RC is the accepted exception, Q4; SvelteKit 3 RC was until 3.0.0, Q3).
- Target browser: Chromium, desktop and phone-sized viewport (Q77). Other browsers best effort.

### 1.3 Repository state at the start

- `PLAN.md`, `CLAUDE.md`, `README.md` + `README.it.md`, `LICENSE` (**GPL-3.0-or-later**, see Q24), `docs/reference/` (current printouts and Koha classification list), and a `.gitignore` for .NET projects (to be replaced). No code yet.
- Development host: Fedora, `podman 5.8.4`, `bun 1.4.5`, `node 25.8.0` available (Node is used only by the Playwright runner, Q37).

---

## 2. Technology stack

Legend: ✅ verified from the npm registry or the official docs · ⚠️ decision pending (see §11).

### 2.1 Runtime and framework

| Package | Version | Notes |
|---|---|---|
| `bun` | **1.4.5** ✅ | First Rust-based release line (1.4.0). Ships `Bun.Image`, `Bun.cron`, `Bun.password`, `node:sqlite` backup API, Temporal. Required ≥ 1.4 by adapter-bun. |
| `svelte` | **5.61.1** ✅ | `await` in components still behind `compilerOptions.experimental.async` (required by remote functions). No Svelte 6 published. |
| `@sveltejs/kit` | **3.5.3** ✅ | Docs: https://svelte.dev/docs/kit. Peers: vite ^8.0.12, svelte ^5.57.1, **typescript ^6 or ^7.1**, vite-plugin-svelte ^7. |
| `@sveltejs/adapter-bun` | **1.0.3** ✅ | Official adapter (SvelteKit 3 only, Bun ≥ 1.4). Build `bun run --bun build`, run `bun ./build`. Supports `compile` for a single executable. It builds the server with Vite and leaves the packages under `dependencies` external (`sveltekit-i18n`'s `.svelte.js` core would run uncompiled, `$state is not defined`); a build-only plugin in `vite.config.ts` bundles every package, so the image needs no node_modules (ADR-020). |
| `@sveltejs/vite-plugin-svelte` | **7.3.3** ✅ | `runes: true` forced on project files only through `compilerOptions.runes` as a function. |
| `vite` | **8.4.4** ✅ | Rolldown is the default bundler. |
| `typescript` | **6.0.3** ✅ | SvelteKit 3 and `svelte-check` accept TS 6 or 7.1; `typescript-eslint` still stops below 6.1. TS 7.0.2 (Go port) can be added later under an alias for `tsgo` (optional, Q3). |
| `svelte-check` | **4.8.1** ✅ | |
| `sveltekit-i18n` | **3.5.1** ✅ (runes core since 3.0.0) | i18n built for SvelteKit: JSON dictionaries, Curly parser with modifiers, per-route lazy loaders, documented per-request server instance for SSR; peer `svelte >=5`; bundles `@sveltekit-i18n/base` 3.4.1 (linear merge, ADR-019) and `parser-curly` 3.3.1 (§3.16, Q19). |
| `valibot` | **1.6.0** ✅ | Standard Schema validation for remote functions, config, reports. |

### 2.2 UI

| Package | Version | Notes |
|---|---|---|
| `tailwindcss`, `@tailwindcss/vite` | **4.3.5** ✅ | |
| `@skeletonlabs/skeleton` | **5.0.7** ✅ | Design system for Tailwind 4: themes (`data-theme`), presets, typography, form styles. Documented minimums: Tailwind 4, Svelte 5, SvelteKit 2 (verified with the SvelteKit 3 RC in step 0.3). |
| `@skeletonlabs/skeleton-svelte` | **5.0.7** ✅ (peer `svelte ^5.40`) | Functional components on **Zag.js 1.49** state machines: Dialog, Toast, Combobox, Listbox, Menu, Popover, Tooltip, Tabs, Accordion, Collapsible, Pagination, Progress, Switch, Slider, Radio/Toggle group, Tags input, File upload, Date picker, Steps, Avatar, Tree view, Rating, QR code, Carousel. |
| `@svar-ui/svelte-grid` | **2.7.7** ✅ | Renamed from `wx-svelte-grid`. MIT, Svelte 5, virtual scrolling, inline editing, sorting/filtering, responsive + touch, CSV export, print. Theme `Willow` (light; `WillowDark` never used). Locales: `@svar-ui/grid-locales`. Confirmed as the data-table choice in §3.19. |
| `chart.js` | **4.6.3** ✅ | Charts for statistics (Q2 resolved: simplest and light enough when only the bar, line and doughnut controllers are registered and the chunk is lazy-loaded on report pages). Do **not** use ApexCharts (license). |
| `@fontsource-variable/inter`, `@fontsource-variable/jetbrains-mono` | **5.3.2** / **5.3.1** ✅ | The type of the app, the home page and the documentation (ADR-044): Inter for text, JetBrains Mono for codes, variable fonts under the SIL Open Font License 1.1, served by BiblioViva itself (hashed files, subsets by unicode range), never from another site. Print templates name their own fonts. |
| `@lucide/svelte` | **1.92.0** ✅ (peer `svelte ^5`) | Lucide icons as Svelte components, imported per icon (`import Book from '@lucide/svelte/icons/book'`) so only used icons are bundled; no runtime fetch (works offline). Owner's choice (Q62 resolved): Lucide directly, no Iconify. |
| `barcode-detector` ⚠️ | **3.2.6** ✅ (uses `zxing-wasm` 3.1.9) | Camera scanning (EAN-13 ISBN, Code 128 new cards/items, Code 39 legacy cards/labels). Ponyfill of the BarcodeDetector API; native API is unusable on iOS/Firefox/Windows. Alternative `@zxing/browser` 0.2.1 (Q5). |
| OpenCV.js ⚠️ | official build **5.0.0**: the `js/bin/opencv.js` of the GitHub release archive `opencv-5.0.0-docs.zip` (docs.opencv.org/5.0 serves a pre-release snapshot), vendored in `src/lib/vision/vendor/` (~16.2 MB) and imported as a hashed asset, so the adapter serves it precompressed (~3.3 MB brotli) with an immutable cache header | Cover straightening (Q6, ADR-022). Types from `@techstark/opencv-js` 5.0.0-release.1 (dev dependency only). Lazy-loaded. |

### 2.3 Data

| Package | Version | Notes |
|---|---|---|
| `bun:sqlite` | bundled SQLite **3.53.2** ✅ | FTS5, JSON, R*Tree enabled on Linux. WAL mode. `VACUUM INTO` for backups. |
| `drizzle-orm` | **1.0.0-rc.5** ✅ (`rc` tag; exports `./bun-sqlite` and `./bun-sqlite/migrator`) | Owner's choice (Q4 resolved): the 1.0 release candidate the official docs default to; pinned exactly, moved to 1.0.0 when GA. Held at rc.5: rc.6 reads every mapped query with `safeIntegers`, so the integers of raw `sql` columns (counts, sums) come back as `BigInt` (50 unit tests fail); the move needs those columns typed (`.mapWith(Number)`) first. |
| `drizzle-kit` | **1.0.0-rc.5** ✅ (`rc` tag) | `generate` migrations (v1 layout: DDL snapshots, no `journal.json`), applied at startup with `migrate()` from `drizzle-orm/bun-sqlite/migrator`. |

### 2.4 Domain libraries

| Package | Version | Notes |
|---|---|---|
| `@bwip-js/generic` (bwip-js) | **4.11.4** ✅ | Pure JS barcode SVG generation (Code 128, Code 39, EAN-8/13) on the server. |
| `marcjs` | **3.0.3** ✅ | ISO 2709 / MARCXML parser, format-agnostic (UNIMARC OK), UTF-8. Alternative: `@natlibfi/marc-record-serializers` 11.0.5. |
| `yaz` (Debian package, **not npm**) | trixie **5.34.4** ✅ | `yaz-client` CLI driven from `Bun.spawn` for Z39.50 (§3.9, Q25). Available for amd64 and arm64. Fedora dev: `sudo dnf install yaz`. |
| `papaparse` | **5.7.2** ✅ | CSV import/export (Bun has no CSV parser). |
| `mustache` | **4.2.0** ✅ | Logic-less templates for cards/labels (safe for non-programmers; auto-escaping). |
| `fflate` | **0.8.4** ✅ | Zero-dependency zip writer used by the ODS exporter (§3.19). |
| `date-fns` + `@date-fns/tz` | **4.4.0** ✅ / **1.5.0** ✅ | Date math and time-zone-aware "today" on client and server (Temporal is native in Bun 1.4 but not in Safari). |
| `@faker-js/faker` (dev) | **10.6.0** ✅ | Synthetic Italian seed data. |

### 2.5 Tooling

| Package | Version |
|---|---|
| `sv` (Svelte CLI) | **1.0.0-next.7** (`sv@next`, scaffolds SvelteKit 3) ✅ |
| `vitest` | **5.1.2** ✅ (the `server` project in worker threads: the process pool's watchdog needs `child.channel.unref()`, missing in Bun) |
| `@playwright/test` | **1.66.0** ✅ (E2E backbone, visual regression of print layouts; a11y via `@axe-core/playwright` **4.14.1** ✅) |
| `@vitest/browser`, `@vitest/coverage-v8` | 5.1.x (same as vitest) ✅ |
| `@vitest/ui` | 5.1.x (same as vitest; HTML report only, ADR-021) |
| `eslint` / `eslint-plugin-svelte` | **10.17.0** / **3.24.1** ✅ |
| `prettier` / `prettier-plugin-svelte` / `prettier-plugin-tailwindcss` | **3.10.3** / **4.2.0** / **0.8.1** ✅ |
| `pagefind` | **1.6.0** ✅ (the search of the documentation site, Q134, ADR-045: the index of each language built by `scripts/site-build.ts`, its interface loaded when the search opens; prebuilt binaries per platform, no build step) |

### 2.6 Deployment

| Component | Version | Notes |
|---|---|---|
| Base image `oven/bun` | **1.4.5-slim** (build stage) and **1.4.5-distroless** (runtime, Debian trixie) ✅ | Multi-arch (amd64+arm64), non-root user `bun` (uid 1000). Runtime: `yaz-client` with only its linked libraries and a static BusyBox shell, both from Debian trixie packages (ADR-020); healthcheck with `bun -e`. Alpine variant cannot install `yaz`. |
| `tailscale/tailscale` | **v1.106.6** ✅ | Sidecar container with `tailscale serve` (HTTPS :443 → app :3000). |
| Bun single executables | the pinned `bun` | The native packages (Q149, ADR-057): `adapter-bun`'s `compile` option puts the runtime, the server and the page assets in one file per target — `bun-windows-x64-baseline`, `bun-linux-x64-baseline`, `bun-linux-arm64` —, cross-compiled from Linux; the baseline targets run on CPUs without AVX2 (9.56). |
| NSIS | 3.x [VERIFY: the latest stable] | The Windows installer, built on Linux with `makensis` (9.57). zlib licence. |
| WinSW | 2.x [VERIFY: the latest stable 2.x; it needs the .NET Framework 4 that Windows 10 and 11 include] | BiblioViva as a Windows service (9.57). MIT. |
| YAZ for Windows | **5.38.1** (Index Data, `pub/yaz/win64/`) [VERIFY: the DLLs `yaz-client.exe` needs] | `yaz-client.exe` in the Windows package (9.57). Revised BSD. |
| `appimagetool` and the static type-2 runtime | [VERIFY: a pinned release] | The Linux AppImage (9.58); the target needs no `libfuse2`. |
| `dpkg-deb` | the host's `dpkg` [VERIFY: on the CI runner and on the development machine] | The Debian package (9.62); `lintian` checks it. |
| GitHub Actions | `docker/build-push-action@v7`, `setup-buildx@v4`, `setup-qemu@v4`, `login@v4`, `metadata@v6`, `actions/checkout@v7` ✅ | arm64 hosted runners (`ubuntu-24.04-arm`) are free for public repos. |

### 2.7 External services

| Service | Parameters | Notes |
|---|---|---|
| **OPAC SBN Z39.50** ✅ | host `opac.sbn.it`, ports `2100` (or `3950`), database `nopac`, syntaxes UNIMARC / MARC21 / SUTRS, charset UTF-8, anonymous, Bib-1 (ISBN `1=7`, title `1=4`, author `1=1003`, any `1=1016`). Records are returned **one at a time** (`show 1+1`, `show 2+1`, …). Avoid diacritics in queries. Contact `ic-cu.opacsbn@cultura.gov.it`. | No SRU exists. Undocumented JSON gateway `https://opac.sbn.it/opacmobilegw/search.json?isbn=…` exists (Q26). |
| Open Library (optional) | `https://openlibrary.org/isbn/{isbn}.json`, covers `https://covers.openlibrary.org/b/isbn/{isbn}-L.jpg?default=false` | 3 req/s with identifying `User-Agent`; covers by ISBN limited to 100 req / 5 min / IP (Q26, Q27). |
| Google Books (optional metadata; **default cover provider**) | `https://www.googleapis.com/books/v1/volumes?q=isbn:<isbn13>&country=IT` → `items[0].volumeInfo.imageLinks.thumbnail` (~128 px, `zoom=1`); larger image with `https://books.google.com/books/content?id=<volumeId>&printsec=frontcover&img=1&zoom=2` (the size is undocumented and is checked on download); unauthenticated calls are answered HTTP 429 with a daily quota of 0, so an API key is needed in practice — the `GOOGLE_BOOKS_API_KEY` environment variable, a secret that never goes in the configuration (the provider reports `rate_limited` next to the other results when the key is missing). | Q26, Q27. |
| Amazon cover images (optional, **second cover provider**) | undocumented URL pattern `https://images-na.ssl-images-amazon.com/images/P/<ISBN10>.01.LZZZZZZZ.jpg` (a 1 × 1 GIF means "no cover", handled as a miss); no API, no published terms for this use, may break at any time | Q27: enabled by default at the owner's request, easy to disable. |

### 2.8 Do not use (binding)

`lucia` (deprecated), `@oslojs/crypto` (deprecated), `html5-qrcode` (maintenance mode), `node-zoom2` / any node-gyp add-on (breaks Bun and multi-arch), `apexcharts` (non-MIT license since 5.2), `exceljs` (stalled) and `xlsx` from npm (frozen at 0.18.5), `sharp` (native; `Bun.Image` replaces it), `jsmarc` (GPL-3, license mismatch, see Q24), `quagga` (dead), `@catdadcode/svelte-adapter-bun` (dead), `svelte.config.js` (removed in SvelteKit 3), `@inlang/paraglide-js` (rejected by the owner as too invasive), `flowbite-svelte`/`flowbite` (superseded by Skeleton, Q1), `svelte-i18n` (superseded by sveltekit-i18n, Q19), `daisyui` (CSS-only, less complete than Skeleton for interactive components; never mix two Tailwind design systems), `@iconify/*` and `unplugin-icons` (icons come directly from `@lucide/svelte`), `xlsx`/`exceljs` (exports are CSV and ODS, §3.19), any dark-mode code path (light theme only, §3.18), Tauri, Electron and Flatpak for the native packages (the browser in app mode is the window; Flathub accepts neither console software nor prebuilt binaries; Q149, ADR-057).

---

## 3. Architecture

### 3.1 Overview

```
 phones / PCs on the tailnet
        │ https://biblioviva.<tailnet>.ts.net  (Let's Encrypt cert issued by tailscaled)
        ▼
 ┌────────────────────────── compose stack ──────────────────────────┐
 │  tailscale sidecar  ──serve──►  127.0.0.1:3000  app container      │
 │  (tailscale/tailscale)          shared netns   (oven/bun:1.4.5-    │
 │                                                 distroless         │
 │  TS_SERVE_CONFIG=serve.json                     + yaz-client)      │
 │                                                    │               │
 │                                    SvelteKit 3 SSR + remote fns    │
 │                                    bun:sqlite (WAL) ── /data/db    │
 │                                    uploads, imports ── /data/…      │
 │                                    backups ─────────── /backups     │
 │                                    config.json ─────── /config      │
 │                                    reports, templates, pictograms ── /config/…
 │                                    yaz-client ──TCP──► opac.sbn.it:2100
 └────────────────────────────────────────────────────────────────────┘
```

One process, one SQLite file, three volumes (`/config`, `/data` and `/backups`, §3.20). No queue, no cache server, no external auth provider. An optional third container (`offsite`, rclone) copies the backups off-site (1.9).

### 3.2 Repository layout

```
biblioviva/
├── PLAN.md                     # this file
├── README.md
├── LICENSE
├── package.json  bun.lock  vite.config.ts  tsconfig.json  drizzle.config.ts
├── eslint.config.js  .prettierrc  .editorconfig  .dockerignore  .gitignore
├── src/
│   ├── app.html  app.css  app.d.ts  hooks.server.ts  hooks.client.ts  env.ts  params.ts
│   ├── lib/                    # imported as #lib/...  (SvelteKit 3 convention)
│   │   ├── server/             # server-only (never imported by client code)
│   │   │   ├── config/         # loader + Valibot schema + defaults
│   │   │   ├── db/             # schema.ts, client.ts, migrate.ts, fts.ts, seed.ts
│   │   │   ├── auth/           # sessions, passwords, rbac
│   │   │   ├── services/       # patrons.ts, catalog.ts, classification.ts, circulation.ts, calendar.ts, reports.ts, cards.ts, labels.ts, imports.ts, media.ts, backup.ts, audit.ts, anonymize.ts
│   │   │   ├── z3950/          # yaz-client driver, query builders, target config
│   │   │   ├── marc/           # ISO2709 parsing + UNIMARC → BiblioDraft mapping
│   │   │   ├── metadata/       # provider chain (sbn, openlibrary…), cache
│   │   │   └── barcodes/       # Luhn, YYYY-NNNN sequence, SVG rendering
│   │   ├── remote/             # *.remote.ts  (remote functions; NOT under server/)
│   │   ├── components/         # DataGrid.svelte, BarcodeInput.svelte, CameraCapture.svelte, …
│   │   ├── ui/                 # icons.ts (icon map), patterns: PageHeader, ListToolbar, FormLayout, DetailLayout, EmptyState, StatusBadge, Loading
│   │   ├── scanner/            # lazy-loaded barcode-detector wrapper
│   │   ├── vision/             # lazy-loaded OpenCV.js loader + cover dewarp
│   │   ├── shared/             # isomorphic pure code: isbn.ts, calendar-core.ts, formats.ts
│   │   └── i18n/               # index.ts (sveltekit-i18n config + client instance), server.ts (per-request helpers), it/*.json, en/*.json (one file per namespace)
│   └── routes/
│       ├── (auth)/login
│       ├── (app)/              # authenticated area with app shell layout
│       │   ├── dashboard, circulation/{checkout,checkin,overdues}, patrons/..., census, print-lists/[id],
│       │   ├── catalog/..., cataloging/new, reports/..., admin/{users,audit,backups,rollover,anonymize}
│       ├── (print)/print/...   # print layouts (cards, labels, slips) without app chrome
│       ├── media/[...]/+server.ts   # protected file serving (photos, covers)
│       └── healthz/+server.ts
├── static/                     # favicon, manifest (OpenCV.js is vendored in src/lib/vision/vendor/, lazy)
├── config/                     # the shipped configuration, copied into CONFIG_DIR on first run (config.json itself is written by the first-run wizard, 1.11):
│   ├── config.example.json, classification.json, classification/images/ (generated pictograms), school-presets/
│   ├── reports/                # built-in report definitions (*.json)
│   └── {cards,labels,slips}/templates/<name>/  # template.json, the faces (front.html+back.html | top.html+bottom.html | label.html | slip.html), style.css, assets/; labels/stocks/*.json
├── local/                      # dev CONFIG_DIR and DATA_DIR (gitignored, §3.20)
├── docker/                     # Dockerfile, compose.yml, tailscale/serve.json, .env.example
├── packaging/                  # the native packages (ADR-057): windows/ (the NSIS script, WinSW's XML, 9.57), appimage/ (AppRun, the desktop entry, 9.58); built into dist/ (gitignored)
├── scripts/                    # seed.ts, backup.ts, hash-password.ts, import-images.ts, z3950-test.ts
├── setup.sh                    # guided installer for non-technical administrators (8.7)
├── site/                       # documentation site (§3.23, 9.7): assets/ (the mock's stylesheet, logo), .shots/ (generated screenshots, gitignored), dist/ (the built site, gitignored), CNAME; built by scripts/site-build.ts
├── tests/                      # e2e/ (Playwright specs + page objects), fixtures/ (.mrc, CSVs, images, fake-camera video), snapshots/ (visual baselines)
└── docs/                       # setup/{setup.it.md,setup.md,img/} (non-technical guides, 8.7), reference/{labels,cards,overdues,classification}/ (current printouts, layout descriptions, Koha CCODE list and pictogram sheet), manual/{it,en}/ (user manual, one Markdown file per chapter, 9.5), STATUS.md, DECISIONS.md, admin-guide.it.md, operator-guide.it.md, config-reference.md, reports-authoring.md, templates-authoring.md, deploy.md
```

### 3.3 SvelteKit 3 conventions cheat-sheet (differences from SvelteKit 2)

Source: https://svelte.dev/docs/kit/migrating-to-sveltekit-3.

- **No `svelte.config.js`.** Everything goes in `vite.config.ts`:
  ```ts
  import { sveltekit } from '@sveltejs/kit/vite';
  import adapter from '@sveltejs/adapter-bun';
  import tailwindcss from '@tailwindcss/vite';
  import { defineConfig } from 'vite';

  export default defineConfig({
    plugins: [
      tailwindcss(),
      sveltekit({
        adapter: adapter({ precompress: true }),
        compilerOptions: { experimental: { async: true } },
        experimental: { remoteFunctions: true },
        csrf: { trustedOrigins: [] } // filled from env in Phase 8
      })
    ]
  });
  ```
  Force runes mode on project files only (third-party components may still be legacy) through `compilerOptions.runes` as a function of the file name (verified in 0.2: `runes: ({ filename }) => node_modules ? undefined : true` in `vite.config.ts`).
- **`$lib` → `#lib`** (Node subpath imports in `package.json`: `"imports": { "#lib": "./src/lib/index.js", "#lib/*": "./src/lib/*" }`). `tsconfig.json` extends `$app/tsconfig`.
- `$app/environment` → `$app/env`; `$app/stores` removed → `$app/state`; `$env/*` → explicit env vars declared in `src/env.ts` (typed, validated).
- Route param matchers live in a single `src/params.ts` (`defineParams`, accepts Standard Schema).
- `invalidateAll()` → `refreshAll()`; `pushState/replaceState` → `goto(url, { shallow: true })`; `$app/paths` → `asset()` / `resolve()`.
- Internal links and `goto()` are typed against the routes (ESLint `svelte/no-navigation-without-resolve`): a raw `<a href>` or `goto()` takes `resolve("patrons/7?tab=card")` (a path without the leading slash, query allowed); the `href` of the UI components (`Button`, `Link`, `MenuItem`, `NavCard`…) is a `ResolvedPathname` — a route path like `"/patrons"` is accepted and checked — or, where offered, an outside address (`#lib/ui/href.ts`), opened with `rel="external"`. `paths.relative` is off, so `resolve()` gives absolute paths in server-rendered pages too.
- `error(status, message)` second argument is always a string; all errors go through `handleError` (validation errors carry `kind: 'validation'`).
- Cookies default to `path: '/'`. External redirects need `{ external: true }`. `csrf.checkOrigin` → `csrf.trustedOrigins`.
- Migration tool if ever needed: `npx sv@next migrate sveltekit-3 --tasks all --confirm`.

### 3.4 Remote functions conventions

Docs: https://svelte.dev/docs/kit/remote-functions (experimental).

- Files: `src/lib/remote/<domain>.remote.ts` (the filename must contain `remote`; must **not** be inside a `server/` directory). They import server-only services from `#lib/server/...`.
- Kinds: `query` for reads (pass every input as an argument; do not rely on `event.url`/`params` inside queries), `form` for HTML forms (progressive enhancement, file uploads via `v.file()` and `field.as('file')`), `command` for imperative mutations triggered by scans/buttons, `prerender` for static data. `query.batch` for lists that fan out.
- Validation: the first argument is a Valibot schema. Never accept unvalidated input.
- Authorization: first line of every handler is `const user = requireUser('loans')` (a **permission** name, §3.5; helper built on `getRequestEvent()`), which throws `error(401/403, …)`. There are **no** unauthenticated remote functions except `login`.
- Mutations refresh affected queries server-side (single-flight): `void getPatron(id).refresh()` inside the handler, or `command.updates(...)` on the client.
- Business logic lives in `#lib/server/services/*` as plain functions taking `(db, input, actor)`, or `(ctx, input, actor)` with a `ServerContext` (`#lib/server/context.ts`, a `Pick` of it when only part is needed) when they also need the configuration or the volumes. Remote functions are thin: validate → authorize → call service → return DTO. Services are unit-tested without HTTP.
- DTOs are plain JSON-serializable objects; dates are ISO strings; money is not used (no fines, Q15).

### 3.5 Authentication, sessions and roles

- **Staff accounts are defined in `config.json`** (`security.users[]`, Q20 resolved): `username`, `passwordHash` (argon2id, produced by `bun run auth:hash-password`; a plain `password` is accepted too but `config:check` and the admin dashboard warn about it), `roles`, `active`, optional `displayName`. Accounts are normally **shared per role** (`admin`, `prestiti`, `catalogo`, `tessere`), so the audit trail records the account, not the person (Q69 resolved: no operator-name tracking, not even optional). On startup and on every config reload the accounts are mirrored into `staff_user` (`source = 'config'`, upsert by username; accounts removed from the file are deactivated), so sessions, audit and permission checks work identically in every mode. Personal accounts, one per person with their roles, are made in the same file from Amministrazione → Account del personale; a password set by an administrator can be marked `mustChangePassword` (the person chooses their own at the first login, nothing else opens until then), and every account changes its own password from the account menu (step 9.51). Accounts kept in the database instead of the file (`security.auth.mode = 'database'`, `source = 'database'`) are Phase 10.1; who did what beyond the account name is deliberately not tracked. Staff accounts are separate from patrons; patrons never log in (staff-only product). Password hashing: `Bun.password.hash(pw, { algorithm: 'argon2id' })` (defaults m=64 MiB, t=2, p=1). Verification `Bun.password.verify`.
- Sessions: random 32-byte token (`crypto.getRandomValues`), stored **hashed** (SHA-256) in `session`, cookie `bv_session` (`HttpOnly; Secure; SameSite=Lax; Path=/`), sliding expiration (`security.sessionDays`, default 14). `hooks.server.ts` resolves the cookie to `event.locals.user` on every request.
- Login rate limiting: in-memory token bucket per IP and per username (5 attempts / 15 min), plus constant-time failure path.
- **Permissions are configurable (Q10 resolved).** The code knows a fixed list of *permissions*; *roles* are named bundles of permissions defined in `config.json` (`security.roles`, Appendix A) and a staff user holds one or more roles. Every check in the code uses a permission name, never a role name, so the owner can reshape roles without code changes.

| Permission | Grants |
|---|---|
| `loans` | checkout, check-in, renew, overdues and slips, read patrons (name, class, photo, active loans) |
| `patrons` | create/edit patrons, photos, census, cards, print lists of patrons |
| `patrons.import` | student and teacher import and synchronisation (removing the missing students also needs `anonymize`) |
| `catalog` | create/edit biblio and items, Z39.50 lookups, covers, classification, labels, print lists of items |
| `catalog.import` | catalogue import (CSV, UNIMARC) |
| `reports` | run reports and statistics, export tables |
| `anonymize` | removing (= anonymizing) patrons: manual removal, removal by the synchronisation, class upgrade leavers |
| `admin` | staff accounts page, configuration reload, backups, audit log, class upgrade (7.1), open-loans import, everything else |

Default roles shipped in `config.example.json`: `admin` (`*`), `circulation` (`loans`), `cataloging` (`catalog`), `membership` (`patrons`), `reporting` (`reports`); the import permissions belong to `admin` only by default, since the imports live in Administration → Importazioni (Q86), and a school may still grant them to another role. Reading the catalogue is implied by every role. `anonymize` is deliberately only in `admin` by default: a `membership` operator running the student synchronisation sees the students missing from the file but cannot remove them; an admin (or a role that includes `anonymize`) confirms the removal.

- Tailscale identity headers are **not** used for login (Q20 resolved): the app relies on its own password sessions only, whatever the network path.

### 3.6 Configuration (JSON)

- Location: `CONFIG_DIR` (default `./local/config` in dev, the dedicated `/config` volume in the container, §3.20). **The configuration is a folder, not one file** (Q78): `config.json` holds the short core sections; the bulky or copy-and-paste sections live in their own files and folders, merged at load time (step 2.4a):

  | Path in `CONFIG_DIR` | Contents | Merge rule |
  |---|---|---|
  | `config.json` | core sections (`library`, `catalog`, `barcodes`, `circulation`, `calendar`, `z3950`, `metadata`, `performance`, `photos`, `covers`, `privacy`, `backup`, `security`, `ui`, and optionally `cards`/`labels` defaults) | base document |
  | `<section>.json` (e.g. `classification.json`, `circulation.json`) | any top-level section kept in its own file | deep-merged over the same section of `config.json`; the fragment wins |
  | `calendar.<year>.json` | yearly holidays and closures | merged into `calendar` (existing rule) |
  | `labels/stocks/<id>.json` | one adhesive stock per file (`id` defaults to the file stem) | appended to `labels.stocks`, replacing the entry with the same `id` |
  | `cards/templates/<name>/`, `labels/templates/<name>/`, `slips/templates/<name>/` | one template per folder: `template.json` + Mustache HTML + `style.css` + `assets/` (§3.12) | discovered by folder, never merged into JSON; `cards.defaultTemplate`, `labels.templateByKind` etc. reference folder names |
  | `classification/images/` | pictograms of the taxonomy | referenced by `classification.json` |
  | `reports/<name>.json` | report definitions (§3.11) | discovered by file |

  Making a new template or stock means copying a folder or a file and editing it. `config:check`, the reload and the admin UI report every issue with the file it comes from, and Phase 11 writes each section back to the file it was read from. The shipped defaults mirror the same layout (`config/` in the repository: `config.example.json` + `classification.json` + `labels/stocks/` + `*/templates/`), and the first-run wizard writes only `config.json`.
- Loaded once at startup, validated with a Valibot schema (`#lib/server/config/schema.ts`); a **missing** `config.json` puts the app in setup mode (first-run wizard, 1.11); an **invalid** one makes the process exit with a readable error listing every problem. `bun run config:check` validates without starting the server.
- Hot reload: on `SIGHUP` or when the admin presses "Ricarica configurazione" (admin page) — no restart needed (Q14).
- **One archive format** (step 9.31): every archive the program writes — "Esporta configurazione", "Esporta tutto", the archive or backup of chosen parts — is one ZIP with `manifest.json` (app, version, date, library, the parts it holds), `db/biblioviva.db` (a snapshot cut to the chosen data), `uploads/` (photos, class pictures, covers) and `config/` (the files of the configuration folder, never `history/`), each present only for the parts asked for (11.12); "Esporta configurazione" is the archive of the configuration parts (`biblioviva-configurazione-YYYYMMDD-HHmm.zip`). One reader (`unpackArchive`, over the safe reader of `#lib/server/archive/read.ts`) takes every archive: safe paths, no links, only the entries the format knows, the size limits, BiblioViva's manifest. "Importa configurazione" takes any archive and applies its configuration parts (the database and the uploads are not even unpacked; an archive without configuration parts is refused with a readable message); "Ripristina" takes any archive and offers the parts it holds. Both stage the archive, check the folder the live one would become with the same checks (`checkFolder`, what is in use) and write it as one change of the history through the same path (`config-archive.ts`); the command-line tools (`config:export`, `config:import`, `backup:restore`) follow the same rules.
- The full example with every key documented is in **Appendix A** (shown as one document for readability; on disk it is split as described above). Top-level sections: `library`, `catalog`, `barcodes`, `circulation`, `calendar`, `z3950`, `metadata`, `performance`, `classification`, `cards`, `labels`, `photos`, `covers`, `privacy`, `backup`, `security` (including `users` and `roles`), `ui`. Everything in it will later be editable from the admin UI (Phase 11); the merged configuration folder stays the single source of truth.
- Secrets are **not** in config.json; they come from env vars declared in `src/env.ts` (`DATABASE_PATH`, `DATA_DIR`, `PROTOCOL_HEADER`, `HOST_HEADER`, …). Staff password hashes live in `config.json` (`security.users`, §3.5) because the config volume is admin-only; plain passwords there are tolerated with a warning.

### 3.7 Identifiers and barcodes

The formats are configuration (`barcodes.*`, Phase 12, Q90–Q93), edited in Administration → Codici a barre and chosen in the first-run wizard.

| Entity | New format (generated by the app) | Older formats (recognised, never generated) | Symbology | Generation |
|---|---|---|---|---|
| Patron card | `barcodes.patron.format`, default **`CNNNNNN`**: a mod-23 check letter and a 6-digit counter (`U012345`, Q91–Q92) | `retired` (formats the app generated before, e.g. the 10-digit Luhn cards of the first version) and `legacy` (shapes of the previous system: this library's 10-digit zero-padded cards `NNNNNNNNNN`, e.g. `0000001240`) | **Code 128** for new cards (`barcodes.patron.symbology`, Q65); the old cards are Code 39 and keep working | `sequence` row `card:<pattern>`; assigned at patron creation and on import of new names; the counter starts above every stored card of the same shape and every number of the older formats (or at `barcodes.patron.counterStart`), and numbers are never reused, not even after anonymization |
| Item | `barcodes.item.format`, default **`YYYY-CNNNN`**: 4-digit calendar year of cataloguing (current date in `library.timezone`; not the school year) + `-` + mod-23 check letter + 4-digit per-year counter (`2026-E0267`) | `retired` (e.g. `YYYY-NNNNC` with Luhn, the format of the first version) and `legacy` (`YYYY-NNNN` without check, the recent Koha labels) | **Code 128** for new labels (`barcodes.item.symbology`, Q65); the old labels are Code 39 and keep working | `sequence` row `item:<pattern>:<YYYY>` (one per year when the pattern has a year); above every stored code of the same shape and every number of the older formats of that year (`2026-E0043` after the old `2026-0042`); generated only for new items created in the app; imported items keep their barcode |
| ISBN (scanned) | EAN-13 starting 978/979 → ISBN-13; ISBN-10 converted; check digits validated | — | EAN-13 | — |

**Formats** are patterns of fixed-width tokens (`#lib/shared/barcodes/pattern.ts`): `YYYY`/`YY` year, one run of `N` for the counter, `C` the check character anywhere (computed over the payload digits in order), `{lib}` the library code (`barcodes.libraryCode`, unused here), literal digits and `-`, quoted capital letters (`'T'`) without `I O Q`. Check characters (`check.ts`): `luhn`, `damm` (digits) and `mod23` (a letter: the payload's value mod 23 on the 23 letters without `I O Q`; every single-digit error, adjacent and jump transposition and twin error changes it). Ready pairs (`presets.ts`): **standard** `YYYY-CNNNN` + `CNNNNNN` (default), **classic** `YYYY-NNNNC` + `NNNNNNNNNC` (the formats of the first version), **prefix** `'L'-YYNNNNC` + `'T'NNNNNNC`, each with any check; any other pair can be written under "Avanzate".

**Never confused (owner rule, Q90; `compare.ts`):** a configuration is refused (startup, `config:check`, the editor) when a copy format and a card format could give the same code — as written, without their dashes (a scanner losing the separator), or against the other kind's legacy shapes, the plain numbers of older systems (`barcodes.plainMaxLength` digits) and the ISBN-13/ISSN shapes; the decision never relies on the check character's value. The current copy and card formats must also look different: a length difference of at least 2 characters, a letter in a different position, or a different dash pattern. Shared legacy shapes of the two kinds and ISBN-10-shaped formats are warnings. Besides, a card number may never equal a stored copy barcode and vice versa (`#lib/server/barcodes/guard.ts`: patron form, imports).

**Recognition** (`#lib/shared/scan.ts`, driven by the compiled format table of the configuration, which the browser receives with the layout data): a code matching a generated format (current or retired) with the right check character is a copy or a card; with a wrong check character it is rejected with a clear message (`item_check_digit`, `card_check_digit`); a legacy shape gives `legacy_item` or a card (a legacy card shape equal to the generated one — the formats of the first version — follows `barcodes.patron.counterStart`: from that counter on, a wrong check digit means a mistyped code or an ISBN-10); `^97[89]\d{10}$` with a valid EAN digit → ISBN; any other all-digit string → **ambiguous legacy code** (old card or old item), resolved by the screen context first (the patron step of the checkout desk expects a card, the item step an item) and then by a database lookup on both tables. Uniqueness is enforced per table, plus the cross-table guard above; the import wizards reject a code that reads as the other kind.

Scanning is symbology-agnostic: the handheld scanner decodes both Code 39 (old labels and cards) and Code 128 (new ones) and sends plain text, and the camera scanner enables both formats; the setup guide reminds to keep both symbologies enabled on the scanner. Scanner input handling (`BarcodeInput.svelte`): the code is taken on Enter — the scanner sends it by itself with its Enter suffix (the setup guide says to keep it on), and there is no automatic submit after a burst of keys (Q87: whoever types must be able to check the code first) —, **normalizes layout mishaps** with the repair table of `barcodes.keyboardLayout` (`it`, `es`, `de`, `fr`, `uk`, `us`; `layouts.ts`): with an Italian keyboard a scanner configured for a US layout types `'` instead of `-`, a German one `ß` and swaps `Y`/`Z`, a French one `)` and the symbols of the digit row; lower case and a lost dash are repaired too, so `2026'E0267`, `2026 e0267` and `2026E0267` all become `2026-E0267` (Q9 resolved: the dash stays, input is normalised). A repaired reading is used only when it is a code the table knows.

### 3.8 Calendar and due dates

- Config: `calendar.weeklyClosedDays` (0 = Sunday … 6 = Saturday; default `[0, 6]`), `calendar.autoItalianHolidays` (1 Jan, 6 Jan, Easter Monday via computus, 25 Apr, 1 May, 2 Jun, 15 Aug, 1 Nov, 8 Dec, 25–26 Dec), `calendar.holidays` (explicit dates, e.g. local patron saint), `calendar.closedRanges` (e.g. Christmas break, summer closure with `reason`).
- **Notable dates** (step 9.25, Q125) are data, not configuration: the table `calendar_event` (§4.7) holds what the staff write for everyone (a title, an optional note, one day or a period from one day to another); no types and no link to classes. They never affect due dates. Every account reads them (the page `/calendar` and the dashboard section "Prossime date"); accounts with `loans` write them.
- Due date computation (`circulation.dueDateMode`, Koha-like): `datedue` (default: add loan days, then push to the next open day), `calendar` (count open days only), `days` (ignore calendar). `circulation.hardDueDate` (e.g. end of school year) caps every due date. Renewal extends from `today` or from the current due date (`circulation.renewFrom`).
- **Visits of the classes** (step 9.70, Q170–Q176; `circulation.classVisits.enabled`, off by default: with it off nothing of this paragraph exists, pages and remote functions answer 404 and every due date follows the rule above). For the schools where the pupils do not come by themselves but a class comes with its teacher on fixed days. The **weekly timetable** is data, because it names classes of the database (`class_visit_slot`, §4.7): a class, a day of the week, a start and an optional end time, every week or every 2–4 weeks from a first week; a class may have several visits. A single visit is **cancelled or moved** to another day and time (`class_visit_skip`, one row per class and day, with an optional reason); a closed day of the calendar needs no row: the visit is simply not there, and it can be moved like any other. Only `admin` writes the timetable and the exceptions (Q171); every account reads them (page `/circulation/visits` for the accounts with `loans`, the box over the months of `/calendar` for all); the notable dates stay what they are (Q125). The **class upgrade** empties the timetable and the exceptions, and says so before it runs (Q172). All the arithmetic is in the pure module `#lib/shared/class-visits.ts`.
  - **Due dates** (`circulation.classVisits.dueAt`, Q173): `rule` (default) leaves them to the loan rule; `visit` makes a loan or a renewal of a pupil whose class has a timetable due on the day of the class's next visit after the day of the loan (`visitsPerLoan`: the 2nd, 3rd or 4th one), cancelled and closed days skipped, never beyond `circulation.hardDueDate`; teachers, classes without a timetable and the import of loans keep the rule, and so does a class whose next visit is more than 400 days away. When the timetable changes the open loans keep their dates: **"Allinea le scadenze"** (admin, one class at a time, Q175) moves every open loan of the class that is not late to the visit of the class nearest to its due date, never before today, and writes a `due_change` event for each.
  - **Late loans** (Q174): while the visits are on, a late loan of a pupil whose class has a timetable enters the overdue notices from the class's first visit after its due date — one visit missed — instead of after `overdueNotice.minDays` days; `minDays = 0` still lists every late loan.
  - **At the desk**: `/circulation/checkout?visit=<class>` is the checkout desk with the class beside it — the pupils by name, each with the books to bring back, the late ones, what came back and what was taken today; a click chooses the pupil as a card read would, and the desk works as always (a returned book chooses its borrower, 9.52). "Stampa per l'insegnante" prints the class's loans that are late or due today (`/print/overdues?groups=g<id>&minDays=0&dueToday=1`). Opening the desk on a class writes the **register** (`class_visit`: one row per class and day, Q176); "Chiudi visita", or the daily housekeeping for the days gone, closes it with the loans and returns of the day. A class that is not on today's timetable can have a visit too.
- School year: starts on `library.schoolYearStart` (`MM-DD`, default `09-01`). It is **only a label** (`2026/2027` stored on every loan for statistics, default date range of reports): no action is ever triggered automatically by the date (Q47); the class upgrade is started by the admin (7.1).
- **The time zone is configuration:** `library.timezone` in `config.json` (IANA name, default `Europe/Rome`) is the single source of truth. The server never relies on the container clock's zone: "today", due dates, school-year boundaries and report date ranges are computed with `date-fns` + `@date-fns/tz` (`TZDate`) in the configured zone; the container also sets `TZ` to the same value so logs match. Clients receive ISO timestamps plus the configured zone from the server and format with `Intl.DateTimeFormat`, so a phone set to another zone still shows the library's dates. Calendar dates are stored as `YYYY-MM-DD`; timestamps as ISO-8601 UTC.

### 3.9 Z39.50 / metadata pipeline

No usable pure-JS Z39.50 client exists (verified) and native bindings do not work under Bun. Decision (Q25): wrap the **YAZ `yaz-client` CLI** installed from the Debian package in the container image.

```
ISBN/title query ──► z3950/yaz-driver.ts ──Bun.spawn──► yaz-client -f cmd.txt -m out.mrc < /dev/null
                                                        (timeout 15 s, stdin ignored, stderr captured)
                     out.mrc (ISO 2709, UTF-8) ──► marc/iso2709.ts (marcjs) ──► marc/unimarc-map.ts ──► BiblioDraft[]
```

- Command file per request (Appendix D): `open tcp:opac.sbn.it:2100/nopac`, `charset - utf-8 utf-8`, `format unimarc`, `elements F`, `find @attr 1=7 <isbn>`, `show 1+1` … `show N+1` (SBN returns one record per show; N = `z3950.maxRecords`, default 5 for ISBN and 20 for title/author searches), `quit`.
- Queries strip diacritics (NFD + remove combining marks) and quote phrases. Attribute helpers: isbn `1=7`, title `1=4`, author `1=1003`, any `1=1016`, right truncation `5=1`.
- Concurrency limited to 2 yaz processes; results cached in `metadata_cache` (key = provider + query, TTL 30 days). Errors are mapped to Italian user messages (no hits / target unreachable / timeout / parse error).
- Provider chain (`#lib/server/metadata`): `metadata.providers`, **default `["sbn"]` only** (Q26 resolved); `openlibrary`, `googlebooks` and `sbn-json` (the undocumented mobile-app gateway, not the public Z39.50 service) exist as opt-in providers. All providers return the same `BiblioDraft` shape plus `source`, `sourceId`, `raw` (for debugging/audit).
- **Cover chain** (`#lib/server/covers`, Q27 resolved): when no cover photo is taken, "Scarica copertina" tries the enabled entries of `covers.providers` in order (each `{ id, enabled }`), default Amazon → Open Library with Google Books present but **disabled** (owner decision: it needs an API key), `covers.country = "IT"`; the first image wider than `covers.minWidth` (300 px) wins, is resized to `covers.width` (600 px) and stored like a photographed cover, with `biblio.cover_source` recording the provider. `covers.autoFetch` (default `false`) fetches right after a successful metadata lookup instead of on demand. Amazon has no API: the provider uses the undocumented image URL by ISBN-10 and treats the 1 × 1 placeholder as "not found"; it is on by default because the owner asked for it, but it can disappear without notice, so the chain must degrade silently to the next provider.
- The Z39.50 target list is config-driven (`z3950.targets[]`), so other UNIMARC/MARC21 targets can be added later (Phase 10.8).

### 3.10 Files and uploads

- `DATA_DIR/uploads/patrons/<id>.webp` (480×640) + `<id>.thumb.webp` (96×128); `DATA_DIR/uploads/covers/<biblioId>.webp` (600 px wide) + thumb (150 px).
- Client does capture/crop/resize/encode (canvas → WebP q0.85) so uploads are small; server **re-encodes** with `Bun.Image` (`new Bun.Image(bytes).resize(480, 640, { fit }).webp({ quality: 80 }).bytes()`, verified in 2.3), which also strips EXIF/GPS metadata. Reject non-image or > `photos.maxUploadBytes`.
- Files are served only through `routes/media/...+server.ts` with authorization (patron photos are personal data), `Cache-Control: private, max-age=86400`, ETag. There is no public interface (Q18), so covers are protected as well: a staff session is required for every media route.
- `BODY_SIZE_LIMIT=32M` (adapter env) to allow CSV/MARC imports; photos are ~50 KB each after client-side processing.
- Class pictures of the census (Phase 13): `DATA_DIR/uploads/class-sheets/<sheet>/picture-<version>.jpg` (drawn upright and scaled by the browser, re-encoded by the server to at most `photos.sheet.maxPixels` on the longest side, no EXIF) and the straightened photo of each frame next to it (`frame-<frame>-<version>.<ext>`, exactly the photo size). The browser finds the frames (OpenCV.js) and sends their corners; the server straightens them (`#lib/server/images/warp.ts`). Served by `/media/class-sheets/<id>` and `/media/class-sheets/frames/<id>` to accounts with `patrons`.

### 3.11 Reports engine

- Definitions: `reports/*.json` built in (read from the application's `config/reports/`, never copied, so updates reach every installation, ADR-014); the school's files in `CONFIG_DIR/reports/` override built-ins by `id`. Texts (`title`, `description`, labels) are a string or one string per language (`{ "it": …, "en": … }`). Schema in **Appendix B** and `docs/reports-authoring.md`: `id`, `title`, `description`, `category`, `restricted`, `params[]` (`date`, `dateRange`, `int`, `text`, `select`, `level`, `stage`, `group`, `patronType`, `itemType`), `sql` (single `SELECT`/`WITH` with `:named` params) or `query` (the guided form), `columns[]` (`hidden` for an order column), optional `pivot`, optional `chart` (`bar` | `line` | `doughnut`, `x`, `y`), `defaultSort`, `rowLimit`.
- Safety: reports run on a **separate read-only connection** (`new Database(path, { readonly: true })`, `PRAGMA query_only = 1`), statement must start with `SELECT`/`WITH` after comment stripping, `;` and `ATTACH`/`PRAGMA` are rejected, parameters bound by name only, row cap (default 5 000), execution time logged.
- Output: SVAR grid, Chart.js chart, CSV and ODS export through the shared exporters (1.10), print view.
- **Pivot tables** (`pivot`: rows, one column dimension whose values become the columns, a value, totals) and **guided definitions** (`query`: source, filters, rows, columns, measure; the SQL is generated on the server and checked like any other), edited in the application with a guided view and an SQL view (9.20, Q116).
- Built-in report list is in Phase 6.3, reviewed in 9.20.

### 3.12 Card, label and slip templates

Cards are **credit-card size (CR80, 85.60 × 53.98 mm)** and are printed **front and back side by side** on the same face of the sheet: each printed *unit* is 171.20 × 53.98 mm (front on the left, back on the right, sharing a short edge). The unit is cut out and folded along that shared short edge, so the back needs no rotation or mirroring. An A4 portrait sheet holds **4 or 5 units** stacked vertically (`cards.sheet.rows`, default 4 like the current cards; 5 also fits: 5 × 53.98 mm = 269.9 mm plus gaps and margins).

Cards can also be printed **on both sides of the sheet** by a printer that prints both sides (step 9.27, Q127): the fronts on one page (as many cards as fit, 2 × 5 on A4), the backs on the next one at the mirrored places (the column mirrored when the sheet turns on its long edge, the row when it turns on its short edge, `cards.duplex.flip`), moved by the calibrated offset of the backs (`cards.duplex.backOffsetMm`); the faces themselves are never mirrored or turned. The operator chooses side by side or both sides at every print (default `cards.layout`). Every card is placed in mm from the corner of the paper (`@page { margin: 0 }`), and in both-sides mode the backgrounds run `bleedMm` past the edge, so a small shift leaves no white border. The calibration prints a 150 × 100 mm sample card on both sides: side 1 has the outline to cut along, side 2 two rulers in mm across where the cut edges should fall; the operator types the two values read on the rulers.

- **A template is a folder** `cards/templates/<name>/` (built-ins in the repo, user templates in `CONFIG_DIR/cards/templates/`, same name overrides):
  - `template.json` — `name`, `description`, `patronTypes` (which patron types it applies to), optional `cardMm` override, `bleedMm`, `barcode` (symbology and size, defaults from `barcodes.patron`).
  - `front.html`, `back.html` — Mustache templates with the inner markup of each face (Appendix C).
  - `style.css` — CSS in physical units (mm); the renderer scopes it to this template's faces; `background-image` allowed.
  - `assets/` — background images, logos, fonts (`.png`, `.jpg`, `.webp`, `.svg`, `.woff2`) referenced with the Mustache lambda `{{#asset}}sfondo.png{{/asset}}`, which the renderer replaces with a data URL so preview and printing never depend on network access or cookies.
- **Fields** are an allowlist documented in `docs/templates-authoring.md`: `{{patron.first_name}}`, `{{patron.last_name}}`, `{{patron.class_label}}`, `{{patron.card_number}}`, `{{{barcode_svg}}}`, `{{photo_url}}` (data URL; a neutral silhouette when the patron has no photo), `{{library.name}}`, `{{issued_on}}`, `{{valid_until}}`, `{{school_year}}`, sections `{{#patron.is_student}}…{{/patron.is_student}}`, `{{#patron.is_teacher}}…`, `{{#patron.has_photo}}…`. Every value is HTML-escaped except `barcode_svg`.
- **Built-in `default` template** reproduces the library's current cards (layout described in `docs/reference/cards/README.md`; the sample printout is not stored because it shows minors): **front** = school logo top-left, library name in italics across the top, ID photo (3:4) on the right, first name in grey above the surname in bold, a group line (`Sezione B` for students, `Docente` for teachers), barcode (Code 128 on new cards, Q65; the existing cards are Code 39) with the card number underneath, all on white; **back** = a full-bleed illustration supplied by the school (`assets/retro.jpg`; the repo ships a neutral placeholder because the original artwork is commissioned) and no text. No school year or validity date is printed, so a card stays valid for the whole school career (the section does not change from one year to the next). Units are separated by thin red cut lines (`cutLines`), no fold marks, four units per A4, as today. The same template serves every patron type through Mustache sections; a school-specific variant starts as a copy of it in `CONFIG_DIR/cards/templates/`.
- **Rendering** is server-side (`services/cards.ts`): per patron → `{ front, back }` HTML → assembled by the sheet wrapper (not part of the template) into `(print)/print/cards` with `@page { size: A4; margin: … }`, `print-color-adjust: exact`, one unit per row, optional dashed fold line and crop marks. `(print)/print/cards/[id]` renders a single unit (reprints, card printers). Photos, barcodes and assets are inlined as data URLs.
- **Preview page** `/admin/cards/templates` (permission `patrons` for cards, `catalog` for labels; `admin` sees all): template list with validation status; live front/back preview at real size (zoom 100 % and 200 %) for a sample patron or any real patron picked with the quick search; whole-sheet preview; "Stampa pagina di prova" (test sheet with fold/cut marks and a 10 cm ruler to check printer scaling); rendering inside a sandboxed `<iframe srcdoc>` so template CSS cannot affect the app; errors (missing file, unknown field, bad asset) shown inline; "Ricarica template" re-reads the folders without restart. Templates are managed from the admin UI (11.6) and drawn in the in-app designer (11.10); editing the files by hand keeps working.
- **Book labels** use the same folder convention (`labels/templates/<name>/` with `template.json`, one HTML file per cell of the unit, `style.css`, `assets/`) and the same preview page, but their geometry comes from the **adhesive label stock**, not from the template: `labels.stocks[]` in config describes each sheet product (label width and height in mm, columns, rows, top/left margins, horizontal/vertical gaps, corner radius, paper size; the bottom margin is what is left, because the sheets sold give the size of the labels exactly and only the top margin changes between makers, Q128) and every label template declares the stock ids it fits and the shape of its **unit** (`unit.cells`: how many consecutive cells one book occupies; `unit.stack`: `vertical`). Three label kinds ship in v1; the **pair** is the default because it reproduces what the library prints today with a Koha plugin (the reference printout, its HTML and the measured geometry are kept in `docs/reference/labels/`):
  - *Pair* (`labels.pair`, template `pair-default`, Appendix G): one unit = two labels stacked vertically for the same book on the 70 × 48 mm stock (3 columns × 6 rows, so 9 books per A4 in a 3 × 3 grid of units). The **top label is the spine band** ("fascetta", 70 mm wide so it wraps around the spine onto both covers): item barcode as small text, short title, the classification pictogram (20 × 20 mm, centred so it sits on the spine) and the call number split in two large lines: for fiction the head (genre letter and, when `classification.fictionByClass` is on, the associated class, e.g. `B 4`) and the rest (author cutter, e.g. `DEL`); for non-fiction the class code (e.g. `590`) and the class label in capitals (e.g. `ANIMALI`). The **bottom label is the internal barcode label**: call number, short title in italics, the barcode (50 × 15 mm; Code 128 for new labels, Q65; the template option `barcode.symbology` still accepts `code39`) and the barcode text in large type. All text is bold, centred, sans-serif (the printout uses `Arial, Helvetica`; Liberation Sans in the container for snapshots); the title is truncated to `labels.titleMaxChars` (30) characters like the original. **The template adapts to the stock** (Q56): `pair-default` declares two variants chosen by the cell height, `full` (≥ 40 mm, the layout above) and `compact` (< 40 mm, e.g. the half-height 70 × 24 mm sheet: 12 mm pictogram beside the call number instead of above it, no title line on the band, 40 × 8 mm barcode), and a **black-and-white printer** must never lose information: colour is only ever a redundant cue, pictograms are printed as they are, and `labels.monochrome: true` replaces the colour band of the compact spine sticker with a hatched pattern.
  - *Internal barcode label* alone (`labels.barcode`, template `barcode-default`): the bottom half of the pair on any single-label stock; for reprints and books that only need a new barcode.
  - *Spine band* alone (`labels.spine`, template `spine-default`): the top half of the pair, or the compact variant with a colour band for small spine stickers; for reprints after a reclassification.
  - Print routes `(print)/print/labels/{pair|barcode|spine}` with `?ids=…|list=<id>|pending=1|from=&to=`, plus `stock=` and a **start position** (counted in units, so in pairs for the pair kind) to skip already-used labels on a partially used sheet; a calibration test page per stock (label outlines, unit outlines and a 10 cm ruler); `item.barcode_label_printed_at` and `item.spine_label_printed_at` track what is still pending, and printing a pair sets both.
  - Unit placement: a unit with `cells = 2, stack = vertical` occupies cells *(column, row)* and *(column, row + 1)*; the renderer walks a grid of `columns × floor(rows / cells)` units, refuses stocks whose rows are not a multiple of `cells` (config validation, 1.1) and renders each cell with its own template file (`top.html`, `bottom.html`; single-cell kinds use `label.html`). CSS is scoped per template and sized by the renderer to the stock's `labelMm`; the sheet wrapper applies `@page { size: A4; margin: 0 }`, the stock's margins and gaps, `print-color-adjust: exact`, and draws no outlines except on the calibration page.
  - Field allowlist: `item.barcode`, `item.call_number`, `call.head` (the classification part at the start of the call number: genre + class for fiction, class code for non-fiction), `call.rest` (the remainder, normally the author cutter), `biblio.title_short` (first `labels.titleMaxChars` characters), `biblio.author_short`, `biblio.publication_year`, `classification.kind`, `classification.is_fiction`, `classification.is_nonfiction`, `classification.code`, `classification.label`, `classification.image_url` (data URL; a child node without an image inherits the parent's, §3.17), `classification.color`, `classification.reading_level`, `library.name`, `{{{barcode_svg}}}` (rendered with the template's `barcode` options), `{{#asset}}…{{/asset}}`.
- **Slips** (`slips/templates/<name>/`) use the same convention with their own field allowlist. The built-in **`overdue-by-class`** slip reproduces the library's current overdue notice ("solleciti", described in `docs/reference/overdues/README.md`): one block per group in class order, each with the heading `<group> - Solleciti biblioteca del <dd/MM/yyyy>` (group = class and section such as `1 D`, or `Docente` for teachers) and a bordered table with the columns *Nome*, *Titolo*, *Giorni ritardo*, one row per overdue loan (a patron with two overdue books has two rows), rows sorted by surname. Blocks follow each other on the page as today; `pageBreakPerGroup` (route parameter, default from `circulation.overdueNotice.pageBreakPerGroup`) puts each group on its own sheet so it can be handed to the class teacher. The date is the print date in `library.timezone`; days overdue are calendar days after the due date; a loan appears only when overdue by at least `circulation.overdueNotice.minDays` (default 5, configurable, 0 = immediately). Field allowlist: `group.label`, `group.kind` (`class` | `teacher`), `date`, `library.name`, `rows[]` with `patron.full_name`, `patron.first_name`, `patron.last_name`, `biblio.title`, `biblio.author_short`, `item.barcode`, `due_date`, `days_overdue`, plus `{{#asset}}…{{/asset}}`. A second built-in slip, `overdue-patron`, lists one patron's overdue loans for the desk (same fields, one block).
- **Print lists** are the normal way to choose *what* to print. A list has a kind (`patrons` or `items`), a name and an ordered set of entries. Staff build lists from anywhere in the UI: "Aggiungi alla lista" on patron and item rows and detail pages, grid selection → "Aggiungi selezionati", quick filters on the list page (a whole class or section, patrons without a printed card or without photo, items with pending labels, acquisitions in a date range, a genre or non-fiction class, an import batch) and **scan mode** (scan patron cards or item barcodes with a handheld scanner or the phone camera to add entries one by one, e.g. walking along a shelf). A basket indicator in the app bar shows the number of lists still to print (with entries, never marked as printed) and opens a menu with those lists and their counts; the list page allows removing, reordering, clearing, renaming, duplicating and saving; lists are shared among staff (Q61). Every print route accepts `list=<id>` in addition to `ids=`; after printing, "Segna come stampate" updates the printed flags and can empty the list.
- Playwright keeps screenshot baselines of the built-in templates (front, back, sheet), so rendering regressions are caught (§7).

### 3.13 Privacy and retention

- Data minimisation: no birth date, no fiscal code, no address, no phone (Q11, Q122); the only contact is the school's own email address of the student or teacher. Photos are optional and only visible to logged-in staff.
- Loans keep a snapshot of the patron type, the class (level, its position and stage, the group's id and name, the class label as printed) and the school year at issue time (Q95): a photo never rewritten, so history and statistics survive class upgrades, renamed classes and anonymization.
- Anonymization (step 2.9) happens **immediately when a patron is removed** (class upgrade, student synchronisation, manual removal), never on a timer: it irreversibly erases every personal datum (names, photo, email, notes, card number, external id) and keeps only what statistics need: class group, level, patron type and the loan rows linked to the patron id (Q32, Q33, Q71).
- Class pictures of the census (Phase 13, Q106) hold the faces of a whole class: kept only until the class upgrade, which deletes them all; deleted with their patron list; and removing a patron covers at once their frames in the pictures (painted over, their photo files deleted), so a removed pupil's face survives nowhere while the picture stays with the class. They are only visible to accounts with `patrons`.
- Audit log stores ids and actions, never names or photos.
- Backups contain personal data: stored in `BACKUP_DIR` (`/backups`, a volume of their own, §3.20), download restricted to admin, retention configurable.

### 3.14 Performance and size budgets

- Client JS on core pages (dashboard, circulation, patrons, catalog lists): ≤ 275 KB gzipped total (owner, ADR-061); SVAR grid loaded only on list pages.
- Lazy chunks: `barcode-detector` + WASM (~1 MB) only on scan-enabled pages after the user taps "Scansiona"; OpenCV.js (~16.2 MB, ~3.3 MB brotli, `Cache-Control: immutable`) only on the cover-capture page (Q6).
- DB: WAL, `synchronous=NORMAL`, `busy_timeout=5000`, indices in §4, FTS5 for catalog search; every list query paginated (server-side) or virtualised (grid).
- Long jobs give the turn: the server answers every request on one JavaScript thread, so the sheets of labels and cards are rendered with breaks (`#lib/server/runtime/breaks.ts`: after `BREAK_AFTER_MS`, 20 ms, of work the job awaits the next turn of the event loop and the requests waiting are served). A sheet of every copy takes as long as before, but the desk and the other pages keep answering meanwhile.
- Targets on the minimum host (Raspberry Pi 4, 2 GB, SD card, 64-bit OS): p95 < 250 ms for circulation actions, catalog search over 10k records < 100 ms, cold start < 5 s; on an x86 PC with SSD: p95 < 100 ms, cold start < 2 s.
- **Hardware profile (Q22 resolved, step 9.28):** the settings that depend on the host are collected in `performance` (Appendix A) with `profile: "micro" | "small" | "medium" | "large"` choosing the defaults and every key overridable (values micro | small | medium | large, `#lib/shared/performance.ts`, every one read through `resolvePerformance`): `sqliteCacheMb` (8 | 16 | 64 | 256), `sqliteMmapMb` (0 | 0 | 0 | 512), `walAutocheckpointPages` (500 | 1000 | 2000 | 4000), `imageConcurrency` (1 | 1 | 2 | 4: photos, covers, class pictures and the logo processed with `Bun.Image` at once, the others wait their turn), `yazConcurrency` (1 | 1 | 2 | 2: `yaz-client` processes at once), `heavyConcurrency` (1 | 1 | 2 | 4: print sheets — cards, labels, notices, receipts, the print view of a report — and exports — CSV, ODS, archives, backups — at once, the others wait their turn in the order they came; the slot is held until the answer has been sent, and a job that holds one never asks for another, 9.32), `argon2MemoryMb` (16 on every profile, per password hash: the system is never exposed, 9.29), `smol` (true | true | false | false: the server started with `bun --smol` by the launcher `scripts/start.ts`, the container's entry point, which reads the profile from `CONFIG_DIR` and replaces itself with the server; verified in 9.28, no measurable effect in the load test of 9.29). The launcher also sets `BUN_JSC_forceRAMSize` to three quarters of the container's memory limit (cgroup), so the engine sizes its heap after the container rather than the host's whole RAM and leaves the rest to SQLite, the images and the binary (9.29). The server and the basic local-network front close a connection only after 60 s without traffic (`CONNECTION_IDLE_TIMEOUT`, at most 255 s: the image's default, set by the launcher when missing, overridable), so a slow print sheet is not cut (9.32). Backups and archives are always compressed. Profiles: **`micro`** = one slow core and 512 MB (a Raspberry Pi Zero 2 W, the smallest VPS); **`small`** = Raspberry Pi 4 with 2 GB and an SD card (the only profile that assumes an SD card); **`medium`** = an old PC with a spinning hard disk and a few GB of RAM (no mmap, moderate cache, checkpoints spaced out because seeks are slow); **`large`** = a PC with plenty of RAM and an SSD. `small` is the default because it is safe everywhere; the public demo runs `small`. Things that do **not** depend on the host: OpenCV and barcode WASM run in the browser; Chromium is never needed on the server. SD-card care under `small`: WAL with `synchronous=NORMAL`, logs to stdout only, backups written with `VACUUM INTO` to `/backups` and gzipped, no periodic `VACUUM`; the admin dashboard shows database size, free disk space and last backup. The compose file sets the container's `mem_limit` for each profile: micro 256m, small 512m, medium 1g, large 2g (Appendix E, measured in 9.29).

### 3.15 Security checklist (enforced in Phase 9.1)

CSRF (SvelteKit built-in + `csrf.trustedOrigins`), RBAC on every remote function (tested), secure cookies, rate-limited login, upload validation/re-encoding, read-only report connection, CSP + `Referrer-Policy` + `X-Content-Type-Options` headers set in `hooks.server.ts`, no secrets in config or repo, `bun audit` in CI, container runs as non-root with read-only root FS, app port never published (only via Tailscale), Funnel disabled, no unauthenticated routes except `/login`, `/healthz` and `/setup` (the latter only while no account exists, 1.11) (staff-only product, Q18).

### 3.16 Localization

- Library: `sveltekit-i18n` 3.0.0 (Q19 resolved): Svelte 5 runes core, Curly parser (`{{name}}` placeholders; the dictionaries use plain placeholders only, no modifiers so far), loaders with per-route lazy loading. **One language per installation (Q52 resolved):** `ui.locale` is chosen in the first-run wizard (1.11) — English first, always available — or changed later in Administration → Appearance and language (owner request), applies to the UI, printed material and exports alike, and there is no per-user or per-browser preference. The one exception is the public demo (Q120, ADR-047): there `resolveLocale` takes the visitor's language (the cookie `bv_lang` shared on `biblioviva.org`, then `Accept-Language`, then `ui.locale`), the top bar and the login page show the switch, and the messages, exports and sheets built on the server follow the request (`requestLocale()`); the data keep the language they were written in. The list of languages is not hardcoded: it is built from the dictionary folders present in `src/lib/i18n/` (`bun run i18n:locales` generates `locales.ts`; the parity test fails when it is stale), so adding a language is adding a folder.
- **Italian and English are both complete from the first screen.** Dictionaries live in `src/lib/i18n/{it,en}/<namespace>.json` (namespaces `common`, `nav`, `auth`, `patrons`, `catalog`, `circulation`, `reports`, `admin`, `errors`, `print`), one loader per locale and namespace with `routes` filters so a page loads only what it needs. A unit test enforces identical key sets across the two locales.
- Locale resolution: `event.locals.locale = resolveLocale(event)` in `hooks.server.ts` (`ui.locale`; the visitor's language in the public demo), `<html lang>` set through `transformPageChunk`. The server keeps **one** `I18n` instance initialised with that locale and rebuilt on configuration reload (no per-request instance is needed with a single locale, but the server code still reads the locale from `locals`, never from a module constant, so a reload takes effect on the next request); `+layout.server.ts` awaits `loadTranslations(locale, url.pathname)` and returns `{ locale, translations: i18n.snapshot() }`; the client hydrates from that snapshot and lazy-loads further namespaces on navigation.
- Usage: `i18n.t('patrons.title', params)` in components (reactive); `i18n.l(locale, key, params)` for a fixed locale; server code (error messages raised by services, exports, slips) uses `tServer(locals, key, params)` from `#lib/i18n/server.ts`, which reads the locale from `event.locals` and the shared server instance (§3.16 above).
- Dates, numbers and currency are formatted with `Intl` for the active locale (`it-IT` / `en-GB`) in the configured time zone (§3.8). SVAR grid locale packs follow the app locale.
- Printed material (cards, labels, slips) and exports use the same `ui.locale`; template texts written by the school (e.g. `Sezione`, `Solleciti biblioteca`) are data and are not translated.
- Rules: no hardcoded UI text in components; report titles, template texts and config-driven labels (item types, sections) are data written by the admin, not i18n keys.
- **Language packs (step 1.14, Q81):** besides the built-in languages, a folder `CONFIG_DIR/i18n/<code>/` with `pack.json` (`name`, `nativeName`, `appVersion`) and the same namespace files as `src/lib/i18n/en/` adds a language. Packs are validated against English at startup and on reload (`#lib/server/i18n/packs.ts`: missing files, bad JSON, non-string values and placeholder mismatches reject the pack; missing or extra keys are only warned, English fills the gaps through the fallback locale); the built-in `en` and `it` are written there on first run as examples to clone and are ignored as packs; `bun run i18n:check <folder>` validates offline; `ui.locale` accepts any available code and falls back to English (warned once) when the code is unknown.

### 3.17 Book classification (school-library scheme)

Two kinds of books with different rules, both configured in `config.json` (`classification` section, Appendix A) and stored on `biblio` (§4.1):

- **Fiction (`kind = fiction`)**: a **genre** (`genre_code` from `classification.genres`; the library uses single-letter codes `A`…`R` from its Koha CCODE list, e.g. `A` Romanzi e Racconti, `D` Avventura, `M` Fumetti, each with its pictogram, see `docs/reference/classification/` (Q66 resolved); one genre per book, Q55) and, only when `classification.fictionByClass` is `true`, a **reading level** (`reading_level`, a code of `classification.readingLevels`, the library's own ordered scale of `{ code, label }`; default one level per primary class, `1`…`5`; Q53, Q96, Phase 12.6). Middle and high schools set the flag to `false` and the field disappears from forms, labels, filters and reports.
- **Non-fiction (`kind = nonfiction`)**: a **local class code** (`class_code`) from a very simple Dewey-like taxonomy with **one or two levels** (`classification.nonfiction[]`, nodes `{ code, label, image, color?, children? }`; depth validated to ≤ 2). The Dewey number delivered by SBN (UNIMARC 676) is kept in `biblio.dewey` for reference and only *suggests* a local class through `classification.deweyMap` (longest prefix wins).
- **Images**: every genre and every top-level taxonomy node has an image (`image` file name in `CONFIG_DIR/classification/images/`, PNG/SVG/WebP/GIF; placeholder pictograms ship in the repo and are copied on first run); a child node without `image` (or `color`) inherits its parent's, which is how the current labels work (one pictogram per Dewey hundred, e.g. `500` for `590 Animali`). Any node, parent or child, can be assigned to a book. They appear in the classification picker, as badges in catalog lists and detail pages, in search filters and on spine bands (inlined as data URLs at print time). The UI loads them through `/media/classification/[file]` (staff session).
- **Call numbers** (the *segnatura*) are **computed, never typed whole** (Q143): the scheme `classification.callNumber` has three patterns (`fiction`, `fictionWithClass` for a fiction copy with a reading level, `nonfiction`) and `text`. Computed placeholders: `{{genre}}`, `{{class}}` (the shelf mark of the copy's reading level: the record's, or the copy's with `classPerItem`), `{{code}}`, `{{author3}}` (the first three letters of the author's surname; of the title, past an article, for a special author of `catalog.specialAuthors`), `{{title1}}`; written placeholders: `{{text}}` (one per title, in "Modifica scheda"; empty follows the proposal named by `text`: `author3`, `title1` or `none`) and `{{copytext}}` (one per copy). The scheme is chosen in two questions, in the first-run wizard and in Amministrazione → Configurazione → Classificazione: the **order** — genre then level (`B 4 DEL`, the default and the library's own), level then genre (`4 B DEL`), genre without the level (`B DEL`; the only one besides the free one when fiction has no levels), free (`{{copytext}}`: typed on each copy) — and the **end** — the author's initials computed (the default, not editable), proposed and editable per title (`{{text}}`), or nothing; the classification page also edits the patterns by hand. The server stores the result on every copy with its shelf part (`item.call_number`, `item.call_head`: the classification placeholders it begins with) and computes it again after every change that can alter it (the record's classification, author, title or text; the copy's level or text; the codes and levels renamed; the scheme), sending the labels of a changed segnatura back to print. The default mirrors this library: books are shelved by section only (genre, and level when there is one; subject for non-fiction), the initials kept for the label. The label renderer prints `call.head` large and `call.rest` (the remainder) under it (§3.12).
- **Reading level per copy (Q72)**: normally the reading level belongs to the record. This library keeps copies of the same title in different class shelves, which is logically wrong but practical, so `classification.classPerItem` (default `false`) moves the field to the item: when it is on, `item.reading_level` is used everywhere (labels, filters, reports, forms) and `biblio.reading_level` stays NULL; when it is off the opposite holds. The catalogue import detects copies of one title with different classes during validation and, when the flag is off, asks the operator whether to enable it (the answer is written to `config.json`, audited) before continuing; refusing turns those rows into errors.
- **Validation**: codes unique per list; images must exist (startup warning, not fatal); a startup check and the report `biblio-unknown-classification` list records whose codes no longer exist in the configuration. The taxonomy is edited in Administration (taxonomy editor, 11.1, Q59) or in its JSON file.
- **Everywhere else**: catalog filters by kind, genre, class (including children) and reading level (5.1); CSV import/export columns `kind`, `genre_code`, `class_code`, `reading_level` (3.9, 7.3); reports by genre and classification (6.3); batch reclassification (3.10).

### 3.18 UX and visual design principles

- **Colour sets (owner reviews; six more in 11.13, fifteen in all; one style, colours only, owner decision).** Nine palettes (`ocean` default, `forest`, `grape`, `sunset`, `cherry`, `lagoon`, `silver` light grey, `graphite` dark grey accents on light surfaces, `apricot` light orange) generated from hue/chroma definitions; switching one changes colours only, never shape or type. Status colours are the same everywhere. Style: warm and friendly in the spirit of Flowbite/daisyUI (soft cards, shadows, coloured tiles) implemented on Skeleton. Placeholders visibly lighter than typed text. Main navigation icons are large (40 px). The BiblioViva logo (`docs/reference/branding/`) appears on the login page and top-left of every page, and it is the link to the dashboard: the navigation has no separate dashboard item (owner review). The Italian UI says "Dashboard", never "Cruscotto". Tabs are a segmented control: the selected tab is a filled, bordered pill (never an underline alone). Every usable element gives feedback: buttons, links, selectable cards and swatches, menu and navigation items have a visible hover state and a pointer cursor (owner review).

The owner's brief: Koha's interface is dated and complicated; BiblioViva must be simple, modern, easy to use yet powerful, and pleasant to look at, in a **strictly light theme** with colours and icons. These rules are binding for every screen.

- **Light only.** No dark mode, no `prefers-color-scheme` handling, `color-scheme: light` on `:root`. Colour comes from the Skeleton theme (primary, secondary, tertiary and semantic colours), from the classification colours and from coloured icon tiles; surfaces stay white or very light with clear elevation; text contrast ≥ 4.5:1 (WCAG 2.2 AA).
- **Icons everywhere, consistently.** Lucide through its official Svelte package `@lucide/svelte`, one icon per concept (icon map `#lib/ui/icons.ts`, step 0.9); icons accompany labels and never replace them on primary actions; icon-only buttons carry `aria-label` and a tooltip.
- **Task-first navigation.** At most seven areas in the sidebar (Prestiti, Catalogo, Utenti, Stampe, Segnalazioni, Report, Amministrazione; Segnalazioni added by step 9.18, owner), a dashboard with the day's numbers and quick actions, the circulation desk as one screen, a help button that opens the page of the documentation explaining the screen in sight (9.5b, 9.67: "Guida" with its icon in the top bar on the computer, a round button beside the page title on the phone, in the primary colour, 9.47); each area searches in its own page (no search box in the top bar, owner). No nested menus with dozens of entries, no MARC editing screens, no settings jungle.
- **Scan-first and keyboard-first at the desk.** One focused input, big colour + icon + text feedback (no sounds at the desk, Q40; the only sound of the application is the short beep of a camera read, Q137), undo instead of confirmation for reversible actions, shortcuts (F2 focuses the scan input, Enter confirms, Esc cancels), visible focus rings.
- **Progressive disclosure and good defaults.** Essential fields first, advanced ones in collapsible sections; defaults everywhere (today, default item type, suggested call number, last used label stock); inline validation on blur with plain-language messages that say what to do; a sticky save bar on long forms.
- **One pattern per job.** Every page is assembled from the documented patterns (`PageHeader`, `ListToolbar` + grid, `FormLayout`, `DetailLayout`, `EmptyState`, `StatusBadge`, `Toast`, `Dialog`); the living style guide `/dev/ui` is the reference. Lists: SVAR grid with search, filter chips, column presets and selection actions. Details: header card with photo or cover and key facts, then tabs.
- **Status is colour + icon + text.** Item status, loan state (in corso, in scadenza, in ritardo, restituito), patron status and pending-print flags always use the same triple; overdue red, due soon amber, available green, reference or not-for-loan blue; never colour alone.
- **Mobile is a first-class client.** Designed for a 412 × 915 CSS px viewport (what recent phones report; physical resolution does not matter), bottom navigation, 44 px touch targets, thumb-reachable primary actions, camera flows full screen, grids that degrade to horizontal scroll or cards (Q44).
- **Speed you can feel.** Optimistic updates through single-flight mutations, one wait for anything over 200 ms (`Loading`: the large turning icon with "Caricamento…" over the page's part of the window, the menu and the bars left in sight), no full-page reloads, prefetch on hover or touchstart.
- **Microcopy.** Italian first (English mirrored), short, action verbs on buttons ("Registra prestito", not "OK"), operator vocabulary instead of library-science jargon ("copia" not "item", "segnatura" not "call number" — never "collocazione", owner), the technical term kept in tooltips for staff who know Koha; error messages say what happened and what to do.
- **Pleasant, not noisy.** Generous whitespace, 8-pt spacing scale, at most two font weights per screen, subtle motion (150–200 ms, honours `prefers-reduced-motion`), illustrations only in empty states, no gradients or shadows for their own sake.
- **Review gates.** Nielsen's ten heuristics checklist and a five-task timed walkthrough (checkout, check-in, add a book by ISBN, enrol a student with photo, print a class's cards) in step 9.3; axe in every e2e run.

### 3.19 Data tables and exports

- **Why SVAR.** Skeleton ships only CSS table styles, no data grid. Alternatives reviewed: `@vincjo/datatables` 2.8.1 (headless toolkit for Svelte 5, MIT, needs every column, virtual scroll and export to be built by hand), TanStack Table (headless, Svelte 5 adapter still unstable), Tabulator (vanilla JS, rich exports, heavy, not Tailwind-friendly), AG Grid (no official Svelte package, enterprise features paid). SVAR `@svar-ui/svelte-grid` 2.7.3 remains the best fit: Svelte-5-native, MIT, virtual scrolling, inline editing, sorting and filtering, frozen columns, responsive and touch mode, keyboard navigation, built-in CSV export and print, localisable. It is wrapped once (`DataGrid.svelte`, step 0.4) so it could be replaced without touching pages.
- **Every table exports.** The `ListToolbar` of every grid has an "Esporta" menu with **CSV** and **ODS** (OpenDocument, LibreOffice). Exports are produced **server-side** by `#lib/server/export/{csv.ts,ods.ts}` from the same query the grid is showing (current filters, sort and visible columns are sent along), so they are complete even when the grid is virtualised or paginated. CSV: UTF-8 with BOM, `;` separator, dates as `YYYY-MM-DD`; a text that a spreadsheet would run as a formula (`=`, `+`, `-`, `@`, tab, carriage return first) gets a leading `'` (numbers stay numbers), which the imports drop again. ODS: `content.xml` + `manifest.xml` + `mimetype` zipped with `fflate` (typed cells: numbers, dates, strings; a header row; column widths from the grid). Reports (Phase 6) use the same exporters. XLSX is not needed (Q34 resolved).

### 3.20 Storage layout: three volumes

| Volume | Env | Contents | Backup |
|---|---|---|---|
| `/config` | `CONFIG_DIR` | `config.json`, `<section>.json` fragments (`classification.json`, …), `calendar.*.json`, `labels/stocks/*.json`, `{cards,labels,slips}/templates/<name>/`, `classification/images/`, `reports/*.json` (§3.6); `serve.json` for Tailscale is **not** here (it belongs to the sidecar) | small, text: version it or copy it with any file backup |
| `/data` | `DATA_DIR` | `db/biblioviva.db` (+ WAL files), `uploads/patrons/`, `uploads/covers/`, `uploads/class-sheets/` (Phase 13), `imports/<batch-id>/` (original imported files with a `meta.json`), `tmp/`; a **named volume** in the compose files (SQLite's locking needs a file system the container owns) | database copies made by the app into `/backups` (`backup.cron`, default `0 3 * * *`, retention `backup.keepDays`) |
| `/backups` | `BACKUP_DIR` | the database copies and the archives of chosen parts (`biblioviva-YYYYMMDD-HHmm.db`, `.zip`), `uploads/` (the copy of the pictures, 1.9b), `offsite.json` (the state of the off-site copy); the folder **`./backups` beside the compose file**, a plain folder the operator can see, copy, or mount from a second disk or a USB drive (step 9.35) | it is the backup: copied off-site by the `offsite` service or by hand |

The backups have a volume of their own so that a data volume removed or damaged does not take them with it; `backupsDir()` (`#lib/server/services/backup.ts`) is the one place that knows the folder. The public demo sets `BACKUP_DIR=/data/backups`: its only backup (the class upgrade's) goes with its data at every start. The three directories are created on first run (`/config` populated with the defaults copied from the image when missing). A copy of a built-in print template whose every file is a version the application shipped was never edited: at every start the current built-in replaces it (`#lib/server/templates/upgrade.ts`, record of shipped versions written by `bun run templates:shipped`, ADR-031); edited copies are left alone. In development they live under `./local/` (`local/config`, `local/data`, `local/backups`; gitignored). In the native packages (9.56–9.58, ADR-057) they are folders of the computer's own disk: on Windows `C:\ProgramData\BiblioViva\config`, `data` and `backups`; in the AppImage under `~/.local/share/biblioviva/` [VERIFY: the XDG folders for the configuration and the data]. There the operator chooses the folder of the automatic backups (`backup.dir`, step 9.59, ADR-058), which `backupsDir()` returns when it is set.

### 3.21 Target platforms (Q63)

- **Supported by the plan:** `linux/amd64` and `linux/arm64` (64-bit Raspberry Pi OS, Debian, Fedora, Ubuntu…). Both are covered by the official `oven/bun` images and by the Debian `yaz` package.
- **Native packages (Q149, ADR-057):** the same server built by `adapter-bun`'s `compile` option as one executable per target (`bun-windows-x64-baseline`, `bun-linux-x64-baseline`, `bun-linux-arm64`), the shipped files inside it (9.56). **Windows** 10 (1809 or later) and 11, 64-bit: an installer puts the executable and `yaz-client.exe` on the PC and runs BiblioViva as a Windows service from start-up (9.57); Docker Desktop is not a supported path. **Linux**: an AppImage for a desk computer (9.58), and a Debian package with a systemd service (`.deb`, amd64 and arm64) for a dedicated computer, a Raspberry Pi or a Linux PC, beside Docker (9.62). The window is the browser in app mode (Edge on Windows): `http://localhost` is a secure context, so the camera works there without HTTPS. No Tauri, Electron or Flatpak (the study `docs/studies/installable.md`).
- **Which host (Q149):** the library has **one computer**, used and switched off by its operator → the package for its system (the Windows installer or the AppImage). **Several computers** use BiblioViva, or it must answer while the desk computer is off → a dedicated computer that stays on, a Raspberry Pi or a Linux PC, with Docker or with the Debian package (the guide advises Docker with Tailscale, its compose file ready to copy, and the Debian package on the local network; Q158); in a library that has only Windows PCs, the installer on the PC that stays on (its service answers from start-up, nobody signed in).
- **macOS is not supported** (Q153): the executable cross-compiles for it, but a program that macOS accepts needs Apple's signing and notarization, a launchd service, its own copy of `yaz-client` and a Mac to test on, for a platform few Italian school libraries use.
- **32-bit (`linux/386`, `linux/arm/v7`) cannot run Bun:** Bun ships no 32-bit builds at all, so neither the app nor `bun:sqlite` can start there. Node.js has no official 32-bit Linux builds either (only community "unofficial builds" for `armv7l` and `x86`). Supporting 32-bit would therefore mean a second runtime path on Node with reduced features: `node:sqlite` instead of `bun:sqlite` (Drizzle has a driver for both), `adapter-node` instead of `adapter-bun`, `node:crypto` scrypt instead of `Bun.password` argon2id, no server-side image re-encoding (`Bun.Image`; photos would be processed client-side only), a `setInterval` scheduler instead of `Bun.cron`, `child_process` instead of `Bun.spawn`. Estimated cost: a runtime facade plus a second CI matrix, and a permanently slower, less tested variant.
- **Decision (Q63): 64-bit only.** Rationale kept for the record: a Raspberry Pi 3 or newer runs the 64-bit OS, and i386 machines are older than 2010. To keep the door open cheaply, every Bun-specific API is used through a tiny facade `#lib/server/runtime/` (password, image, scheduler, spawn, file) from Phase 1, so a Node runtime variant, should it ever be wanted, would touch only that folder.

---

### 3.22 Imports: validate, confirm, commit (Q74)

Every import (students 2.6, catalogue and Koha migration 3.9, open loans 3.9; the pictogram CLI of 3.8 follows the same validate-then-copy logic) follows the same three phases, implemented once: on the server the shapes, the mapping of the cells and the `import_batch` shell of every commit in `#lib/server/imports/pipeline.ts`, the upload, validate and commit steps in `handlers.ts` over one descriptor per import (`kinds.ts`: columns, size limit, detection, validation and commit), the remote functions only declaring their schemas and permission; on the client one wizard (`#lib/components/imports/import-wizard.svelte.ts` and `ImportShell.svelte`), each import adding its own questions:

1. **Validate** the whole file against the current data and configuration without writing anything: parse, map columns, normalise values, resolve references (existing barcodes, card numbers, classification codes, item types), detect duplicates and conflicts, and classify every row as `new`, `update`, `unchanged` or `error` with a plain-language reason. Some findings are **questions** rather than errors, e.g. "copies of the same title have different classes: enable the class-per-copy behaviour?" (§3.17), "students missing from the file: remove them?" (2.6); the wizard asks them here.
2. **Confirm**: the preview shows counts, the error grid and the questions. The "Importa" button is enabled **only when there are zero errors** (there is no "skip errors" option: the operator fixes the file or the data and validates again). Warnings are allowed and listed.
3. **Commit** in one transaction, with an `import_batch` row, the original file kept, and a summary; any failure rolls everything back and reports it.

Cells are read without control characters, and every text column has the length cap of the field in its form (read from the form's Valibot schema, `#lib/shared/text-limits.ts`; a longer cell is an error `tooLong` with the column and the cap). Columns have English names only (`#lib/shared/import-columns.ts`), grouped as required, keys and optional; the template is generated with the columns the operator chooses, and a missing key is announced with what replaces it (9.19, Q115).

Validation is a pure function over the parsed rows and a read-only snapshot, so it is unit-tested with fixtures for every kind of error and question.

### 3.23 Documentation site and generated screenshots (Q114)

The user manual, the guides and the presentation site show BiblioViva's screens as **screenshots generated from the running app**, never taken by hand.

- **Generated.** `bun run docs:shots` is a Playwright run (Chromium) on the test setup: a fresh database with the deterministic demo data, the fixed font configuration of the e2e tests (`tests/fixtures/fontconfig/`), the default colour set and the demo library's name. A shot list, `docs/shots.ts`, names each picture (`circulation/desk-ok`), the page it opens, the windows it is taken in (Q132: **computer** 1280 × 800 at scale 1, **tablet** 834 × 1194 at scale 2 — an upright 11-inch tablet —, **phone** 412 × 915 at scale 2; computer and phone are the windows of the e2e projects; a screen is taken in all three unless the shot names fewer, a detail usually in one), the steps that bring the screen to its state (a scan, a dialog opened, a menu unfolded) and, for a detail, the element to crop to (a desk message, a dialog, a badge). Each picture is taken in every language of the site, the interface switched with the tests' `?lang=` override. A step that fails or an element that is missing fails the run, so a change of the app that breaks a picture is seen at once; a picture that merely looks different is simply taken again.
- **Format: lossless WebP.** Exact pixels (text and thin lines stay sharp, no compression artefacts), about 60 % smaller than PNG, read by every current browser, encoded by `Bun.Image` (no new package). Tablet and phone screens are taken at scale 2, so they stay sharp on high-density screens; computer screens are shown scaled down to the text column. A figure with more than one window has a switch Computer / Tablet / Telefono (CSS only, no script) that starts on the window closest to the reader's screen (a media query) until the reader picks another.
- **Not committed.** The pictures are written to `site/.shots/<lang>/<name>.<window>.webp` (gitignored; `BV_SHOTS_LANGS` and `BV_SHOTS_WINDOWS` narrow a run, and each pass of a language and a window starts its own server on its own seeded folder, so the passes run side by side) by the site build and frozen with each release in the archive branch (below); the repository keeps the shot list, not the pictures. Only synthetic demo data appear, never a school's installation.
- **The prose stays Markdown.** The manual (`docs/{it,en}/manual/`) and the guides stay Markdown, readable on GitHub; a picture is placed by a marker line `<!-- figure: circulation/desk-ok -->`, invisible on GitHub. The site converts the Markdown with `Bun.markdown.html` (built into Bun, no new package), and replaces each marker with a numbered `<figure>`: the picture of the page's language, at its width, with its caption as the text alternative. The names of buttons, tabs and pages are written in bold in the prose, and the site check fails when a bold label is not a text of that locale's dictionaries (a short exception list covers bold used for emphasis), so the manual never names a button the app has renamed. `bun run site:check` fails on a marker missing from the shot list, a bold label missing from the dictionaries, a heading anchor missing in one language and a step-number mismatch between the languages. The conversion: `Bun.markdown` gives tables, task lists, code blocks, links and heading ids, and a thin layer of the site build adds the rest — notes and warnings are GitHub alerts (`> [!NOTE]`, `> [!WARNING]`, shown by GitHub too) turned into the site's boxes; the anchors of a page are the ones GitHub makes from its headings, in the page's own language, so a link with an anchor works on GitHub and on the site alike, and a help link of the app keeps one anchor per language (`#lib/ui/help-links.ts`); the parity of the headings between the languages is checked; links between the Markdown files are relative `.md` links, which work on GitHub and become site paths; the variant blocks of the installation steps (8.7) are kept or dropped by path; no footnotes and no raw HTML apart from the markers.
- **Publishing after a change (owner rule, ADR-050).** The site is published by hand only; so every change that alters what the documentation describes or shows (screens, quoted labels and messages, flows, settings, commands, installation, compose files) updates the pages of `docs/` and the shot list in the same commit, and the coding agent tells the owner that the site must be published again (and the home page built and uploaded again when it changed).
- **When the pictures are taken.** `bun run ci` takes every picture of the list in Italian (a broken step fails it) and builds the site with them (`BV_SHOTS_LANGS=it`), an English page showing the Italian pictures when it has none of its own; the site build of the Pages workflow and of a release takes them in every language. The manual's PDF (9.5) is printed from the built site.
- **Two sites (Q131, ADR-039).** The **home page** of `biblioviva.org` — the presentation, not versioned, Italian at `/` and English at `/en/` — is `home/`: two hand-written pages with the same markup in each language (`it.html`, `en.html`, a test keeps them mirrors), built by `bun run home:build` (`scripts/home-build.ts`: Lucide icons inlined as one sprite, the drawn screens, the addresses of the sites) into `home/dist/` and uploaded by hand to **Cloudflare Pages** (a direct-upload project: `bun run home:build` also writes `home/biblioviva-home.zip`, which the owner uploads; Cloudflare never builds from the repository); its one short script drives the scroll effects, and the page is complete and still without it or with reduced motion; a few inline lines in the head of the Italian page send a browser that prefers English, or neither language, to `/en/`, unless the visitor chose a language with a switch of `biblioviva.org` (the cookie `bv_lang` shared by the home page, the documentation and the public demo, ADR-047; the same switch in all three: a globe, then IT · EN); the links to the documentation and to the repository appear only once those sites are online (`ONLINE` in the build script: 9.7, 9.36). The **documentation** on `docs.biblioviva.org` is built by a Bun script, `scripts/site-build.ts` (`bun run site:build`; owner decision, ADR-043): the Markdown of `docs/` converted with `Bun.markdown` and a thin layer of its own (figures, notes and warnings, variant blocks, the pages of each installation path, links, the side menus read from the sections' READMEs), wrapped in the layout of the approved mock, written as plain files to `site/dist/` (gitignored) with the assets of `site/assets/` and the pictures of `site/.shots/`, and published by **GitHub Pages** (`site/CNAME`); `bun run site:serve` shows it locally (port 5175). No framework and no new dependency; the only scripts of the pages are the search and the few lines of the language switch (with the lines that open the box of a problem reached by its anchor, 9.46), and the root `/` opens the language of the cookie `bv_lang`, else the browser's. Neither site is **served by BiblioViva**: the app only links to them (9.5b); it keeps adapter-bun and server-side rendering, because it needs a server (sessions, database, remote functions).
- **Sections of the documentation (owner).** Six, named as nouns in the top bar: **Manuale** (for whoever works at the desk, catalogues or makes the cards: step-by-step guides of the tasks — "Catalogare un libro nuovo", as many as the real situations of a school library need (the guides are the part readers use most) — and one reference page per screen, the target of the help icons), **Amministrazione** (the administrator's account: the first steps in order, one guide for each of its tasks, the reference of the administration pages), **Installazione** (for whoever installs, without experience: the choice of computer and network, the material, then a path of numbered steps in the manner of GOV.UK's step by step — every step visible at the side, the ones done ticked —, each ending with a check before going on; then updating, moving, starting again after a failure, the local-network mode), **Aiuto** (common problems, the glossary — copia, segnatura, tessera, tailnet… —, how to ask for help), **Normativa** (for the head teacher, the DSGA, the DPO and the Responsabile per la transizione digitale: what the rules of the public administration ask — data protection with the ready texts for the record of processing and the notice, accessibility, open source, ICT security —, what BiblioViva does and what is left to the school; also one PDF per language, Q154) and, last, **Tecnica** (for whoever knows: deployment, the configuration reference, commands, templates, reports, languages, security — the Markdown of `docs/` as it is, with the contents on the right). Four kinds of page, never mixed (Diátaxis): a guide (one task from start to end: time, permission, what is needed, numbered steps with pictures, the result, possible problems, related pages), a reference page (one screen: what it is for, permission, where it opens from, the picture with numbered callouts and their legend, its parts and messages with stable anchors), an installation step and a technical page. Paths are `/<lang>/<section>/<page>/#<anchor>` with English names in every language (`/it/guide/catalog-a-new-book/`, `/it/manual/checkout/#…`, `/it/install/raspberry-tailscale/3-network/`); the Markdown folders map onto them: each language has its folder `docs/<lang>/`, the sections are folders inside it, so a language is added by adding one folder (`docs/<lang>/manual/guides/<page>.md` → `/<lang>/guide/<page>/`, `docs/<lang>/manual/screens/<page>.md` → `/<lang>/manual/<page>/`, `docs/<lang>/admin/` → `/<lang>/admin/`, `docs/<lang>/setup/` → `/<lang>/install/`, `docs/<lang>/help/` → `/<lang>/help/`, `docs/<lang>/compliance/` → `/<lang>/compliance/`, the English documents of `docs/` → `/<lang>/tech/`). The documentation's home lists the sections with their main pages, frequent questions, what is new in the release and the PDFs. **Search** (Q134): Pagefind, a static index built with the site, one per language, its script loaded only when the search opens; without JavaScript the button leads to the A–Z index (a dependency, with its ADR when 9.7 adds it). Beside the sections, one **overview of the features** (`docs/<lang>/features.md`, at `/<lang>/features/`, a card at the top of the documentation's home and a link on the home page): the settings first (the recommended values of the wizard, changed later from Amministrazione), then a short paragraph per area saying what can be done there, in a plain tone that is not promotional and without lists of links (the site's navigation lists the pages).
- **Tone (owner).** The documentation is serious and plain, neither chatty nor telegraphic: in Italian the instructions are in the infinitive as Italian manuals write them ("Premere **Salva**", "Leggere l'ISBN con il lettore"), the headings are nouns ("Procedura", "Occorrente", "Risultato", "Possibili problemi", "Verifica prima di proseguire"), every page opens with complete sentences saying what it is for, never a joke or a colloquial aside; English mirrors it with the imperative ("Press **Save**"). The home page addresses the visitor as *tu*, in a slightly serious tone. Everywhere the USB barcode scanner is the normal reader of cards, books and ISBNs; the phone is an optional extra, never presented as required.
- **One documentation, without versions (owner decision, ADR-042).** The site describes the current release only: it is built and published by hand with the manual Pages workflow, on the release's tag after each release (on `main` when only the text needs a correction; a push never publishes it, ADR-050), under `/<lang>/…` (e.g. `/it/manual/checkout/`: the same path in every language, so the language switch keeps the page), with the PDFs of the manual beside it (`/manual.it.pdf`, also attached to each release). There is no version selector, no path per release and no archive of old releases: old versions are not supported and an update is always painless (`setup.sh` again, or `docker compose pull`; the migrations run at start). The home page (`biblioviva.org`, Italian at `/`, English at `/en/`) always describes the current release too.
- **Look (owner).** The site has the layout and look of the mock the owner approved (the header with the five sections, the search and the language switch; the side menu of the section; the breadcrumbs; the step boxes of the guides and of the installation paths; the figure switch; the notes and warnings), whose stylesheet is the starting point of `site/`; it reuses the app's colour sets and type, light only; boxes have no accent stripe on the left — the side menu, the notes and warnings and every other box use a full light border or a tinted background.
- **Mocks of other programs (owner, ADR-046).** The documentation is self-contained: nothing in it is a screenshot taken by hand. Pages that BiblioViva does not draw (the Tailscale admin console, Raspberry Pi Imager, the phone's install prompt) are **mocks**: plain HTML pages in `docs/mocks/<area>/<name>.html` that draw the parts the step needs (the fields, buttons and labels named on the official page, no logos), taken by `docs:shots` in every language like the app's screens; as few as possible, the official pages being linked instead whenever they explain the step. A screen of BiblioViva that the test setup cannot bring to its state may be a mock too, until the shot list reaches it. Print outputs (cards, labels, slips) are pictures of the app's print pages, taken by `docs:shots` like any screen.

## 4. Data model (few essential fields; see Q7, Q8, Q11, Q30, Q42, Q53–Q55, Q58, Q72–Q75)

SQLite via Drizzle. Conventions: `id INTEGER PRIMARY KEY`, timestamps `TEXT` ISO-8601 UTC (`created_at`, `updated_at` on every table), dates `TEXT` `YYYY-MM-DD`, booleans `INTEGER 0/1`, enumerations as `TEXT` with `CHECK`. Soft deletes are **not** used (except patron anonymization).

### 4.1 `biblio` — bibliographic record

Aligned with the fields the library actually fills in Koha's fast cataloguing framework (Q73): nothing more.

| Column | Type | Notes |
|---|---|---|
| `id` | int PK | |
| `title` | text NOT NULL | UNIMARC 200$a |
| `subtitle` | text | 200$e |
| `original_title` | text (nullable) | the title of the original work, only when the book is a translation (Q123): UNIMARC 500$a when the original language (101$c) differs from the language of the text (101$a), else typed by hand; searched like the title (9.24) |
| `responsibility` | text | 200$f (+$g) statement as printed (display and search) |
| `author` | text NOT NULL | main author "Surname, Name" (700); **special values** from `catalog.specialAuthors` (`Anonimo`, `AA. VV.`, …) offered as quick picks when there is no personal author (Q73) |
| `publisher` | text NOT NULL | 210/214$c; special value `catalog.unknownPublisher` (`s.n.`) when unknown |
| `publication_place` | text | 210/214$a; special value `catalog.unknownPlace` (`s.l.`) |
| `publication_year` | int | 210/214$d |
| `isbn` | text UNIQUE (nullable) | normalised ISBN-13 |
| `issn` | text (nullable) | periodicals (011$a), Q75 |
| `ean` | text (nullable) | EAN-13 of non-book material (DVDs) when the scanned code is not an ISBN; no external lookup in v1 |
| `series` | text (nullable) | the narrative series, e.g. `Harry Potter` (Q84: typed by hand with suggestions; MARC 21 490/800/830 when a provider has it; never the UNIMARC 225/410 *collana*) |
| `series_number` | text (nullable) | number in the series as printed: `3`, `3.5`, `II`; sorted numerically when numeric |
| `physical_description` | text | the whole 215$a string, e.g. `120 p. : ill. ; 24 cm` (pages, illustrations and size together, Q73) |
| `dewey` | text | numeric part of 676$a only, reference (suggests `class_code` through `classification.deweyMap`) |
| `item_type` | text NOT NULL | code from `library.itemTypes` (drives loan rules / not-for-loan), the same for every copy of the title (Q139); a new record takes the first configured type |
| `kind` | text CHECK | `fiction` or `nonfiction` (§3.17, Q58); NULL while the record waits to be classified (9.21, Q117) |
| `genre_code` | text | fiction genre code from `classification.genres` |
| `reading_level` | text | fiction reading level, a code of `classification.readingLevels` (Phase 12.6), only when `classification.fictionByClass`; **NULL when `classification.classPerItem` is on** (the class then lives on each item, Q72) |
| `class_code` | text | non-fiction local class code (1–2 levels) from `classification.nonfiction` |
| `call_text` | text | the title's written part of the segnatura, `{{text}}` (Q143); NULL follows the scheme's proposal (the author's initials), an empty string is no text |
| `subjects` | text | JSON array (606); free keywords, searchable |
| `notes` | text | general note (500$a / internal) |
| `cover_path` | text | relative to uploads |
| `cover_source` | text (nullable) | `photo`, `googlebooks`, `amazon`, `openlibrary`, `upload` (§3.9) |
| `source` | text | `manual` / `z3950:sbn` / `openlibrary` / `import` |
| `source_id` | text | e.g. SBN BID `IT\ICCU\RMB\0803390` |
| `created_by`, `updated_by` | int FK staff_user | |

Dropped on purpose (Q73): contributors, edition, language, summary, separate page count (the series is kept, Q84; the original title of a translation is kept, Q123). Indices: `isbn`, `author`, `publication_year`, `kind`, `genre_code`, `class_code`, `reading_level`. FTS5 virtual table `biblio_fts(title, original_title, subtitle, author, responsibility, publisher, subjects, isbn, series)` with `tokenize = 'unicode61 remove_diacritics 2'`, kept in sync by triggers.

### 4.2 `item` — physical copy

| Column | Type | Notes |
|---|---|---|
| `id` | int PK | |
| `biblio_id` | int FK NOT NULL | ON DELETE RESTRICT |
| `barcode` | text UNIQUE NOT NULL | the configured copy format for items created in the app (default `YYYY-CNNNN`); older formats, legacy plain counters and `YYYY-NNNN` accepted as-is (§3.7) |
| `call_number` | text | shelf mark ("segnatura" in the UI), e.g. `B 4 DEL`: computed by the server from the scheme (§3.17, Q143), never typed; on the copy, because the level per copy changes it (Q139); NULL while the record waits to be classified |
| `call_head` | text | its shelf part (`B 4`): the spine band's large line and the inventory's shelf |
| `call_text` | text | the copy's written part, `{{copytext}}` (Q143), only with a scheme that has it (the free one) |
| `reading_level` | text | **only when `classification.classPerItem` is on** (Q72): the reading level this copy is shelved for; NULL otherwise (the biblio carries it) |
| `enumeration` | text | issue designation for periodicals, e.g. `2026, n. 3` (Koha 952$h), Q75 |
| `status` | text CHECK | `available` (default), `lost`, `damaged`, `in_repair`, `withdrawn` — "in repair" is a status, not a flag (Q73); "on loan" is derived from open loans, not stored (Q42) |
| `not_for_loan` | int 0/1 | reference copies |
| `acquisition_date` | date | |
| `notes` | text | one note per copy |
| `barcode_label_printed_at`, `spine_label_printed_at` | text | pending-label tracking per label kind (§3.12) |

Dropped on purpose (Q73): physical location (single library, no shelving locations beyond the classification), price, separate public/private notes. Indices: `biblio_id`, `status`, `reading_level`. Unique partial index on `loan(item_id) WHERE returned_at IS NULL` guarantees one open loan per item.

### 4.3 `patron`

| Column | Type | Notes |
|---|---|---|
| `id` | int PK | |
| `card_number` | text UNIQUE (nullable) | the configured card format (default `CNNNNNN` with a mod-23 check letter); older formats and legacy counters accepted as-is (§3.7) |
| `external_id` | text UNIQUE (nullable) | stable id from the school register (matricola), used to match imports |
| `first_name`, `last_name` | text NOT NULL | |
| `search_name` | text | lower-case, diacritics stripped "lastname firstname" for prefix search |
| `patron_type` | text CHECK | `student`, `teacher` (Q11 resolved: library operators are not patrons, they are staff accounts of §3.5) |
| `class_group_id` | int FK `class_group` | the class of a student, the teachers group of a teacher (Phase 12, Q94, Q102); NULL when the class upgrade left a student without one |
| `level_code` | text | the student's year, a code of `school.levels` hosted by the group (a pluriclasse hosts several); NULL for teachers |
| `email` | text | optional: the school's own address of the student or teacher (internal mail, no access from outside), shown on the patron's page and used by the notices of 10.2 (Q11, Q122); no phone |
| `photo_path` | text | |
| `card_printed_at` | text | last card print (used by the "senza tessera stampata" quick filter) |
| `status` | text CHECK | `active`, `anonymized` (a removed student is anonymized at once, Q32). There is no manual block state (Q79). |
| `circulation_note` | text | shown as an alert at checkout (Koha "message") |
| `notes` | text | |
| `anonymized_at` | text | |

Indices: `search_name`, `class_group_id`, `level_code`, `status`, `patron_type`.

### 4.3a `class_group` and `class_group_level` (Phase 12)

A class is an object of its own (Q94): `class_group` (`id`, `kind` `students` | `teachers`, `name` — the section or the name, `B`, `Coccinelle`, `Docenti` —, `stage` for a teachers group, `notes`, `archived_at`) and `class_group_level` (`group_id`, `level_code`: the years a students group hosts, several for a pluriclasse). Groups are persistent cohorts (`3 B` becomes `4 B` at the class upgrade by changing its level, Q100), archived when empty, never deleted. The years themselves are configuration (`school.levels`, mirrored into `school_level` with `school_setting` for the class label template), and the view `patron_class` gives every patron's class label (`3 B`, a teachers group's name) for the screens and the reports.

### 4.4 `loan`

| Column | Type | Notes |
|---|---|---|
| `id` | int PK | |
| `item_id` | int FK NOT NULL | |
| `patron_id` | int FK NOT NULL | |
| `issued_at` | text NOT NULL | timestamp |
| `due_date` | date NOT NULL | |
| `returned_at` | text | NULL = open |
| `renewals` | int default 0 | |
| `last_renewed_at` | text | |
| `issued_by`, `returned_by` | int FK staff_user | |
| `patron_type_snapshot` | text | for statistics (§3.13) |
| `level_snapshot`, `level_position_snapshot`, `stage_snapshot`, `group_id_snapshot`, `group_snapshot`, `class_label_snapshot` | text/int/text/int/text/text | the class at issue time, never rewritten (Q95) |
| `school_year` | text | `2026/2027` |
| `notes` | text | |

Indices: `(item_id) WHERE returned_at IS NULL` UNIQUE, `(patron_id, returned_at)`, `due_date`, `school_year`.

### 4.5 `loan_event` (audit trail of circulation)

`id`, `loan_id` FK, `type` (`issue`, `renew`, `return`, `lost`, `found`, `override`, `notice_printed`, `due_change`: a due date moved to a visit of the class, step 9.70), `at`, `by_user_id`, `details` (JSON: old/new due date, reason, notice group).

### 4.6 `staff_user`, `session`

`staff_user`: `id`, `username` UNIQUE, `password_hash`, `display_name`, `roles` (JSON array), `active`, `must_change_password`, `source` (`config` for accounts mirrored from `security.users`, `database` for accounts created from the admin UI in Phase 10.1), `last_login_at`.
`session`: `id` (token hash) PK, `user_id` FK, `created_at`, `expires_at`, `last_seen_at`, `ip`, `user_agent`.

### 4.7 Supporting tables

- `sequence` (`name` PK, `value`): atomic counters, one per format: `card:<pattern>` and `item:<pattern>:<YYYY>` (§3.7).
- `metadata_cache` (`key` PK, `provider`, `payload` JSON, `fetched_at`).
- `audit_log` (`id`, `at`, `user_id`, `action`, `entity`, `entity_id`, `details` JSON).
- `import_batch` (`id`, `kind` patrons|catalog|loans, `filename`, `stored_path` under `DATA_DIR/imports/<id>/`, `mode`, `started_at`, `finished_at`, `summary` JSON, `by_user_id`) — traceability of imports; the original file is kept.
- `print_list` (`id`, `kind` patrons|items, `name`, `created_by`, `created_at`, `updated_at`, `last_printed_at`) and `print_list_entry` (`list_id`, `entity_id`, `position`, `added_at`, UNIQUE(`list_id`, `entity_id`)) — the lists used to print cards and labels (§3.12).
- `class_photo_sheet` (`id`, `class_group_id` or `print_list_id` — exactly one —, `path`, `width`, `height`, `detected_at`, `uploaded_by`, timestamps) and `class_photo_frame` (`id`, `sheet_id`, `position`, `corners` JSON, `crop_path`, `state` pending|ignored|saved, `patron_id`, `assigned_at`, `saved_at`, timestamps) — the pictures with many photos of the census and their frames (Phase 13); one frame per patron among the pictures of a class or list, checked by the service. Details in `docs/database.md`.
- `note` (`id`, `body`, `color` yellow|pink|green|blue|orange, `pinned`, `created_by`, `created_at`, `archived_at`, `archived_by`) — the staff notes ("Segnalazioni", step 9.18, Q113): written once, never edited; archived, pinned to the dashboard, restored and deleted by the administrator only.
- `calendar_event` (`id`, `starts_on`, `ends_on` nullable, `title`, `notes`, `created_by`, `updated_by`, timestamps) — the notable dates of the calendar (step 9.25, Q125): free text, one day or a period, no types and no classes.
- `class_visit_slot` (`id`, `class_group_id`, `weekday` 0–6, `starts_at` and `ends_at` `HH:MM`, `every_weeks` 1–4, `starts_on` nullable, timestamps; UNIQUE(`class_group_id`, `weekday`, `starts_at`)), `class_visit_skip` (`id`, `class_group_id`, `skipped_on`, `moved_to` and `moved_starts_at` nullable, `reason`, `created_by`, `created_at`; UNIQUE(`class_group_id`, `skipped_on`)) and `class_visit` (`id`, `class_group_id`, `visited_on`, `class_label`, `school_year`, `opened_at`, `opened_by`, `closed_at`, `loans`, `returns`; UNIQUE(`class_group_id`, `visited_on`)) — the weekly timetable of the visits of the classes, the visits cancelled or moved and the register of the visits made (§3.8, step 9.70); the first two are emptied by the class upgrade, the register keeps the label the class had that day. Details in `docs/database.md`.
- No `hold` table: reservations are not planned (Q16 resolved).

Everything else (loan rules, holidays, item types, sections) is configuration, not data (§3.6).

---

## 5. Phases and steps

Each step lists **Goal**, **Tasks**, **Deliverables**, **Acceptance criteria** and **Depends on**. Tick the checkbox when done.

### Phase 0 — Bootstrap (repository and toolchain)

- [x] **0.1 Dev environment and repository hygiene**
  - Tasks: verify `bun --version` ≥ 1.4.4 (`bun upgrade` otherwise); verify `podman` (or docker) can run `oven/bun:1.4.4-slim`; install `yaz` on the development host (`sudo dnf install yaz`) and verify `yaz-client -V`; replace the .NET `.gitignore` with one for Bun/SvelteKit (`node_modules`, `.svelte-kit`, `build`, `local/`, `.env*` except `.env.example`, `test-results`, `playwright-report`, `*.db*`); `LICENSE` already holds the GPL-3.0 text (Q24 resolved): set `"license": "GPL-3.0-or-later"` in `package.json` and add `// SPDX-License-Identifier: GPL-3.0-or-later` headers to source files (ESLint header rule or a CI grep).
  - Deliverables: updated `.gitignore`, `.editorconfig`, `docs/STATUS.md` (empty checklist mirrored from §5), `docs/DECISIONS.md` (ADR-000 "Plan accepted").
  - Acceptance: `bun --version` ≥ 1.4.4; `yaz-client -V` prints a version; `git status` clean after commit.
  - Depends on: —

- [x] **0.2 Scaffold SvelteKit 3 with Bun**
  - Tasks: run `bunx sv@next create . --template minimal --types ts --install bun --no-add-ons --no-dir-check` (the directory is not empty; done in 0.1); then `bunx sv@next add tailwindcss eslint prettier vitest playwright` answering: no Tailwind plugins, Vitest unit + component, Playwright yes (no Paraglide: localization is set up in 0.8). Replace the adapter with `@sveltejs/adapter-bun@next` and configure `vite.config.ts` as in §3.3 (async + remote functions enabled). Pin **exact** versions from §2 in `package.json` (no `^`, `~` or ranges; run `bun pm untrusted`-free installs with `bun install --exact` or edit the file), run `bun install`, commit `bun.lock`; add `"license": "GPL-3.0-or-later"`.
  - Add `package.json` scripts: `dev`, `build` (`bun run --bun vite build`), `preview`, `start` (`bun ./build`), `check` (`svelte-check`), `lint` (eslint + prettier check), `format`, `test` (`vitest run`), `test:e2e` (`playwright test`), `db:generate`, `db:migrate`, `db:seed`, `config:check`, `auth:hash-password`, `classification:import-images`, `z3950:test`, `docker:build`.
  - Deliverables: running skeleton; `README.md` with quick-start commands.
  - Acceptance: `bun run dev` serves a page; `bun run build && bun ./build` serves the same page on :3000; `bun run check` and `bun run lint` pass; `bun run test` runs the sample test; `bunx playwright test` passes the sample test (if Playwright's runner fails under Bun, run it with Node and document it, Q37).
  - Depends on: 0.1

- [x] **0.3 Tailwind CSS 4 and Skeleton v5**
  - Tasks: install `@skeletonlabs/skeleton` and `@skeletonlabs/skeleton-svelte` (5.0.1). `src/app.css`: `@import 'tailwindcss'; @import '@skeletonlabs/skeleton'; @import '@skeletonlabs/skeleton-svelte'; @import '@skeletonlabs/skeleton/themes/cerberus';` (theme per Q51; a custom theme generated with Skeleton's theme generator goes to `src/lib/theme.css`) [verified in 0.3 against https://www.skeleton.dev/docs/get-started/installation/sveltekit: Skeleton 5 works with the SvelteKit 3 RC]; `<html data-theme="…">` in `app.html`; **light theme only**: `color-scheme: light` on `:root`, no `data-mode="dark"`, no `prefers-color-scheme: dark` handling anywhere (§3.18); the type of §2.2 (Inter and JetBrains Mono served by the app, works offline); `/dev/ui` route (dev-only) showing buttons, inputs, select, `Combobox`, `Dialog`, `Toast`, `Tabs`, badges, cards, `Pagination` at 412 px and 1280 px.
  - Deliverables: `app.css`, `/dev/ui`.
  - Acceptance: Tailwind utilities and Skeleton presets apply; the Zag-based `Dialog`, `Toast`, `Combobox` and `Tabs` work with keyboard and screen reader (axe clean); no Flowbite, daisyUI or ApexCharts package in `package.json`.
  - Depends on: 0.2

- [x] **0.4 SVAR DataGrid integration**
  - Tasks: install `@svar-ui/svelte-grid` and `@svar-ui/grid-locales`; create `#lib/components/DataGrid.svelte` wrapping `<Willow><Grid …/></Willow>` with the SVAR locale pack switched by the app locale (`it`/`en`), default column behaviour (resize, sort), virtual scrolling, row click → callback, responsive/touch mode enabled, an `emptyText`; map the SVAR `--wx-*` CSS variables to the Skeleton theme tokens (colours, font, radius) so the grid follows the theme. Check Tailwind preflight vs SVAR CSS (tables, borders) and fix with a scoped `@layer` if needed.
  - Deliverables: wrapper component + demo on `/dev/ui` with 10 000 generated rows.
  - Acceptance: 10 000 rows scroll smoothly (virtualised), sorting works, grid usable at 412 px (horizontal scroll, no layout break), colours consistent with the light theme.
  - Depends on: 0.3

- [x] **0.5 Code quality tooling**
  - Tasks: ESLint 10 flat config with `eslint-plugin-svelte` + TypeScript rules (strict), Prettier with svelte + tailwind plugins, `svelte-check --threshold error`, `tsconfig` `strict: true`, `noUncheckedIndexedAccess: true`. Add a `bun run ci` script that runs lint + check + test.
  - Acceptance: `bun run ci` green on the skeleton.
  - Depends on: 0.2

- [x] **0.6 Test scaffolding**
  - Tasks (see §7): Vitest workspace with a `server` project (files `src/lib/server/**/*.test.ts`, `src/lib/shared/**/*.test.ts`) and a `client` project in **browser mode** (`@vitest/browser`, Playwright provider, Chromium) for `.svelte` component tests; `@vitest/coverage-v8` with the §7 thresholds; a DB test helper that creates an in-memory `bun:sqlite` DB and applies migrations; Playwright config with projects `desktop-chromium` (1280 × 800) and `mobile-chromium` (viewport 412 × 915 CSS px, `deviceScaleFactor: 2`, `hasTouch`, `isMobile`; Chromium is the only target browser, no device emulation beyond viewport, Q77), a `webServer` that boots the app on a temporary seeded `DATA_DIR`, trace and video on first retry, an axe helper (`@axe-core/playwright`), the fake-camera launch flags, and `tests/snapshots/` for visual baselines; page-object skeleton in `tests/e2e/pages/`; fixture folder `tests/fixtures`.
  - Acceptance: one server test using the DB helper, one component test in browser mode, and one Playwright spec (login page renders, axe clean) pass on the chromium projects; a coverage report is generated.
  - Depends on: 0.5

- [x] **0.7 CI workflow (lint, check, test, build)**
  - Tasks: `.github/workflows/ci.yml`, started by hand only (ADR-054; `bun run ci` runs locally before every push): `oven-sh/setup-bun` → `bun install --frozen-lockfile` → the steps of `bun run ci` (lint, check, unit, component, chromium e2e) → `bun run build`; Playwright Chromium cached; a `slow.yml` workflow, also by hand, runs the visual snapshots and the slow suites. Image publishing comes in Phase 8 (GitHub, Q23).
  - Acceptance: CI green on the main branch.
  - Depends on: 0.6

- [x] **0.8 Localization setup (sveltekit-i18n, Italian + English)**
  - Tasks: install `sveltekit-i18n`; `src/lib/i18n/index.ts` with `config` (loaders for `it` and `en`, one per namespace, `routes` filters) and the client instance; `hooks.server.ts` sets `locals.locale` from `ui.locale` (§3.16), `<html lang>` through `transformPageChunk`; `+layout.server.ts` returns the snapshot; root layout hydration from the snapshot; the language is chosen once in the first-run wizard (1.11) and changed only in `config.json`; a `?lang=` override is allowed only in development and in tests; `#lib/i18n/server.ts` with `tServer()`; both dictionaries filled for every screen built from now on; unit test for key parity between `it/*.json` and `en/*.json`; CI heuristic (warning only) for hardcoded UI strings in `.svelte` files.
  - Acceptance: the same page renders in Italian and in English depending on `ui.locale`; changing the value and reloading the configuration switches every page, printed material and export without restart (e2e); key-parity test passes and fails the build when the `it/` and `en/` key sets differ (Q50).
  - Depends on: 0.2

- [x] **0.9 Design foundations: theme, icons, layout patterns**
  - Tasks: choose and configure the Skeleton theme (Q51) and document the tokens (primary, secondary, tertiary, semantic success/warning/error/info, surface scale, radius, spacing) in `docs/design-system.md`; install `@lucide/svelte` (Q62 resolved: Lucide directly, no Iconify); icon conventions (per-icon imports `@lucide/svelte/icons/<name>` so only used icons are bundled, sizes 16/20/24, `aria-hidden` on decorative icons, `aria-label` on icon-only buttons) and the icon map `#lib/ui/icons.ts` (patron, teacher, book, copy, barcode, scan, camera, print, label, spine, loan, return, renew, overdue, report, settings, …) so one concept always has one icon; `StatusBadge.svelte` (colour + icon + text for item status, loan state, patron status, pending prints); layout pattern components `PageHeader`, `ListToolbar`, `FormLayout` (sections, sticky save bar on mobile, inline validation), `DetailLayout` (header card + tabs), `EmptyState`, `Loading`; `/dev/ui` becomes the living style guide showing every pattern and every status triple.
  - Acceptance: `docs/design-system.md` written; `/dev/ui` shows every pattern; axe clean; a unit test checks that every text/surface token pair of the theme has contrast ≥ 4.5:1; `grep -r "prefers-color-scheme: dark" build/` is empty after `bun run build`.
  - Depends on: 0.3, 0.4

### Phase 1 — Core platform (config, database, auth, app shell)

- [x] **1.1 Configuration loader**
  - Tasks: `#lib/server/config/{schema.ts,load.ts,defaults.ts}`; Valibot schema for Appendix A (including the `classification` taxonomy: unique codes, non-fiction depth ≤ 2, `deweyMap` prefixes, image files existing → warning only; `labels.stocks` geometry must fit the page, and the rows of every stock referenced by a multi-cell label template must be a multiple of its `unit.cells`; `security.users`: unique usernames, roles that exist in `security.roles`, `passwordHash` or `password` present, at least one active account with `admin`); merge `config.json` + `calendar.*.json`; typed `getConfig()`; `bun run config:check`; `config/config.example.json` fully commented via `_comment` keys (JSON has no comments) and mirrored in `docs/config-reference.md`; first-run copy of the default `reports/`, `templates/` and `classification/images/` into `CONFIG_DIR` when missing (`config.json` itself is created by the wizard, 1.11); SIGHUP/admin reload hook.
  - Acceptance: unit tests for valid/invalid configs (missing keys, bad dates, unknown item type in rules) with readable error paths; server refuses to start on invalid config.
  - Depends on: 0.6

- [x] **1.2 Database layer, migrations, seed**
  - Tasks: `drizzle.config.ts` (dialect sqlite, driver bun-sqlite, `out: ./drizzle`); `#lib/server/db/schema.ts` with every table of §4; `client.ts` opening `DATABASE_PATH` with `PRAGMA journal_mode=WAL; foreign_keys=ON; busy_timeout=5000; synchronous=NORMAL` plus `cache_size`, `mmap_size` and `wal_autocheckpoint` from the `performance` profile (§3.14); `migrate.ts` applying `drizzle/` migrations at startup (in `hooks.server.ts` `init`) and a custom SQL migration for FTS5 tables + triggers (Drizzle cannot model virtual tables); startup check that `fts5` is available (`SELECT fts5(?)` or creating a temp virtual table) with a clear error; `sequence` helpers (`nextValue(name)` inside a transaction); `seed.ts` with faker `it` locale (fixed seed): 300 patrons (classes 1–5 × sections A–D + 30 teachers) with a mix of legacy card numbers and new 10-digit ones, 2 000 biblios, 2 500 items with a mix of legacy barcodes (plain counters, `YYYY-NNNN`) and new `YYYY-NNNNC`, 3 000 loans across two school years, some overdue by more than 5 days (for the notices), copies of one title in two different classes (for the `classPerItem` question). (Revised by 9.12: 4 000 biblios, 5 000 items and ~4 000 loans, every card and copy in the current format.) (Patron photos, owner request: about half of the patrons get a photo, one of the 30 synthetic cartoon portraits of `demo/photos/` — cut from `docs/reference/demo/portraits-sheet.jpg`, listed with gender and age in `photos.json` — stored like a real photo with the configured format and size; faces follow the gender of the first name and the patron type and are shared by several patrons; class 2 C stays without photos for the photo census demonstration of Phase 13. `seed-photos.ts`, used by `db:seed` and by the wizard's demo data; the container ships `demo/`.) (Print lists, owner request: three lists of patrons — cards to reprint, a reading group, the teachers' cards — and two of copies — labels of new arrivals, the copies of one series in order — so lists, the basket and printing from a list show at once in the demo.)
  - Note: bun:sqlite may raise `SQLITE_LOCKED` on DDL touching FTS5 tables while cached statements exist → call `db.clearQueryCache()` before running migrations.
  - Acceptance: fresh DB migrates in < 1 s; seed runs in < 10 s; `biblio_fts` returns results for a prefix query; tests for sequences under concurrent transactions.
  - Depends on: 1.1

- [x] **1.3 Authentication and sessions**
  - Tasks: `#lib/server/auth/{password.ts,session.ts,rbac.ts}` (§3.5) and the runtime facade `#lib/server/runtime/{password,image,scheduler,spawn}.ts` (§3.21); `hooks.server.ts` `handle` → `locals.user`, security headers; `login.remote.ts` (`form`) + `/login` page (Italian, mobile-friendly, autofocus); logout `command`; `requireUser(permission?)` helper using `getRequestEvent()` (permission names only, §3.5); accounts from `security.users` (§3.5) mirrored into `staff_user` on startup and on config reload (`#lib/server/auth/config-users.ts`); `bun run auth:hash-password` CLI (argon2id hash to paste into `config.json`); plain-password warning in `config:check` and on the admin dashboard; when no account exists yet (fresh install), the app starts in **setup mode** and every route redirects to the first-run wizard (1.11); login rate limiting.
  - Acceptance: tests: hash/verify, session expiry and sliding renewal, rate limiter, `requireUser` 401/403 behaviour, config mirroring (account added, password changed, account removed → deactivated, unknown role → config error), plain-password warning; e2e: login → dashboard → logout; cookies are `HttpOnly; Secure; SameSite=Lax` in production.
  - Depends on: 1.2

- [x] **1.4 Permissions and roles from configuration, UI gating**
  - Tasks: `permissions.ts` with the fixed permission list of §3.5 and roles loaded from `security.roles` (validated: unknown permission names rejected, `admin` must keep `*`); `can(user, permission)` used by remote functions (server) and by the nav/layout (client, via `locals.user` passed from `+layout.server.ts`); a test that iterates every exported remote function module and asserts it calls `requireUser` (simple static check: grep for `requireUser(` in each handler, or a runtime wrapper `guarded()` that all remote functions must use).
  - Acceptance: unit tests for the matrix; the static/runtime guard test passes; unauthorized navigation renders 403 page.
  - Depends on: 1.3

- [x] **1.5 App shell and navigation**
  - Tasks: `(app)/+layout.svelte`: desktop sidebar + top bar; mobile bottom navigation (Skeleton Navigation Bar: loans, catalog, patrons, more) with large touch targets; user menu; global toast (Skeleton `Toast.Group` with `createToaster`, `#lib/ui/toaster.ts`); localized error pages (`+error.svelte`); `healthz/+server.ts` returning `{ status, version, db: 'ok' }` without auth; app version from `package.json`; `<html lang>` from `ui.locale` (§3.16, no language switch in the UI).
  - Acceptance: Lighthouse mobile (dev build) ≥ 90 for the dashboard skeleton; keyboard navigation works; e2e smoke on the 412 px and 1280 px viewports.
  - Depends on: 1.4

- [x] **1.6 Shared components**
  - Tasks: `BarcodeInput.svelte` (§3.7: burst detection, normalisation, `onscan(kind, value)` callback, manual-typing mode, optional "camera" button that lazy-loads the scanner from `#lib/scanner`), `CameraCapture.svelte` (getUserMedia wrapper: device selection, facingMode `user`/`environment`, torch when supported, snapshot to canvas, error messages for denied permission / insecure context), `ConfirmDialog.svelte` (Skeleton `Dialog`), `FormErrors.svelte` (renders remote-form issues), `EmptyState.svelte`, `PageHeader.svelte`, `ClassBadge.svelte`.
  - Acceptance: component tests for `BarcodeInput` normalisation table (`2026'0042` → `2026-0042`, `2026-0042` → legacy item, `0000123` → ambiguous legacy resolved by lookup, `1234567897` → card with valid check digit, `9788804668237` → isbn); `CameraCapture` shows a clear message when `navigator.mediaDevices` is missing (HTTP) instead of failing silently.
  - Depends on: 1.5

- [x] **1.7 Audit log**
  - Tasks: `services/audit.ts` (`audit(actor, action, entity, id, details)`); called by every mutating service; admin page `/admin/audit` with grid + filters (date, user, action); retention job (`privacy.auditRetentionMonths`, Q39).
  - Acceptance: every mutating service test asserts an audit row; audit rows never contain names/photos (test with seeded PII strings).
  - Depends on: 1.4

- [x] **1.8 Staff accounts page (admin)**
  - Tasks: `/admin/users` read-only list of the accounts mirrored from `security.users` (username, display name, roles, active, plain-password warning, last login) with the instructions to edit them in `config.json`; "Genera hash password" helper (enter a password, get the argon2id hash to paste); "Ricarica configurazione" button; cannot end up without an active admin (config validation). Creating and editing accounts from the UI is Phase 10.1.
  - Acceptance: e2e: an account with role `circulation` logs in and the nav shows only circulation items; the hash helper output verifies with `Bun.password.verify`.
  - Depends on: 1.7

- [x] **1.9b Photos and covers in the backup, full export archive** (owner request)
  - Tasks: the daily job of 1.9 keeps the SQLite snapshot **and** mirrors `DATA_DIR/uploads/` (patron photos, covers) into `BACKUP_DIR/uploads/` (copy only new or changed files, delete what disappeared, so the off-site `rclone sync` of Q35 carries the images too without re-uploading everything each night); the `/admin/backups` page shows what a backup contains (database, number of photos and covers) and the restore procedure covers the images; **"Esporta tutto"**: an admin-only download of one ZIP built as a stream (`fflate` `Zip` with store for images, deflate for text) containing `db/biblioviva.db` (a fresh `VACUUM INTO` snapshot), `uploads/**` and `config/**` (config.json, the fragments, `labels/stocks`, the card and label template folders with their images, the classification images), plus a `manifest.json` (app version, dates, counts) — nothing is buffered in memory or written to disk beyond the snapshot; `bun run backup:restore <zip>` (or the documented manual unpacking) rebuilds `DATA_DIR` and `CONFIG_DIR` from such an archive; the setup guide explains both the nightly backup and the full export in plain words.
  - Acceptance: unit tests for the mirror (new, changed, removed files) and for the archive (entries, manifest, the snapshot opens read-only, a 1 000-photo fixture streams without holding the files in memory); e2e: "Esporta tutto" downloads a ZIP whose entry list matches the fixture data; restore round-trip test on a temp folder.
  - Depends on: 1.9, 2.3, 3.7

- [x] **1.9 Backups (daily, cron expression)**
  - Tasks: `services/backup.ts`: `VACUUM INTO 'BACKUP_DIR/biblioviva-YYYYMMDD-HHmm.db'` (bound parameter; the backups volume of 9.35), retention `backup.keepDays`, scheduled with in-process `Bun.cron(backup.cron, …)` started from `hooks.server.ts` `init` (guard against multiple starts in dev); admin page `/admin/backups`: list, "Esegui backup ora", download (admin only, streamed with `Bun.file`), restore procedure documented (stop container, replace file, start). Uploads are not included in the DB backup → `docs/deploy.md` explains volume-level backup (superseded by 1.9b: images mirrored into the backup folder and a full export archive). **Off-site copies (Q35):** optional compose service `offsite` (official `rclone/rclone` image, `profiles: [offsite]`, `./backups` mounted at `/backups`, `./rclone/rclone.conf` mounted read-only, a tiny loop that runs `rclone sync /backups <remote>:biblioviva-backups --min-age 1m` one hour after `backup.cron` and writes `/backups/offsite.json` with the result and timestamp); the backups page shows "Ultima copia esterna" from that file and warns when it is older than 2 days; `backup.offsite: { enabled, remote }` in config only documents the intent (the service is configured in compose and `rclone.conf`); by default the copy goes into a folder of another disk (`OFFSITE_DIR` → `/offsite`, no rclone configuration), and any rclone destination can replace it (an account the school already has, ADR-049); `docs/deploy.md` explains both and links to rclone's documentation.
  - Acceptance: test creates a backup from an in-memory-seeded DB file and reopens it read-only; cron handle is stopped on `sveltekit:shutdown`.
  - Depends on: 1.2

- [x] **1.10 Table export service (CSV and ODS)**
  - Tasks: `#lib/server/export/{csv.ts,ods.ts}` (§3.19) with a common `TableExport` descriptor (columns with type and label, rows iterator); ODS writer with `fflate` (mimetype stored first and uncompressed, `content.xml`, `META-INF/manifest.xml`, typed cells, header row, column widths); `ListToolbar` "Esporta" menu wired to a remote `command` that re-runs the grid's query with the current filters/sort/visible columns and streams the file; file names `<table>-<YYYYMMDD-HHmm>.csv|ods`.
  - Acceptance: unit tests (CSV escaping and BOM, ODS opens in LibreOffice — verified by parsing the zip and validating `content.xml` against the expected structure; numbers and dates typed); e2e: export the patrons grid filtered by class to CSV and ODS.
  - Depends on: 0.4, 1.2

- [x] **1.11 First-run wizard and demo data**
  - Tasks: when `CONFIG_DIR/config.json` is missing or `ui.setupCompleted` is false, `hooks.server.ts` redirects every request to `/setup` (no auth): step 1 language (`it`/`en`, applied immediately to the wizard itself), step 2 theme colour (a handful of Skeleton light presets shown as swatches, `ui.theme`), step 3 library name and school type (`library.name`, `library.schoolType`, `library.maxClassYear`), step 4 passwords: the admin password and the three shared role accounts (`prestiti`, `catalogo`, `tessere`), each field prefilled with a generated password that the operator can replace; all hashed into `security.users[*].passwordHash`; the summary page shows them once and reminds that later changes go through `config.json` with the hash helper of 1.8, step 5 optional **"Carica dati dimostrativi"** (runs the seed of 1.2 inside the container: synthetic patrons, books, loans; the app then shows a persistent "Dati dimostrativi" badge and an admin action "Svuota dati dimostrativi" that resets the database and uploads), step 6 summary → writes `config.json` (from `config.example.json`, keeping the comments), sets `ui.setupCompleted = true`, reloads the configuration and lands on the login page. The `DEMO=1` environment variable pre-ticks the demo option (used by the demo compose file). The wizard and the appearance page (2.3b, `ui.theme` only) are the only places where the app writes the configuration before Phase 11; it refuses to run again once completed (the admin can rerun it by deleting the flag).
  - Acceptance: e2e: fresh data directory → wizard in Italian → switch to English on step 1 → complete with demo data → login → dashboard shows demo badge and seeded counts; `config.json` validates with `config:check`; rerunning `/setup` after completion returns 404.
  - Depends on: 1.3, 1.2, 0.8, 0.9

- [x] **1.12 About page** (owner request)
  - Tasks: `/about` (every logged-in account; link in the account menu and in the sidebar footer next to the version): application name, version (`APP_VERSION`), licence (GPL-3.0-or-later), the link to the repository; **the list of the libraries used with their exact versions, generated at build time from `package.json` + `bun.lock`** (`scripts/generate-licenses.ts` → `src/lib/generated/dependencies.json`: name, version, licence, homepage for every runtime dependency; a test fails when the file is stale, like the themes and the locale list), grouped runtime / development, with the licence text linkable; the YAZ CLI and the container base image listed as system components. Italian and English.
  - Acceptance: e2e opens `/about`, sees the version of `package.json` and finds `@sveltejs/kit` with its pinned version in the list; the stale-check test.
  - Depends on: 1.5

- [x] **1.13 Presentation site skeleton (GitHub Pages, "coming soon")** (owner request)
  - Tasks: `site/` folder published by a GitHub Actions workflow (`.github/workflows/pages.yml`, static upload of `site/`, no build step); `site/CNAME` with `biblioviva.org`; a single modern "coming soon" page (logo, one sentence per language on what BiblioViva is, links to the repository and the READMEs), light theme, mobile-first, no external assets; `docs/deploy.md` gets the DNS records to point `biblioviva.org` at GitHub Pages. The full site is step 9.7.
  - Acceptance: the workflow runs on push to `main` and the page validates (HTML, no external requests); manual: the owner enables Pages on the repository and adds the DNS records.
  - Depends on: —

- [x] **1.14 Language packs from the configuration folder** (Q81 resolved)
  - Tasks: `#lib/i18n/packs.ts`: discover `CONFIG_DIR/i18n/<code>/` at startup and on config reload; validate each pack with Valibot against the English dictionaries (`pack.json` `{ name, nativeName, appVersion }`, the same namespace files as `src/lib/i18n/en/`, identical key sets, identical `{{placeholders}}` per key, strings only); an invalid pack is skipped with one `[i18n]` warning per problem (file, key) and the code is not offered; a valid pack is merged over English key by key (missing keys logged once, English shown) and served as the single-locale server instance of §3.16; `ensureConfigDirDefaults` copies the shipped `it` (and `en`, as the reference) into `CONFIG_DIR/i18n/` on first run without overwriting user files; the built-in `en`/`it` remain in the bundle and the language list of the wizard and of Administration → Aspetto e lingua = built-in + valid packs (English first); `bun run i18n:check <folder>` validates a pack offline with the same code; `docs/admin-guide.*.md` chapter "Aggiungere una lingua" (copy the folder, translate, check, restart or reload); the `<html lang>` and date/number formatting follow the pack code (BCP 47 subset).
  - Acceptance: unit tests for validation (missing file, missing key, extra key, placeholder mismatch, non-string value, bad `pack.json`) and for the merge/fallback; a fixture pack `de` under a temp CONFIG_DIR appears in the wizard and in Administration and renders the login page in German (e2e on its own server, like the language switch test); an invalid pack produces the warning and is absent from the lists; the built-in parity test still fails the build on a missing Italian key.
  - Depends on: 1.11, 2.4a

- [x] **1.15 UI factoring (repeated Tailwind class sets → Svelte components) and explicit return types** (owner request)
  - Rule (owner): even though Tailwind's authors recommend repeating utility classes on every element, repetition goes against factoring. A control whose set of **at least 3** Tailwind classes is repeated **2 or more times** across the app must become a Svelte component in `#lib/ui/`; when the repeated set has only **2** classes the threshold is **4** occurrences (owner decision). Structural repetitions count as well (label + `label-text` + input, icon + label inside a button), since they are the real controls. Measured at the time with a script over `src/**/*.svelte` (1 284 static `class` attributes, 407 distinct sets): 61 sets meet the 3-classes rule and 15 sets the 2-classes rule; the biggest structural ones are the form field (81 occurrences), the icon + label button (46), the hint line `text-sm opacity-70` (39), `<select class="select">` (33), the page `<main>` wrapper (21), icon-only buttons (16), alert paragraphs (10).
  - Tasks: `scripts/ui-audit.ts` (`bun run ui:audit`) that prints the repeated sets with counts and fails above the thresholds (added to `bun run ci`); new components in `#lib/ui/` — expected: `Button` (variants filled/tonal/outlined/error, sizes, optional icon, `href` renders an `<a>`), `IconButton`, `Field` (label + control slot + hint + error, wrapping `input`/`select`/`textarea`), `Select`, `Hint`, `Alert` (error/warning/info paragraph), `Page` (the `<main>` wrapper with its width), `Card`/`Section`, `Badge`, `FilterSelect` (the `select w-auto` of the toolbars), `Toolbar` rows (`flex flex-wrap gap-2`), `DataGrid` footer already exists; every replaced occurrence goes through the component, `/dev/ui` shows each one, no visual change (Playwright screenshots of the main pages before and after compared by eye, e2e unchanged).
  - TypeScript: every declared function, method and exported arrow states its return type, `: void` included — ESLint `@typescript-eslint/explicit-function-return-type` with `allowExpressions: true`, `allowTypedFunctionExpressions: true`, `allowHigherOrderFunctions: true` (inline callbacks passed as arguments stay untyped: their type comes from the parameter) plus `@typescript-eslint/explicit-module-boundary-types`; measured impact: 246 signatures to annotate with these options (395 with every arrow included, 11 at module boundaries alone). `.svelte` scripts follow the same rule.
  - Acceptance: `bun run ui:audit` reports no set above the thresholds; `bun run lint` green with the two rules; `bun run ci` green; the component list documented in `docs/design-system.md`.
  - Depends on: 1.14

### Phase 2 — Patrons, photos and cards

- [x] **2.1 Patron CRUD and list**
  - Tasks: `patrons.remote.ts` (queries: `searchPatrons`, `getPatron`; forms: `createPatron`, `updatePatron`; commands: none in this step; the block/unblock commands were removed with Q79); `services/patrons.ts` (validation rules: students need class+section, teachers must not have them; `search_name` maintenance); pages `/patrons` (grid with filters type/class/section/status, quick search by surname prefix, accent-insensitive), `/patrons/new`, `/patrons/[id]` (photo, data, active loans with due dates, history tab, cards tab, notes, block button with reason), `/patrons/[id]/edit`.
  - Acceptance: unit tests for validation and search normalisation ("D'Angelo", "Müller"); e2e create/edit; list of 1 000 patrons renders < 300 ms server time.
  - Depends on: 1.6, 1.7

- [x] **2.2 Card numbers and barcode rendering**
  - Tasks: `#lib/server/barcodes/{luhn.ts,sequence.ts,render.ts}`: `nextCardNumber()` (9-digit counter + Luhn = 10 digits), `isValidCardNumber()` (new format) and `isLegacyCardNumber()`, `recognise(code)` for the table in §3.7, `renderBarcodeSvg(text, { symbology: 'code128' | 'code39', … })` with `@bwip-js/generic` (Code 128 for everything new, Code 39 kept only for reprints of old labels if ever needed); card number assigned on patron creation (or on demand for imported patrons); "Riassegna tessera" (new number, old one retired and never reused) with audit; `/media/barcode/[value].svg` route (auth) for previews.
  - Acceptance: Luhn tests (known vectors), uniqueness under concurrent creation, SVG renders and scans with a phone (manual check recorded in STATUS.md).
  - Depends on: 2.1

- [x] **2.3 Patron photos**
  - Tasks: `PhotoCapture.svelte` built on `CameraCapture`: portrait guide overlay (3:4), capture, crop (drag/zoom), client resize to 480×640 WebP; file upload alternative (`<input type=file accept=image/* capture=user>`); `patrons.remote.ts` `uploadPhoto` (`form` with `v.file()`), `deletePhoto` (`command`); `services/media.ts`: validate MIME/size, re-encode via `Bun.Image` (main + thumbnail), atomic write, path stored on patron; `/media/patrons/[id]/[size]/+server.ts` with auth + caching; placeholder avatar when missing.
  - Acceptance: e2e uploads a fixture JPEG (with EXIF) → stored WebP has no EXIF and expected dimensions; unauthenticated request to `/media/patrons/…` → 401; oversize upload → readable error.
  - Depends on: 2.2

- [x] **2.3a Visual refresh after the owner's first review**
  - Tasks (owner review): six colour sets generated from palettes (`#lib/shared/theme-palette.ts` → `src/lib/themes/<name>.css`, `bun run themes:generate`): a theme changes **colours only** — spacing, radius and typography live once in `src/lib/theme.css`; status colours identical in every set; every filled tone and every tonal badge pass WCAG AA in every set (test); warmer Flowbite/daisyUI-like styling on top of Skeleton (soft white cards with border and shadow on a tinted page, rounded corners, coloured icon tiles, bold buttons); form controls with one height, custom chevron and aligned text in selects, clearly lighter placeholders; sidebar with the BiblioViva logo mark and navigation icons at double size (40 px in 48 px tiles), bottom bar icons larger; logo on the login page and top-left of every page; favicon and touch icon from the logo; "Cruscotto" replaced by "Dashboard" in Italian.
  - Acceptance: contrast test green for the six sets; e2e and axe green on both viewports; screenshots reviewed by the owner.
  - Depends on: 0.9, 1.11

- [x] **2.3b Appearance page in administration (theme choice after setup)**
  - Tasks (owner request): `/admin/appearance` (permission `admin`): the six colour sets as swatches (shared `ThemeSwatches.svelte`, also used by the wizard) with live preview on the page, "Salva" → remote `command` `setTheme` that writes `ui.theme` into `CONFIG_DIR/config.json` atomically (`services/config-edit.ts`: read → change → temp file + rename, the same helper Phase 11 will build on), reloads the configuration and audits `config.theme`; the wizard remains the first place, the admin page the second one, so the theme is no longer a first-run-only choice. Shell polish from the same review: the logo in the sidebar is a plain link home without hover styling; the account menu sits at the far right of the top bar.
  - Acceptance: e2e: an admin picks another set, the page and the next full load carry the new `data-theme`, `config.json` contains it and the audit log records the change; a non-admin gets 403.
  - Depends on: 1.11, 2.3a

- [x] **2.4 Census page (mobile-first photo enrolment)**
  - Tasks: `/census`: step 1 pick class/section (or "docenti"), step 2 list of patrons ordered "senza foto" first with thumbnails, tap → camera full-screen → capture → confirm → saved → auto-advance to the next patron without photo; "Nuovo utente" quick-add (name, class/section) + photo in the same flow; progress counter; works one-handed on a phone; keeps camera stream open between patrons to save time.
  - Acceptance: e2e (with Playwright fake camera `--use-fake-device-for-media-stream`) enrols 3 patrons in sequence; page usable at the 412 × 915 mobile viewport.
  - Depends on: 2.3

- [x] **2.4a Configuration split into files and folders (Q78)**
  - Tasks: `#lib/server/config/load.ts` learns the layout of §3.6: after `config.json` + `calendar.*.json`, deep-merge every `CONFIG_DIR/<section>.json` whose stem is a known top-level section (fragment wins; unknown stems are reported as warnings), append `labels/stocks/*.json` to `labels.stocks` (stem = default `name`, same-named entry replaced), keep template folders out of the JSON (discovered by 2.5 / 3.7); every `ConfigIssue` carries the **file** it originates from and `config:check` prints it; the shipped defaults move to the same layout (`config/config.example.json` shrinks to the core, `config/classification.json`, `config/labels/stocks/{pair-70x48,half-70x24,standard-63x34}.json`; `ensureConfigDirDefaults` copies `classification.json`, `labels/stocks/` and the template folders when missing); the wizard keeps writing only `config.json`; `docs/config-reference.md` documents the folder and the merge rules; `bun run config:check` gains `--explain <path.to.key>` printing which file defines a key. Phase 11 (11.1, 11.2) writes each section back to the file it was read from.
  - Acceptance: unit tests: a section in a fragment overrides `config.json`, a stock file is appended and replaces a same-named one, an unknown fragment stem warns, a broken fragment is reported with its file name; the merged result of the shipped `config/` folder is identical to Appendix A; e2e: the wizard on a fresh `CONFIG_DIR` produces a valid folder (`config:check` OK) with the default fragments in place.
  - Depends on: 1.1, 1.11

- [x] **2.5 Card template engine (folded front/back units)**
  - Tasks: `services/cards.ts`: template discovery (built-in `cards/templates/<name>/` + `CONFIG_DIR/cards/templates/<name>/`, `template.json` validated with Valibot), field context (allowlist §3.12), Mustache rendering of `front.html` and `back.html`, `style.css` scoping, `{{#asset}}…{{/asset}}` lambda inlining files from `assets/` as data URLs, photo and barcode inlined; unit geometry (two CR80 faces side by side, `bleedMm`), sheet layout from `cards.sheet` (rows 4 or 5, margins, gap, fold and cut marks) with `@page` CSS; template selection by `patronTypes` with `cards.defaultTemplate` / `cards.templateByPatronType`; print routes `(print)/print/cards?ids=…|list=<id>|class=&section=|missingCard=1` and `(print)/print/cards/[id]`; built-in template `default` for every patron type, replicating the current cards (§3.12, Appendix C, `docs/reference/cards/README.md`): logo, library name, photo, first name over surname, group line (`Sezione B` / `Docente`), barcode (Code 128) and number on the front; full-bleed illustration and no text on the back; cut lines in red; a copy of it is the starting point for any school-specific template; "Stampa tessere" buttons on the patron page and on the patron list selection; `docs/templates-authoring.md`.
  - Acceptance: rendering tests (every allowed field; XSS escaping of a name containing `<script>`; missing-photo placeholder; asset inlining; unknown field reported); geometry test that generated CSS uses 85.6 mm × 53.98 mm faces and `rows × 53.98 + gaps + margins ≤ 297 mm`; Playwright visual snapshots of front, back and full sheet for the built-in template, reviewed against the layout description in `docs/reference/cards/README.md`; manual print-to-PDF check: printed unit measures 171.2 × 54 mm with the fold line at 85.6 mm (recorded in STATUS.md).
  - Depends on: 2.3

- [x] **2.5b Card template preview and management page**
  - Tasks: `/admin/cards/templates` (permission `patrons` for card templates, `catalog` for label templates): template list with validation status; live front/back preview at real size with zoom 100 % / 200 %; patron picker (sample patron or real one via quick search); whole-sheet preview; "Stampa pagina di prova" (test sheet with marks and a 10 cm ruler); "Ricarica template"; sandboxed `<iframe srcdoc>` rendering; inline error reporting for broken templates; the same page lists label templates (with stock selector and calibration page) and slip templates.
  - Acceptance: e2e: open the preview of `default`, switch patron and zoom, open the test page; a deliberately broken user template shows its error while the built-in ones still render.
  - Depends on: 2.5

- [x] **2.6 Student and teacher import (CSV from the school register)**
  - Tasks: `/patrons/import` wizard: upload CSV (UTF-8 / Windows-1252 detection, `;` or `,` delimiter auto-detect via papaparse) → column mapping UI; the **reference format is the four columns `nome;cognome;classe;sezione`**, and a second accepted format has the external id as first column, `matricola;nome;cognome;classe;sezione` (Q31, Q76). The wizard **detects the format** from the header row when there is one, else from the column count (4 vs 5) and the shape of the first column (numeric or alphanumeric code without spaces vs a name); when the detection is not certain it asks the operator to pick the format before validation. Optional extra columns `tipo`, `tessera`, `email` are recognised when present (`tessera` carries the existing card numbers during the migration from Koha); mappings saved per source → validation preview grid (row status: new / update / unchanged / error with reason; pipeline of §3.22: zero errors before the button is enabled) → mode: **"Aggiungi e aggiorna"** (default; rows matched on `card_number` when present, else on `external_id` when the file has the `matricola` column, else on `last_name + first_name` with class and section as tie-breakers; homonyms that cannot be resolved are shown for a manual choice in the preview; duplicate policy skip / update / create) or **"Sincronizza studenti"** (the file is the complete current student list: new students created, existing ones updated with their new class and section, students absent from the file listed as a question of the pipeline and, when the operator holds `anonymize` and confirms, **removed = anonymized immediately** (2.9); without that permission they are only listed; teachers are never touched by this mode) → commit in one transaction → summary with counts, `import_batch` row (the uploaded file is kept under `DATA_DIR/imports/<batch-id>/`), and shortcuts "Stampa tessere dei nuovi" and "Censimento foto"; card numbers assigned automatically to new patrons; downloadable CSV template (`nome;cognome;classe;sezione`) and sample files in `docs/import/`; `docs/import/koha-borrowers.sql` extracts the current patrons from the Koha database into that CSV plus `tessera` (`borrowers.cardnumber`) and `tipo`, so existing cards stay valid after the migration; documented in `docs/admin-guide.it.md`. The columns, the templates and the Koha queries follow 9.19 (Q115): English column names only, a template generated with the chosen columns, students and teachers as two imports (`/admin/imports/students`, `/admin/imports/teachers`, `koha-students.sql`, `koha-teachers.sql`).
  - Acceptance: tests with fixtures (four-column and five-column files, with and without header, format detection and the explicit choice when ambiguous, accents, empty lines, wrong class value, homonyms in two classes, sync mode with two students missing from the file); 1 000-row import < 3 s; sync never removes teachers; the removal question is not offered to an operator without `anonymize`; re-importing the same file is idempotent (every row `unchanged`).
  - Depends on: 2.2

- [x] **2.7 Patron history and notes**
  - Tasks: history tab (all loans, renewals, returns) with export CSV; circulation note editing; "Rimuovi studente/docente" manual action = immediate anonymization (2.9, permission `anonymize`) after a confirmation that shows what will be erased.
  - Acceptance: e2e: notes saved and shown at the desk, history exported, patron removed and gone from the search. (The manual block/unblock originally in this step was removed by the owner's decision Q79.)
  - Depends on: 2.1

- [x] **2.8 Print lists (generic engine + patron lists)**
  - Tasks: `services/print-lists.ts` (create, rename, delete lists; add, remove, reorder entries; quick-filter adders; `markPrinted(list)`), `print-lists.remote.ts`; `PrintBasket.svelte` in the app bar (counts per kind, link to the current lists); "Aggiungi alla lista" on patron rows, detail page and grid selection ("Aggiungi selezionati"); quick filters for patron lists: class/section, patron type, without printed card, without photo, import batch, created after a date; **scan mode** on the list page (`BarcodeInput`: each scanned card number adds the patron; duplicates ignored with a visible notice, no sound); list page `/print-lists/[id]`: grid with remove, drag reorder, clear, rename, duplicate, "Stampa tessere" (opens `(print)/print/cards?list=<id>`), "Segna come stampate" (sets `card_printed_at`), optional "svuota dopo la stampa"; lists index `/print-lists` with kind filter and last printed date; item lists reuse the same engine in 3.8.
  - Acceptance: unit tests for entry uniqueness, ordering, quick filters and `markPrinted`; e2e: build a list from a class plus two scanned cards, remove one, print cards from the list, mark as printed, the list shows the printed date and the patrons carry `card_printed_at`.
  - Depends on: 2.5, 1.6

- [x] **2.9 Anonymization service (immediate, on removal)**
  - Tasks: `services/anonymize.ts` (`anonymizePatron(db, id, actor)` in a transaction, permission `anonymize`): `first_name='Studente'` (or `'Docente'`), `last_name='Rimosso #<id>'`, `search_name` rebuilt from those, `email`, `notes`, `circulation_note`, `external_id`, `card_number` → NULL (the number is retired: the sequence never reuses it), photo file deleted, `status='anonymized'`, `anonymized_at=now`; **everything that serves statistics stays** (Q33, Q71): class, section, patron type, loan rows and their snapshots. Callers: "Rimuovi studente/docente" on the patron page (2.7), the multi-selection of the patron grid, the student synchronisation (2.6) and, later, the class upgrade (7.1); every caller shows a confirmation listing what will be erased and refuses patrons with open loans (must be returned or marked lost first). No timer, no `left` state, no scheduled job. Audit without PII.
  - Acceptance: tests: names gone, kept fields unchanged, stats reports identical before/after for the class, refusal with open loans, idempotent on an already anonymized patron; e2e: remove a student from the patron page and verify the search no longer finds the name.
  - Depends on: 2.3, 1.7

### Phase 3 — Cataloging

- [x] **3.1 Biblio and item CRUD**
  - Tasks: `catalog.remote.ts` + `services/catalog.ts`; pages `/catalog` (grid: title, author, year, ISBN, copies available/total; filters; search box → FTS in 5.1), `/catalog/[id]` (biblio detail, cover, items table with barcode/status/current borrower and, when `classPerItem` is on, the copy's class, item actions), `/catalog/[id]/edit`, item forms (add copies N at once, edit, change status with reason, withdraw); item-type select from config; author and publisher required with the quick picks of `catalog.specialAuthors` / `unknownPublisher` / `unknownPlace`; `ClassificationPicker.svelte` (kind toggle Narrativa/Saggistica; genre tiles with images plus the associated class when `fictionByClass` is on; two-level non-fiction tiles with images and breadcrumb) used in every biblio form; validation (ISBN normalised and unique, year plausible, classification consistent with `kind`: fiction needs a genre, non-fiction a class code, associated class only when the flag is on).
  - Acceptance: unit tests for validation including the classification rules and the flag on/off; e2e create a fiction and a non-fiction biblio manually + 2 items each; deleting a biblio with items is refused.
  - Depends on: 1.6, 1.7

- [x] **3.2 ISBN utilities**
  - Tasks: `#lib/shared/isbn.ts`: `normalizeIsbn` (strip hyphens/spaces, ISBN-10 → 13, validate check digits, reject EAN add-ons), `isIsbnBarcode(ean13)` (978/979 prefix).
  - Acceptance: table-driven tests with valid/invalid ISBN-10/13, "X" check digit, 979 prefix.
  - Depends on: —

- [x] **3.3 Camera barcode scanner module**
  - Tasks: `#lib/scanner/index.ts` lazy-loading `barcode-detector/ponyfill` (`new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'code_128', 'code_39'] })` (Code 39 for the legacy cards and labels, §3.7)), `ScannerOverlay.svelte` (video preview, scan region, detection loop with `requestAnimationFrame`, debounce identical results 1.5 s, visual flash + vibration on success, and the beep of 9.40 (Q137), torch toggle, close button); used by `BarcodeInput` "camera" mode and by cataloging/circulation pages; unit test for the result-normalisation (formats → §3.7 kinds).
  - Acceptance: e2e with the fake camera (fixture video with an EAN-13, a Code 128 and a Code 39) on both Playwright projects; one manual check with a real ISBN, a printed Code 128 card and an old Code 39 label in Chromium with a webcam (recorded in STATUS.md); WASM chunk not loaded until "Scansiona" is tapped (verify in network tab / build manifest).
  - Depends on: 1.6, 3.2

- [x] **3.4 Z39.50 client (yaz-client driver) and UNIMARC mapping**
  - Tasks: `#lib/server/z3950/{driver.ts,query.ts,targets.ts}`: build the command file (Appendix D) in a temp dir (`DATA_DIR/tmp`), `Bun.spawn(['yaz-client', '-f', cmd, '-m', out], { stdin: 'ignore', stdout: 'pipe', stderr: 'pipe', timeout: z3950.timeoutMs, killSignal: 'SIGKILL' })`, parse `Number of hits` from stdout, read `out.mrc`, clean temp files, map errors; queue with concurrency 2; `#lib/server/marc/{iso2709.ts,unimarc-map.ts}` using `marcjs` to split records and map fields (Appendix D) into `BiblioDraft`; handle both 210 and 214 publication fields, multiple 010, 700 (fallback 701/710) name assembly (`$a, $b`), 215 physical description string, 676$a numeric Dewey, special author values; `bun run z3950:test <isbn>` dev script.
  - Acceptance: unit tests on fixture `.mrc` files captured once from SBN (`tests/fixtures/marc/*.mrc`, at least: novel with ISBN-13, multi-volume, record without 700, record with 214); integration test (skipped unless `Z3950_LIVE=1`) fetching ISBN `9788804668237` from SBN and asserting title contains "1984"; driver kills the process on timeout (test with a fake slow script).
  - Depends on: 1.1

- [x] **3.5 Metadata providers (parallel) and cache**
  - Tasks: `#lib/server/metadata/{index.ts,sbn.ts,openlibrary.ts,googlebooks.ts,sbn-json.ts}` with a common `lookupByIsbn(isbn)` / `search({ title, author })` returning `BiblioDraft[]` + `source`; enablement and display order from `metadata.providers`; **owner decision: the enabled providers are queried in parallel (`Promise.allSettled`), never as a fallback chain, and every candidate is returned with its `source` so the operator picks one in the fast-add flow (3.6) — a lookup usually yields several records even from one provider**; `metadata_cache` with TTL (one entry per provider and query); Open Library requests send `User-Agent: BiblioViva/<version> (<library.contactEmail>)`; sbn-json disabled by default (Q26).
  - Acceptance: unit tests with mocked `fetch`/driver; cache hit avoids the provider call; a failing provider does not hide the others' results (its error is reported next to them); candidates keep the providers' display order and are de-duplicated only when identical.
  - Depends on: 3.4

- [x] **3.6 "Nuovo libro" fast-add flow**
  - Tasks: `/cataloging/new`: (1) ISBN or EAN input (`BarcodeInput` with camera; an EAN-13 that is not an ISBN, e.g. a DVD, goes to `biblio.ean` and skips the SBN lookup) or "senza codice" → title/author search; material choice (book by default; DVD selects item type `dvd`; other types from `library.itemTypes`, Q58 resolved); (2) local duplicate check → if the ISBN exists, show the biblio and offer "Aggiungi copia" (creates items only); (3) metadata lookup with progress and candidate list (title, author, publisher, year, source) → pick one or "Inserisci a mano"; (4) prefilled biblio form (editable, shows source) with the classification step: kind, then genre (and associated class when the flag is on) or non-fiction class, pre-selected from `classification.deweyMap` when the record carries a Dewey number; items block (number of copies, item type, per-copy class when `classPerItem` is on, call number suggested from `classification.callNumber`, acquisition date default today) → save → confirmation with barcodes and "Stampa etichette" / "Aggiungi un altro" buttons; keyboard flow: scan → Enter → Enter. `sequence` per year for barcodes.
  - Acceptance: e2e with mocked provider: scan → save → 2 items with barcodes `YYYY-0001C` and `YYYY-0002C` where `C` is the Luhn digit; duplicate path; manual path.
  - Depends on: 3.1, 3.3, 3.5

- [x] **3.7 Cover capture with perspective correction**
  - Tasks: `#lib/vision/{loader.ts,dewarp.ts}`: load the vendored `src/lib/vision/vendor/opencv.js` on demand (cache with `Cache-Control: public, max-age=31536000, immutable`; show a progress indicator on first load), detect the cover's quadrilateral (edge and table-model passes → findContours → approxPolyDP, candidates scored by the colour step across their sides, sides snapped onto it), draw the detected corners over the photo, let the user drag the 4 corners, `warpPerspective` to a rectangle with the cover aspect ratio, crop, resize to 600 px wide, WebP; `CoverCapture.svelte` (camera or file); a determinate progress indicator (bytes loaded) and an explanatory message while OpenCV downloads the first time, then cached; no manual-only fallback (Q6 resolved); upload via `uploadCover` form; server re-encode + thumbnail; the "Scarica copertina" button is step 3.7b (Q27 resolved).
  - Acceptance: fixture photo of a book at an angle → output is rectangular with readable title (manual check + automated corner-detection unit test on the fixture, expecting 4 points within tolerance); OpenCV not loaded on other pages.
  - Depends on: 3.1

- [x] **3.7b Cover download from online providers**
  - Tasks: `#lib/server/covers/{index.ts,googlebooks.ts,amazon.ts,openlibrary.ts}` (§3.9): each provider `(isbn13) → Promise<Uint8Array | null>` with a 6 s timeout and an identifying `User-Agent`; ISBN-10 conversion for Amazon; placeholder detection (1 × 1 GIF, images narrower than `covers.minWidth`); resize with `Bun.Image` to `covers.width`, store like a photographed cover, set `biblio.cover_source`; `fetchCover` command behind `catalog`; "Scarica copertina" button on the biblio page and in the fast-add confirmation, with the provider name in the result toast; `covers.autoFetch` hook after a successful metadata lookup; results cached in `metadata_cache` (negative results for 7 days); `METADATA_PROVIDER=mock` serves fixture images in tests.
  - Acceptance: unit tests per provider with recorded responses (found, missing, placeholder, timeout, HTML error page); chain order and silent fallback; e2e: fast-add without photo → "Scarica copertina" → cover shown from the mock provider; no outbound call when `covers.providers` is empty.
  - Depends on: 3.5

- [x] **3.8 Book labels: pairs (spine band + barcode label), single labels, adhesive stock**
  - Tasks: `services/labels.ts` reusing the template engine of 2.5 (folder templates, Mustache, `{{#asset}}`, data-URL inlining) with **stock-driven geometry**: `labels.stocks[]` from config (label mm, columns, rows, margins, gaps, radius, paper) → per-stock CSS grid with `@page`, **units** of one or more stacked cells (`unit.cells`, `unit.stack`), **start position** in units to skip used labels, outlines only on the calibration page; built-in templates **`pair-default`** (the default kind: spine band on top, barcode label below, one 70 × 96 mm unit per book on the `a4-70x48` stock, replicating `docs/reference/labels/koha-etichette.html` field by field — top: barcode text, short title, 20 mm pictogram, call number head and rest or non-fiction label in capitals; bottom: call number, italic title, 50 × 15 mm barcode, barcode text), `barcode-default` (barcode label alone) and `spine-default` (spine band alone, plus the compact colour-band variant for small stickers); `call.head`/`call.rest` from the copy's stored segnatura and its shelf part (Q143); barcode rendering per template options (`barcode.symbology` `code39` | `code128`, `widthMm`, `heightMm`, `text: false`); print routes `(print)/print/labels/{pair|barcode|spine}` with `?ids=…|list=<id>|pending=1|from=&to=&stock=&start=`; **item print lists** on the engine of 2.8: "Aggiungi alla lista" on catalog rows, item rows and biblio pages (all copies at once), grid selection, quick filters (pending labels per kind, acquisition date range, genre or non-fiction class, import batch), scan mode with item barcodes (walking along the shelf); "Segna come stampate" sets `barcode_label_printed_at` / `spine_label_printed_at` (both for pairs); calibration page per stock with a 10 cm ruler, label and unit outlines; `bun run classification:import-images <dir>` copies the library's existing pictograms named by code (`B.gif`, `500.gif`, `MMM.gif`, …) into `CONFIG_DIR/classification/images/`, converting GIF to PNG with `Bun.Image` (verified: `new Bun.Image(bytes).png().bytes()`), and reports codes without an image; entry points: after fast-add (3.6), catalog selection (3.10), item page (reprint), dashboard tile; label templates listed in the preview page (2.5b) with a stock selector; `docs/templates-authoring.md` section on label stocks and units (how to measure a sheet: margins, gaps; how to use the calibration page).
  - Acceptance: geometry tests for the three stocks (position of cell *n* and of unit *n*, start offset in units, no overflow beyond the page, values in mm, rows not a multiple of `unit.cells` rejected); rendering tests (fields, escaping, pictogram inlined and inherited from the parent node, `call.head`/`call.rest` for `B 4 DEL` and `590 ROS`, non-fiction label in capitals, associated class hidden when the flag is off, title truncated to 30 characters, Code 128 (and Code 39 for the legacy option) SVGs decoded by `barcode-detector` in a unit test); Playwright visual snapshots of the three templates on their default stock, and the pair sheet reviewed side by side with `docs/reference/labels/koha-etichette.png` (same structure and proportions; pixel identity is not required); manual print on the real 70 × 48 mm sheet: barcodes scan with the library's scanner, pictogram centred on the spine, positions match the stock (recorded in STATUS.md).
  - Depends on: 3.1, 2.5, 2.8

- [x] **3.8b Toasts at the bottom on desktop, at the top on phones, and more visible** (owner request)
  - Context: step 3.3 moved the toaster from `bottom-end` to `top-end` (reason given then: the bottom holds the phone navigation bar and the sticky action bars of long forms). The owner's decision: **bottom on desktop, top on phones** (where the bottom is taken by the navigation bar); and the current toasts are too discreet.
  - Tasks: placement by viewport — `bottom-end` from the `md` breakpoint, `top-center` below it (Skeleton's toaster takes one placement, so either two toaster instances chosen by the layout's viewport, or one `Toast.Group` positioned with responsive CSS); toasts **more evident**: coloured by type (success green, warning amber, error red, info primary) with the status icon of §3.18 and a thicker left accent, larger title, the description in full contrast, longer duration (6 s, errors stay until closed), a subtle entrance motion (disabled under `prefers-reduced-motion`); `/dev/ui` shows the four types; the e2e helpers keep working (`role="status"` texts).
  - Acceptance: a screenshot review at 412 px and 1280 px (toasts never cover the bottom navigation or a sticky save bar); axe clean; every existing e2e test green.
  - Depends on: 1.5

- [x] **3.9 Catalog import (CSV) and migration from Koha**
  - Tasks: `/catalog/import` wizard like 2.6: CSV mapping (isbn, issn, ean, title, subtitle, responsibility, author, publisher, place, year, physical_description, dewey, kind, genre_code, class_code, reading_class, subjects, notes, barcode, call_number, item_type, enumeration, status, not_for_loan, acquisition_date, item_notes); one row per **item** (biblio fields repeated, grouped by ISBN or by an explicit `biblio_key` column when the ISBN is missing); duplicate policy by ISBN (merge items into the existing biblio); the validate → confirm → commit pipeline of §3.22 (zero errors before "Importa"; the per-copy class question of §3.17 asked during validation; missing author/publisher filled with the special values only when the operator ticks "usa i valori speciali" in the preview); `import_batch` summary with the original file kept under `DATA_DIR/imports/<batch-id>/`. **Migration from Koha (Q31):** Koha has no built-in export in this shape (its export tools produce MARC records or need a CSV profile), so the repo ships `docs/import/koha-biblio-items.sql` (joins `biblio`, `biblioitems`, `items`; maps `items.barcode`, `items.itemcallnumber`, `items.ccode` → classification (a letter is a fiction genre, a number or `MMM` a non-fiction class, see `docs/reference/classification/koha-ccode.csv`), `itype` → item type, the reading class from `items.location` (the framework labels it *Classe/Saggistica*, authorised values `1`…`5` and `S`), `biblioitems.isbn`, `publishercode`, `place`, `publicationyear`, `pages`/`illus`/`size` → `physical_description`, `dateaccessioned`, `enumchron`, `itemnotes`, and `biblio.title`/`author`/`notes`) [VERIFY column names against the school's Koha version — the school runs **two different Koha versions**: the queries are written for the current Koha schema and, **when the migration is actually carried out, ask the owner which version is the right one** and adapt them before running (owner)], `docs/import/koha-borrowers.sql` (2.6) and `docs/import/koha-issues.sql` (open loans: card number, barcode, issue date, due date) with a matching **open-loans import** (`/circulation/import-loans`, admin only, used once) so nothing is lost at the switch (no local cover images to migrate: the school's Koha has none, according to the owner; covers come from the online providers of 3.7b). The queries are written for the Koha version in use at the school and **the admin guide warns that column names may differ between Koha versions**: check them against the actual database before running the export (Q31: to be finalised at export time). Order of the migration and the checks to run afterwards (counts, sample scans) are in `docs/admin-guide.it.md`. Sample CSV files in `docs/import/`. UNIMARC / MARCXML file import is Phase 10.10. The columns follow 9.19 (Q115): English names only (`classification` instead of `kind`, `genre_code`, `class_code`), a template generated with the chosen columns, the classification optional (9.21), the open loans without dates allowed; the import lives at `/admin/imports/catalog`, the open loans at `/admin/imports/loans`.
  - Acceptance: fixtures: CSV 1 000 rows < 5 s; a Koha-shaped CSV with legacy barcodes (plain counters and `YYYY-NNNN`) and Koha call numbers (`B 4 DEL`, `590 ROS`) imports with the classification codes recognised; open-loans import creates loans with the original dates and due dates; a file with one invalid row cannot be imported (the button stays disabled and the row is explained); a Koha file with copies of one title in different classes triggers the class-per-copy question and, after "yes", imports with `item.reading_class` set and the config flag on.
  - Depends on: 3.4, 3.1

- [x] **3.9b Patron photos from Koha** (Q80 resolved)
  - When the photos are actually exported: ask the owner which of the school's two Koha versions applies (owner).
  - Tasks: `docs/import/koha-patron-images.sql` + the shell one-liner that writes `patronimage.imagefile` to `<cardnumber>.jpg` files (documented in the Koha migration chapter of `docs/admin-guide.it.md`, with the English mirror); `bun run patrons:import-photos <folder>` CLI and an "Importa foto da cartella" action in the admin area (a folder under `DATA_DIR/imports/photos/` or a ZIP upload): each file is matched to a patron by card number (file name without extension, legacy and new numbers alike), decoded and re-encoded through `savePatronPhoto` (WebP within 480 × 640, EXIF dropped; `Bun.Image` has no crop, so a photo of another shape is kept whole and the card and pages crop it centred with `object-fit: cover`), skipped when the patron already has a photo unless "sostituisci" is ticked; summary with imported / replaced / unmatched / unreadable files, and the unmatched list downloadable as CSV; audit rows without names.
  - Acceptance: fixture folder with three JPEGs (one matching a new card number, one a legacy number, one unknown) and a non-image → two imported, one unmatched, one unreadable, no partial state; the CLI and the admin action share one service; documented steps tested by hand on the school's Koha export (recorded in STATUS.md).
  - Depends on: 2.3, 2.6

- [x] ~~**3.9c Census: photos from a scanned sheet of ID cards**~~ — superseded by Phase 13: a scanned page of ID photos is one of the pictures the photo census reads (Q104).

- [x] **3.10 Batch item operations on a selection of the catalogue** (owner request)
  - Context: lists of copies (print lists of kind `items`, 3.8) are already built by scanning barcodes, quick filters and the catalogue selection, and used to print labels. The owner wants the same lists to drive **bulk changes**, typically withdrawing ("dismettere") a batch of books: scan the barcodes into a list, then change the status of every copy in it. The record-level selection of the catalogue grid already adds every copy to a list and prints their labels.
  - Tasks: `services/batch-items.ts`, on the copies of the records selected in the catalogue grid (or given one by one; the lists of Stampe only print, owner): `planBatch` (validate first, §3.22: per copy the current and the new value, and the copies that cannot change with the reason — on loan for withdrawn/lost, already in that state, not found) and `applyBatch` (one transaction, one `item.status` / `item.update` audit row per copy with the reason typed by the operator plus one summary row); operations: **status** (available, damaged, in repair, lost, withdrawn — withdrawal is never applied to a copy on loan, it is listed instead), item type, not-for-loan flag, the copy's class when `classPerItem` is on, acquisition date; for selected records: reclassify (kind, genre, class, associated class) with the call numbers optionally re-suggested. UI: "Modifica le copie dei selezionati" on the catalogue grid's selection → dialog: operation, new value, reason (required for withdrawn and lost), preview with counts ("32 copie diventano ritirate, 2 in prestito restano come sono") and the list of exclusions, confirm. Permission `catalog` (the same as the single status change of 3.1; the confirmation shows the count before anything changes). Docs: operator guide (withdrawing books in bulk: select them in the catalogue, then change the status), admin guide §3.2.
  - Acceptance: unit tests for the plan (every exclusion reason, idempotency, per-copy class only with the flag) and the apply (one transaction, audit rows, reasons stored); e2e on both projects: scan three barcodes into a list, one of them on loan, withdraw the list → two withdrawn with the reason, one listed as on loan and unchanged, audit rows present, the list emptied on request; e2e batch status change from the catalogue selection.
  - Depends on: 3.1, 3.8

- [x] **3.11 Image format and cropping from the configuration** (owner request)
  - Context: patron photos and covers are re-encoded by the server with `Bun.Image`, so far always as WebP (`photos.width/height/quality`, `covers.width/quality`). The owner wants the saved format defined in the configuration — resolution and JPEG quality — for every cover and patron photo, and asked where cropping is needed. Cropping: the browser already crops interactively (camera and file upload inside the 3:4 frame of `PhotoCapture`, perspective-corrected covers of `CoverCapture`); the server receives uncropped images only on the paths without a browser — the patron photos from Koha (3.9b, CLI and ZIP), a file the browser cannot decode (HEIC on some phones, uploaded as it is) and the photos of a scanned ID sheet (Phase 13). There the photo is kept whole (`Bun.Image` has no crop) and only displayed cropped (`object-fit: cover`), so the stored file does not have the configured shape. Covers keep their own proportions by nature and need no crop.
  - Tasks: configuration `photos.format` and `covers.format` (`jpeg` | `webp`, default **`webp`**, owner decision; WebP is about a quarter smaller at the same quality, and JPEG stays available for photos that must leave BiblioViva, e.g. for Koha), with `photos.width`/`height` (exact size, 480 × 640 by default: the photo is always **cropped centred** to that shape when the browser did not crop it), `photos.quality`, `covers.width` (maximum width) plus a new optional `covers.maxHeight`, `covers.quality`; thumbnails follow the same format. A server-side **centre crop without new dependencies**: scale with `Bun.Image` to the smallest size covering the target, encode as uncompressed PNG, decode it with `node:zlib` (filters of the five PNG types, colour types 0/2/4/6 at 8 bits), cut the centre, write a 24-bit BMP and let `Bun.Image` encode the configured format (`#lib/server/images/crop.ts`, unit-tested on odd sizes, greyscale and alpha inputs). File names carry the extension of the format actually written (`…-main-<version>.jpg` or `.webp`), the media routes, the card and preview data URLs and the export archive read the type from the extension, so photos saved before the change keep working; a photo or cover changed later is written in the new format. The browser keeps sending its cropped image (WebP or JPEG, whatever it encodes best); the server always re-encodes. Config reference and admin guide (images: format, size, quality, what the crop does). No bulk re-encoding of the existing files (not needed; a CLI can come later if the owner asks).
  - Acceptance: unit tests: the crop helper (landscape, portrait, square, 1-pixel edge cases, greyscale PNG, RGBA), `encodePhoto` produces exactly `width × height` in the configured format for inputs of any shape, covers respect `width` and `maxHeight` without cropping, JPEG and WebP outputs recognised by `Bun.Image.metadata`, the media routes answer with the right content type for old `.webp` and new `.jpg` files; the Koha photo import stores 480 × 640 JPEGs; e2e photo upload and cover capture still pass.
  - Depends on: 2.3, 3.7, 3.9b

### Phase 4 — Circulation

- [x] **4.1 Calendar service**
  - Tasks: `#lib/shared/calendar-core.ts` (pure: Easter computus, Italian national holidays, `isOpenDay(date, cal)`, `nextOpenDay`, `addOpenDays`, `pushToOpenDay`) + `#lib/server/services/calendar.ts` reading config; `/admin/calendar` read-only view (month grid marking closed days) to verify the configuration.
  - Acceptance: table tests: Easter Monday 2026-04-06, 2027-03-29; weekend push; closed range; hard due date; `datedue` vs `calendar` vs `days` modes.
  - Depends on: 1.1

- [x] **4.2 Circulation rules engine**
  - Tasks: `services/circulation-rules.ts`: `resolveRule(patronType, itemType)` (per-type rule + item-type override), `canCheckout(patron, item, openLoans, now)` → `{ ok } | { ok: false, reason }` with the reason codes of Appendix I: `patron_anonymized`, `item_on_loan_same_patron` / `item_on_loan_other_patron`, `item_not_for_loan`, `item_status_unavailable`, `loan_limit_reached` (the patron type's limit, and an item type's own limit when it sets `maxLoans`), `patron_has_overdues` (blocking only with config `blockIfOverdue`), `canRenew(loan, rule, now)` → reasons `renewal_limit_reached`, `renewal_overdue_blocked` (config), `renewal_hard_due_date`, `renewal_early` (a warning to confirm, 9.68) (the codes of Appendix I); `computeDueDate(from, rule, calendar, hardDueDate)`; overrides allowed for `admin` with a reason (logged as `override` event) **only** for the reasons Appendix I marks as overridable (`item_not_for_loan`, `item_status_unavailable`); never for the loan limit or a copy on loan (there is no patron blocking, Q79).
  - Acceptance: exhaustive unit tests for each reason and override.
  - Depends on: 4.1

- [x] **4.3 Checkout desk**
  - Tasks: `/circulation/checkout` (default landing page for accounts whose only area is circulation, permission `loans`): single `BarcodeInput` autofocused, in two steps (9.13 round 33): the patron — the card scanned, or a part of the name typed in the same field, the list of patrons opening from the third letter (substrings and similar names, as the catalogue; class badge and photo thumbnails, arrow-key selection) —, then the copies by their codes only (no search by title); a patron already at the loan limit never reaches the second step: a dialog in the middle of the page names the books still out, with the link to the check-in, and the open loans can still be renewed; patron panel (photo, name, class, loans count/limit, overdue items in red, circulation note as alert); each item scan → `checkoutItem` command → row appended with title, due date; every anomaly produces one of the guided messages of Appendix I (what happened, why, what to do, with the action as a button: e.g. item scanned before a card → offer to go to check-in; item already on loan to another patron → offer to return it first; patron at the loan limit → hard block naming the book still out, with a link to the check-in page and no shortcut: the return must be registered by scanning that book); no sounds, ever (Q40); optional admin override only where Appendix I allows it; "Annulla ultimo" (undo within the session: returns the item immediately and deletes the loan with audit), "Stampa ricevuta" (slip template), "Fine" resets; auto-reset after `ui.checkoutIdleSeconds`; mobile: camera button for both card and items, big buttons.
  - Acceptance: e2e: scan patron → scan items → due dates computed with the calendar → limit reached with the blocking message (student: on the 2nd item; no way to proceed from the checkout page); anonymized patron; unknown barcode; item on loan to someone else; item scanned before the card; every Appendix I case has a unit test on the service reason code and an e2e assertion on the exact message text; keyboard-only run; no audio element or WebAudio call in the bundle (grep test).
  - Depends on: 4.2, 2.1, 3.1

- [x] **4.4 Check-in desk**
  - Tasks: `/circulation/checkin`: scan item → `checkinItem` command → shows patron, loan dates, overdue days (info only, no fines Q15), status result (`returned`, `was_lost_now_found`, `not_on_loan`) with the guided messages of Appendix I (card scanned here → explain and offer the checkout page; item returned twice → info only; overdue → days late in red; item marked lost → confirm found); "Rinnova invece" button (calls renew); list of the session's returns; item status quick actions (damaged / lost) after return; auto-focus loop for fast processing of piles of books.
  - Acceptance: e2e: return an item, return a non-loaned item (guided message), card scanned on the check-in page (guided message), lost item found, double scan.
  - Depends on: 4.2

- [x] **4.5 Renewals**
  - Tasks: `renewLoan` command (from check-in, from patron page, from the loans list) applying `canRenew` + `computeDueDate` (`renewFrom`), increments `renewals`, `loan_event renew`, admin override; bulk renew all loans of a patron.
  - Acceptance: tests: renewal count limit, renewal from due date vs today, hard due date cap.
  - Depends on: 4.2

- [x] **4.6 Loans lists and overdues**
  - Tasks: `/circulation/loans` (all open loans grid: patron, class, item, due, days overdue; filters class/section/overdue only; "Rinnova" on the selected loans through the `Renewals` helper of 4.5); `/circulation/overdues` grouped by class and section (teachers as their own group) with per-group counts and a "Stampa solleciti" button → `(print)/print/overdues?date=&classes=&pageBreak=0|1&minDays=` rendering the built-in slip `overdue-by-class` (§3.12, Appendix H, `docs/reference/overdues/README.md`): heading `<group> - Solleciti biblioteca del <date>`, table *Nome | Titolo | Giorni ritardo*, one row per overdue loan, groups in class order, optional page break per group; `minDays` (default `circulation.overdueNotice.minDays`, **5**: a loan enters the notices only when it is at least 5 days overdue, because pupils cannot come to the library every day and may be ill or on a trip; `0` means immediately) hides loans overdue for fewer days; `services/overdues.ts` builds the grouped DTO (pure, unit-tested, uses the calendar of §3.8 for the due dates but counts calendar days of delay); per-patron slip `overdue-patron` from the patron page and the check-in screen; the checkout receipt slip `checkout-receipt` behind the desk's "Stampa ricevuta" button (moved here from 4.3, it shares this slip engine); "Segna solleciti stampati" writes a `loan_event` of type `notice_printed` per loan so the loan grid can show the last notice date.
  - Acceptance: unit tests for grouping (class order `1 A` … `5 B`, then `Docente`; two loans of one patron = two rows; `minDays` filter; days computed in `library.timezone`); e2e: seeded overdue loans appear grouped and the print route renders the blocks with the exact heading text and the three columns; Playwright visual snapshot of the printed page compared with the description in `docs/reference/overdues/README.md`; page-break option verified with `@page` CSS in the snapshot.
  - Depends on: 4.3

- [x] **4.7 Item and patron circulation history**
  - Tasks: item detail "Storico prestiti" (who/when, anonymized patrons shown with their anonymized name, e.g. "Studente Rimosso #123"); patron history (2.7) reused; "prestiti di oggi" widget.
  - Acceptance: e2e views.
  - Depends on: 4.3

- [x] **4.8 Lost / damaged / withdrawn workflow**
  - Tasks: mark an on-loan item as lost (closes the loan with `loan_event lost`, item `status=lost`), found on check-in, damaged after return, withdraw (never loanable, hidden from search results); patron page shows lost items (Q42).
  - Acceptance: state-transition tests.
  - Depends on: 4.4

- [x] **4.9 Dashboard**
  - Tasks: `/dashboard`: tiles (open loans, overdue, checkouts today, returns today, patrons without card/photo, items pending barcode or spine labels), quick actions by permission, "libri in scadenza questa settimana"; SSR only, no charts (charts live in reports).
  - Acceptance: renders < 100 ms server time on seed data.
  - Depends on: 4.6

- [x] **4.10 Library logo and branding** (owner request)
  - Tasks: **Amministrazione → Aspetto e lingua** gains "Logo della biblioteca": upload a PNG, JPEG or WebP (no SVG: it can carry scripts), shown with a preview; the server re-encodes it with `Bun.Image` (transparency kept, longest side at most 512 px) into `CONFIG_DIR/branding/logo.png`, so it is part of the configuration (and of the configuration archive of 11.3); "Rimuovi logo" deletes it; audit `config.logo`. The **top-left corner of the app** (sidebar brand on desktop, top bar on phones) shows the library's logo next to the library name, or a neutral library icon while none is uploaded; the logo is served by `/media/branding/logo` (session required like every medium, versioned URL so a new upload shows at once). The **BiblioViva logo and name appear only on the main dashboard**: its page header shows the BiblioViva logo (48 px) in place of the page icon, before "BiblioViva" and the library name, in a top band as high as any other page's (the search and the account stay on the title's row; the dashboard tiles go two per row on phones); the login page keeps the BiblioViva logo (it is outside the app); the About page and the browser tab title keep the application's name.
  - Acceptance: unit tests for the logo encoder (PNG with transparency, JPEG, oversize image scaled, non-image and SVG refused); e2e: upload a logo → it appears top-left on every page on both projects and on the dashboard the BiblioViva logo sits in the header at 48 px, the top band as high as another page's; remove it → the neutral icon comes back; the logo URL needs a session.
  - Depends on: 2.3b, 4.9

### Phase 5 — Search

- [x] **5.1 Catalog search (staff)**
  - Tasks: `searchCatalog` query: FTS5 `MATCH` with prefix (`term*`), diacritics-insensitive, ranked by `bm25`, plus filters (availability, item type, kind, genre, non-fiction class including children, associated class from the record or the copies, year range) and sort; genre and class pictograms shown as badges; ISBN/barcode direct hit (typing a barcode opens the item); results grid with availability badges; search box in the top bar (global) navigating to `/catalog?q=`. Fewer than three results: the closest titles follow, marked "Simile" and counted apart, forgiving typing mistakes in titles, original titles and authors (9.24, ADR-036).
  - Acceptance: 10 000 seeded biblios: query < 50 ms (measured in a test); "calvino cosmicomiche" finds the record; "Città" vs "citta" equivalent.
  - Depends on: 1.2, 3.1

- [x] **5.2 Patron quick search**
  - Tasks: `searchPatrons` prefix search on `search_name` (index) or the card number, optional class filter, returns ≤ 20 rows with thumbnails; used by checkout and census. Fewer than three results: the closest names follow, marked "Simile" (9.24, ADR-036).
  - Acceptance: < 20 ms on 1 000 patrons; "de luca" and "deluca" both match "De Luca".
  - Depends on: 2.1

### Phase 6 — Reports and statistics

- [x] **6.1 Report engine**
  - Tasks: `#lib/server/services/reports.ts`: loader (built-in + `CONFIG_DIR/reports`, override by id, invalid files reported on the admin page but do not crash), Valibot schema (Appendix B), SQL safety checks (§3.11), read-only connection, param coercion by type, row cap, CSV export, `runReport(id, params)`; `reports.remote.ts`.
  - Acceptance: tests: a definition with `DELETE` is rejected at load; a `SELECT` that tries to write via a function fails on the read-only connection; params bound correctly; row cap enforced.
  - Depends on: 1.2

- [x] **6.2 Reports UI**
  - Tasks: `/reports` (list by category with description), `/reports/[id]` (param form generated from the definition: date pickers, class/section selects filled from data, patron type), results grid (SVAR, sortable, CSV/ODS export via 1.10), chart (Chart.js, lazy-loaded, respects `chart` definition), print view, "copia link" with params in the URL.
  - Acceptance: e2e runs 3 reports with params and exports CSV and ODS; chart renders for a bar report.
  - Depends on: 6.1

- [x] **6.3 Built-in report definitions**
  - Tasks: JSON files in `reports/`, each with tests that they run on seed data:
    - Loans: `loans-by-class-section` (period; the pivot of class year × section with the totals, 9.20), `loans-by-month`, `loans-by-school-year` (by stage), `loans-by-item-type`, `overdue-loans` (by class), `average-loan-duration`, `loans-by-weekday`.
    - Books: `top-titles` (period, N), `never-loaned-items`, `collection-by-classification` (kind → genre or class, copies and loans), `loans-by-classification` (period, genres and classes), `classification-by-level` (the pivot of genre or class × the readers' class year), `loans-by-reading-level` (reads the level from the record or from the copy according to `classPerItem`), `collection-age` (copies by decade of publication), `biblio-unknown-classification`, `acquisitions-by-year`, `lost-damaged-items`.
    - Patrons: `top-readers` (admin only flag `restricted: true`), `patron-counts-by-class-section` (the pivot of class year × section), `reading-index-by-class` (students, readers, share of readers, loans per student).
    - Ops: `imports-history`.
  - Acceptance: each definition validates and returns rows on seed data (parametrised test).
  - Depends on: 6.1

- [x] **6.4 Statistics dashboard** — withdrawn in 9.13 (round 24): the reports alone cover it, `/reports` has no area tabs
  - Tasks: `/reports/statistics`: current school year at a glance: loans per month (line), loans per class (bar), top 10 titles (table), patron activity by type (doughnut), collection by classification (bar); school-year selector; all backed by report definitions (no ad-hoc SQL in the page).
  - Acceptance: e2e renders with seed data; page JS ≤ 250 KB gz including Chart.js chunk (lazy).
  - Depends on: 6.3

### Phase 7 — Class upgrade and exports

- [x] **7.1 Class upgrade ("Avanza di classe", started by the admin)**
  - Tasks: `/admin/rollover` (permission `admin`; not tied to any date, Q32/Q47): step 1 forces a fresh backup (1.9); step 2 preview grouped by class/section (counts, students with open loans flagged); step 3 every student gets `class_year + 1` by default, with per-student exceptions `repeat` (stays) / section change, and the students already in `library.maxClassYear` are listed separately **for confirmation of their removal** (each can be unticked, e.g. a pupil repeating the last year); step 4 apply in one transaction: `class_year + 1` for the others, the confirmed leavers are **anonymized immediately** (2.9); leavers with open loans block the run until the loans are returned or marked lost (the list shows them with a link to the check-in page); `audit` summary with counts only; step 5 link to the student synchronisation (2.6, sync mode) for the new first-year pupils. Safety guard: if the last upgrade ran less than 180 days ago, ask for an extra confirmation.
  - Acceptance: unit tests on the transition matrix (promote, repeat, section change, leaver confirmed, leaver unticked, leaver with open loan → blocked); e2e full run on seed data; open loans are preserved with snapshots untouched; anonymized leavers no longer appear in patron search.
  - Depends on: 2.9, 2.6, 1.9

- [x] **7.3 Exports**
  - Tasks: admin exports: patrons CSV, biblios CSV, items CSV, loans CSV (with snapshots), full JSON dump (for migration); per-patron data export (GDPR access request) as JSON/CSV; all streamed.
  - Acceptance: exports re-importable through 2.6/3.9 round-trip test.
  - Depends on: 2.6, 3.9

### Phase 8 — Container image and Tailscale deployment

**Owner decision:** the code and the documentation of 8.2–8.7 are written first; the checks that need real resources (a Tailscale account and auth key, an arm64 host or a Raspberry Pi, the repository's GHCR settings, a person who has never used a terminal) are listed as *pending owner checks* in `docs/STATUS.md`, and a step is ticked only once they are done. Phase 11 starts without waiting for them.

- [x] **8.1 Dockerfile (multi-stage, non-root, healthcheck)**
  - Tasks: `docker/Dockerfile` (Appendix E): `FROM --platform=$BUILDPLATFORM oven/bun:<version>-slim AS build` (install with `--frozen-lockfile`, `bun run --bun build`), runtime on `oven/bun:<version>-distroless` (target platform, ADR-020) with `yaz-client` and its libraries copied from a `debian:trixie-slim` stage, copy `build/` (no `node_modules`: the server bundle is self-contained), `USER bun`, `VOLUME ["/config", "/data", "/backups"]`, `HEALTHCHECK` via `bun -e fetch('http://127.0.0.1:3000/healthz')`, `ENTRYPOINT ["bun", "./build"]`, env defaults (`PORT=3000`, `HOST=0.0.0.0`, `BODY_SIZE_LIMIT=32M`, `PROTOCOL_HEADER=x-forwarded-proto`, `HOST_HEADER=x-forwarded-host`, `ADDRESS_HEADER=x-forwarded-for`, `XFF_DEPTH=1`, `DATA_DIR=/data`, `CONFIG_DIR=/config`, `BACKUP_DIR=/backups`, `DATABASE_PATH=/data/db/biblioviva.db`); `.dockerignore`; three volumes `/config`, `/data` and `/backups` (§3.20) created on first run; migrations run at startup.
  - Acceptance: `podman build -f docker/Dockerfile -t biblioviva:dev .` then `podman run -v bv-config:/config -v bv-data:/data -p 3000:3000 biblioviva:dev` → `/healthz` OK, login works, `yaz-client -V` works inside the container, container runs as uid 1000, image size < 350 MB.
  - Depends on: all previous phases (functional freeze for v1)

- [x] **8.2 Multi-arch build and registry publishing**
  - Tasks: local: `podman build --platform linux/amd64,linux/arm64 --manifest biblioviva:multi .` (uses QEMU only for the runtime stage's `apt-get`, never for Bun, because the build stage runs on `$BUILDPLATFORM`); CI: `.github/workflows/publish.yml`, started by hand on a tag `v*` or on `main` (ADR-054): prefer native runners per platform (`ubuntu-24.04` + `ubuntu-24.04-arm`, free for public repos) via `docker/github-builder` reusable workflow or a two-job matrix + `buildx imagetools create`; fallback QEMU job documented; push to GHCR with `docker/metadata-action@v6` tags (`semver`, `sha`, `latest`); provenance attestation optional. Known issue: Bun crashes under QEMU (SIGILL) — never run `bun install`/`bun run build` emulated.
  - Acceptance: manifest list contains both platforms (`podman manifest inspect`); the arm64 image boots on an arm64 host (or under QEMU for a smoke `bun --version` only) — Q22.
  - Depends on: 8.1

- [x] **8.3 Compose stack with Tailscale sidecar** *(checked on a PC with a test tailnet, with `podman compose`)*
  - Tasks: `docker/compose.yml` (Appendix E): `tailscale` service (`tailscale/tailscale:v1.102.5`, `hostname: biblioviva`, `TS_AUTHKEY` from `.env`, `TS_EXTRA_ARGS=--advertise-tags=tag:biblioviva`, `TS_STATE_DIR=/var/lib/tailscale`, `TS_SERVE_CONFIG=/config/serve.json`, `TS_ENABLE_HEALTH_CHECK=true`, userspace networking default) + `app` service with `network_mode: service:tailscale`, `/data` volume, `read_only: true` + `tmpfs /tmp`, `cap_drop ALL`, `stop_grace_period: 35s`; `docker/tailscale/serve.json` (HTTPS 443 → `http://127.0.0.1:3000`, plain HTTP 80 → 301 to the HTTPS address, Funnel off); the optional `offsite` service (rclone, `profiles: [offsite]`, 1.9); `.env.example`; the same `compose.yml` must work with `docker compose` and with `podman compose` / `podman-compose` (verify `network_mode: service:` support; fallback = one podman pod for both containers or Quadlet units); volumes `./config:/config`, the named volume `app-data:/data` and `./backups:/backups` (§3.20, 9.35; the `offsite` service mounts `./backups` too).
  - Acceptance: on a test host: `compose up -d` → node appears in the tailnet, `https://biblioviva.<tailnet>.ts.net/healthz` returns 200 with a valid certificate, phone camera works on the census page.
  - Depends on: 8.1

- [x] **8.4 App configuration behind the proxy** *(checked against the deployed URL on a test tailnet)*
  - Tasks: the public origin is derived at runtime from `PROTOCOL_HEADER=x-forwarded-proto` and `HOST_HEADER=x-forwarded-host` set by tailscaled (adapter-bun has no runtime `ORIGIN`, ADR-007), `csrf.trustedOrigins` stays empty (same-origin), cookies `Secure`, `getClientAddress()` correct (`x-forwarded-for` from tailscaled), HSTS header. No plain-HTTP LAN mode: every client is on the tailnet (Q21 resolved).
  - Acceptance: e2e against the deployed URL: login form submits (CSRF ok), audit log records the tailnet IP.
  - Depends on: 8.3

- [ ] **8.5 Data directory, first run, upgrades** *(docs and helpers done; the fresh-host walkthrough is the owner's)*
  - Tasks: the three volumes of §3.20 (`/config`: config, reports, templates, classification images; `/data`: `db/`, `uploads/`, `imports/`, `tmp/`; `/backups`: the backups, 9.35), permissions for uid 1000, first run (config defaults copied into `/config`, accounts from `security.users`, plain-password warning), `docs/deploy.md` for technical readers: install on Raspberry Pi OS 64-bit / Fedora / Debian, update procedure (`compose pull && compose up -d`, migrations automatic), backup & restore, logs, troubleshooting (certificate not issued → MagicDNS/HTTPS not enabled; camera blocked → not HTTPS; scanner types `'` instead of `-`). The non-technical guide is 8.7.
  - Acceptance: fresh host walkthrough executed once following only the doc (recorded in STATUS.md).
  - Depends on: 8.3

- [x] ~~**8.6 Tailscale identity login**~~ — dropped (Q20 resolved: password login only; Tailscale is transport, never identity).
- [ ] **8.7 Guided setup for non-technical administrators (Italian and English)** — **postponed** (owner decision): Phase 11 comes first; a round of adjustments requested by the owner precedes the user manual and the site (9.5, 9.7), and this step is taken up together with them.
  - Goal: a teacher or school secretary with no IT background installs BiblioViva and reaches it from the desk computer, with the USB barcode scanner, in under an hour, following one document and answering a handful of questions. Everything that can be automated is automated; everything else is one numbered step with a screenshot and a link to the official page.
  - Tasks:
    - `setup.sh` (bash, POSIX-safe, idempotent, `curl -fsSL https://raw.githubusercontent.com/<owner>/biblioviva/main/setup.sh | bash` documented with the checksum next to it; written before the guide, which quotes its questions and messages): checks the OS (64-bit Linux, Raspberry Pi OS or Debian/Ubuntu), installs Docker Engine + compose plugin if missing (official convenience script, with a pause explaining what it does), asks in plain language **how the devices reach BiblioViva** — with Tailscale (the full option: HTTPS, camera, phones, from outside the school; a free account) or on the local network only (the basic option of 8.8: plain HTTP, no camera, no account) —, then the hardware profile (`small`/`medium`/`large`, with a one-line description each) and, with Tailscale only, the auth key (pasted); creates `~/biblioviva/` with the compose file of the chosen mode (`compose.yml` with the Tailscale sidecar and `tailscale/serve.json`, or `compose.lan.yml`), `.env`, `config/` and `backups/`; on the local network installs `avahi-daemon` where it is missing (so the computer answers to `<hostname>.local`), starts the stack, waits for the health check (with Tailscale, checks that the tailnet gives the node a certificate name and says to enable HTTPS certificates when it does not; the certificate itself is issued at the first opening) and prints the address to open: `https://biblioviva.<tailnet>.ts.net`, or `http://<hostname>.local:<port>` and the computer's network address on the local network, where the browser first-run wizard (1.11) asks for language, theme colour, library name, admin password and optional demo data; re-running it updates the image instead, and `--network tailscale|lan` moves an installation from one mode to the other keeping its volumes. Every question has its option (`--network`, `--profile`, `--key`, `--yes`), so it runs without a terminal too; whichever way is chosen, the stack's file is `~/biblioviva/compose.yml`, so the commands of the guides are the same for both. Italian and English messages (`LANG` detection, `--lang it|en`). Tested by `scripts/setup-sh.test.ts` (bash with stand-ins for docker, sudo, curl and the computer's commands on `PATH`: no new tool); end-to-end run recorded in STATUS.md on a Raspberry Pi and on a PC.
    - **The installation section** of the documentation (§3.23 Installazione), Markdown in `docs/it/setup/` and `docs/en/setup/` (same files, same headings and step numbers, Italian written first and English mirroring it; the mocks of other programs in `docs/mocks/`, ADR-046), written by the method of 9.5 (`docs/writing-guide.md`). Tailscale is never required: the guide presents the two ways side by side and the reader chooses.
      - **Entry pages**: `README.md` (the section's first page, shown by GitHub for the folder: what the section is for, the two choices, the paths in a table with the time each takes), `choose-computer.md` (the choice of Q149: the desk computer itself, with the installer for Windows of 9.57 or the AppImage for Linux of 9.58, when it is the library's only computer; a dedicated computer that stays on — a Raspberry Pi 4/5 with 2 GB or more and a 32 GB card, or an old PC with Linux, with Docker or with the Debian package of 9.62 — when several computers use BiblioViva or it must answer while the desk computer is off; the hardware profiles in plain words), `choose-network.md` (Tailscale and the local network compared: what works — HTTPS, the camera, the phone, the app installed on the phone, use from outside the school —, what each needs — a free account and internet, or nothing —, the account model of Q70; the mode can be changed later), `material.md` (the computer, the USB barcode scanner, the printer, label stock and card sheets; a phone, optional; links to buy or download).
      - **The installation questions** (Q158, ADR-060): the first page of the section (`README.md`, the page the home page links) asks the reader, one select after the other — each opens when the previous one has its answer, and the questions that do not apply never appear —, how many computers use BiblioViva, whether phones or tablets are used, which computer runs it and with which system, how the other devices reach it (Tailscale and the account, or the local network and a fixed address), the method on a dedicated Linux computer (for experts, the advised answer chosen in advance: **Docker with Tailscale**, its compose file ready to copy; **the Debian package on the local network**), the disk (the profile), the photo on the cards, the backups and the data to start with. The answers compose the path: the package, the network, the address, the profile, what works (colour, icon and text), the steps with an estimated time, the command of `setup.sh` or the answers of the installer, for Docker the files to copy (the compose files of `docker/` read by the site build, `.env` and `config/performance.json` from the answers), what is needed, and the button to the path's page when it exists. The answers live in the page's address, so a path can be sent to someone. The logic `scripts/setup-questions/logic.ts` (unit tests), the words of both languages `texts.ts`, the script `client.ts` bundled by `site:build`; the flow drawn in the technical page `docs/install-choices.md`. Without JavaScript the table of the paths is the way in.
      - **Paths**: one per computer and network — `raspberry-tailscale`, `raspberry-lan`, `linux-tailscale`, `linux-lan`, with 9.57 `windows-tailscale`, `windows-lan`, with 9.58 `appimage-tailscale`, `appimage-lan`, and with 9.62 `deb-tailscale`, `deb-lan` —, each a sequence of numbered steps in the manner of GOV.UK's step by step, every step ending with "Verifica prima di proseguire": prepare the computer (Raspberry Pi OS 64-bit Lite with Raspberry Pi Imager, hostname, user, Wi-Fi and SSH set in the imager; or Debian/Ubuntu on a PC), reach its terminal (SSH from another computer, or the computer's own terminal), with Tailscale prepare the tailnet (account, MagicDNS and HTTPS certificates, `tag:biblioviva` in the access controls with the exact JSON to paste, a reusable tagged auth key) or on the local network give the computer an address that does not change (a reservation on the router, asked of whoever manages the school's network, or the `.local` name), run `setup.sh` and answer its questions, the first-run wizard, connect the devices (Tailscale on each device with the school's account, or the address on the school network; the shared passwords handed to the colleagues), test the scanner and the printer (keyboard layout, "actual size / no scaling", the test pages, the checklist page `/admin/setup`), the backups (what is saved automatically, a copy on a USB stick or a NAS). Each step is one file in `docs/<lang>/setup/steps/`, shared by the paths that take it; where a step differs between paths, the file holds one block per variant between invisible markers (`<!-- variant: tailscale -->` … `<!-- /variant -->`, variants `raspberry`, `linux`, `windows`, `appimage`, `deb`, `tailscale`, `lan`), each block opening with a visible label so that the file reads well on GitHub too, and the site keeps only the blocks of the path. Each path has a short page of its own, `docs/<lang>/setup/paths/<computer>-<network>.md`, a numbered list of links to its steps: GitHub readers follow it, and the site reads from it the order of the steps (the variants come from the path's name).
      - **After the installation**: `update.md` (re-run `setup.sh`, or `docker compose pull && docker compose up -d`), `move.md` (to another computer, with a backup), `restore.md` (start again after a failure, from a backup), `lan-to-tailscale.md` (from the basic to the full mode, `setup.sh --network tailscale`), `uninstall.md`; the common problems ("the address does not open", "the padlock is missing / the camera does not start", "the scanner types strange characters", "the printout is too small", "I forgot the admin password") and the glossary (tailnet, container, volume, backup) belong to the Aiuto section, linked from the steps.
      - Screenshots are taken only of pages BiblioViva does not draw (the Tailscale admin console, Raspberry Pi Imager), as few as possible because the official pages are linked; BiblioViva's own screens (the first-run wizard, the checklist page) are generated figures (§3.23). The Windows paths are written with 9.57, the AppImage paths with 9.58, the Debian ones with 9.62.
    - `/admin/setup` first-run checklist page (permission `admin`, also linked from the dashboard while any item is red): configuration file valid; HTTPS and hostname detected from the request; hardware profile in use with a hint when the host looks stronger than `small`; accounts still using a plain password or the example password; backup schedule and last backup; printer test pages (cards, labels, calibration) with "print" buttons; camera test (opens the census page); scanner test (an input that shows what the scanner sends and detects the `'`/`-` layout problem); "Everything green" state. No configuration editing here (Phase 11), only status and links. The page knows the package it runs in (`BV_PACKAGE`, 9.56): on `localhost` plain HTTP is not red (the HTTPS check concerns the address the other devices use); in the Tailscale mode of a native package it checks that `tailscale serve` points to the app, where the container has its sidecar; the items of 9.59 (the backups folder chosen, writable, the last backup) are counted; the items that belong to Docker (the off-site copy) are left out there.
    - Q70 (Tailscale account model) answered in the guide: one school account used on every device (simplest, within the free plan) versus personal accounts invited to the tailnet.
  - Acceptance: a person who has never used a terminal completes the Italian guide on a fresh Raspberry Pi and reaches the login page from the desk computer (recorded in STATUS.md with the time taken); the English guide is a faithful mirror (headings and step numbers identical, checked by a script); `setup.sh` re-run is harmless; the checklist page turns green on a correctly installed system and each red item links to the right guide section; the links between the pages of the documentation and their anchors validated by `bun run site:check` in `bun run ci` (external links are not followed).
  - Depends on: 8.5

- [x] **8.8 Basic local-network mode without Tailscale** (owner request, Q89)
  - Tasks: a second, simpler way to run BiblioViva for a school that does not want Tailscale: `docker/compose.lan.yml` with the app container alone, published on a port of the host (`LAN_PORT`, default 8080); plain HTTP on the local network, so what browsers keep for secure pages does not work — no camera (barcode scanning, patron photos and covers by camera; files can still be uploaded), no installation as an app, no offline cache — while everything else works with a handheld scanner. adapter-bun assumes https when `x-forwarded-proto` is missing (the CSRF check would refuse every form from an http page), so with `LAN_PORT` set the app opens a small front on that port (`#lib/server/runtime/lan-front.ts`, started from `init`) that forwards each request to the app on the loopback with the headers the sidecar would add (scheme http, the requested host, the client's address), replacing whatever the client sent in them. The session cookie is marked `Secure` only when the request arrives over HTTPS, so the login works over plain HTTP; HSTS stays HTTPS-only. The clipboard copies (password hash, report link) fall back to the browser's copy command where the Clipboard API is missing, and the camera message names the basic mode. `docs/deploy.md` describes the mode and its limits; the non-technical guide (8.7) will present it as the basic option, Tailscale as the full one.
  - Acceptance: unit tests of the cookie options by scheme, of the front (forwarded headers replacing the client's, bodies, redirects and compressed answers untouched, 502 while the app is down) and of the clipboard fallback; the e2e server runs the front on port 3001 and `lan.spec.ts` logs in there over plain HTTP, with a spoofed `X-Forwarded-Proto: https`, getting a non-`Secure` cookie and no HSTS; `compose.lan.yml` validated with `docker compose config` and run once with a local image (login from Firefox over the host's network address); `bun run ci` green.
  - Depends on: 8.4

### Phase 9 — Hardening, QA, documentation, release

**Owner decision:** the documentation starts with the installation section (8.7), which depends little on the screens; the manual and the administration guide (9.5, 9.5b) wait until the owner has closed the reviews of the UI (9.13), and the documentation site (9.7) goes online once the repository is public (9.36); every other step of this phase goes ahead.

- [x] **9.0 Wider desktop layout** (owner request) — the pages use more of a large window: the maximum widths of `Page` grow and adapt to the viewport (content pages and forms stay readable, grids, lists and editors use the space up to a wide limit), the app shell (sidebar, top bar) follows; the 1280 × 800 desktop viewport of the tests stays the reference and must not change; checked at 1280, 1600 and 1920 px wide and on the phone viewport (no horizontal scroll).
- [x] **9.1 Security review** — run the §3.15 checklist; automated test that every remote function is guarded; `bun audit`; upload fuzz (non-image, SVG with script, huge dimensions); report engine injection attempts; headers verified with an e2e test; `docs/security.md`.
- [x] **9.2 Performance pass** — build analysis (`vite build` sizes) against §3.14 budgets; DB `EXPLAIN QUERY PLAN` on the 10 hottest queries (no full scans); Lighthouse mobile ≥ 90 on dashboard, checkout, catalog; cold start measured in the container.
- [ ] **9.3 Accessibility and UX review pass** — keyboard-only checkout/check-in; labels and focus order; contrast; `prefers-reduced-motion`; localized screen-reader labels; axe checks in Playwright on main pages (no serious violations). **UX**: heuristic evaluation of every area against §3.18 and Nielsen's ten heuristics; the five-task timed walkthrough (checkout, check-in, add a book by ISBN, enrol a student with photo, print a class's cards) with two staff members, results and fixes recorded in STATUS.md; microcopy review of every Italian and English string; screenshot review of every screen at 412 px and 1280 px.
  - Accessibility state (code audit against WCAG 2.2 AA; `docs/accessibility.md`, the conformance page, and `docs/studies/adoption.md` §2): fixed — the skip link to `<main id="main">`, the data grid that opened a row on the arrows (now Enter or a click), field hints and errors tied to the control (`aria-describedby`, `aria-invalid`), field borders at 3:1 and placeholders at 4.5:1 in every colour set (contrast test), a visible `:focus-visible` outline, the main navigation labelled; the page title as the first heading, the asterisk of required fields, keyboard and tap alternatives to dragging in the photo, cover and class-picture crops, the phone camera as a modal dialog, the page title whole on a phone, axe on open dialogs, forms with errors and the camera overlay, reflow at 320 px (9.54, target WCAG 2.2 AA, Q147). Open — the manual checks with NVDA and Orca, zoom 200 %/400 %, text spacing and Windows contrast themes (owner's check 15); the UX part of this step: the heuristic evaluation, the microcopy review and the screenshot review (agent), the five-task timed walkthrough with two staff members (owner).
- [ ] **9.4 Device checklist** — manual checklist in Chromium, desktop window and phone-sized window (412 × 915): camera scanning, photo capture, cover capture with a webcam, printing on the real label stock and card sheets; a run on a real phone is welcome but not required (Q77); results in STATUS.md.
- [ ] **9.5 Documentation** — `docs/admin-guide.it.md` (Italian: installation summary, configuration, users, rollover, anonymization, backups), `docs/operator-guide.it.md` (Italian: circulation desk, census, cataloging with scanner, printing), `docs/config-reference.md`, `docs/reports-authoring.md`, `docs/templates-authoring.md`, `docs/deploy.md`, the setup guides of 8.7 refreshed with final screenshots, `README.md` and `README.it.md` linking to them. **User manual (owner request):** `docs/it/manual/` and `docs/en/manual/` (one Markdown file per chapter, English a faithful mirror), for non-technical readers, covering every screen in the order of a school year (first start, patrons and cards, census, catalogue, circulation desk, printing, reports, rollover, administration), illustrated with **screenshots generated from the app** (§3.23: the seeded demo data, desktop screens at 1280 px and phone screens at 412 px, each taken in both languages by `bun run docs:shots`), placed by markers in the Markdown; the admin and operator guides use the same pictures. The manual prints well to PDF (one H1 per chapter, numbered chapters, page breaks before chapters, figures with captions that never split across pages, no wide tables), and `bun run manual:pdf` prints the print page of the built site (every chapter in one page per language) to `manual.it.pdf` and `manual.en.pdf` with headless Chromium (Playwright, already a dev dependency: no new package); the PDFs are attached to each release, not committed. The PDF holds the manual only (its guides and screens); Amministrazione, with readers of its own, is not part of it.
  - Method (owner): the documentation is written section by section by coding agents (Sonnet; Haiku for mechanical checks), Italian first. `docs/writing-guide.md` is the brief every writer follows: the readers of each section, the tone of §3.23, the four kinds of page with their outline, the figure markers and the bold labels taken from the dictionaries, the scanner as the normal reader, links to the official pages, no dates or history, every fact checked in the code. For each section the page tree is agreed with the owner first; writers take one group of pages each (at most four at once) and hand over the Italian pages, the figures they need (entries for `docs/shots.ts`; third-party screenshots as a list for the owner) and the facts they could not check, marked [VERIFY]; a fresh agent reviews the pages against the code (commands, paths, labels, steps); the owner reads and corrects them; then the English mirror is written and checked for parity (headings, steps, markers, anchors), by an agent until `bun run site:check` exists. Order: the installation section (8.7), the site's tooling (`site:build`, `docs:shots`, `site:check`; 9.7), the Aiuto section (the glossary first), the manual chapter by chapter, the Amministrazione section (from `docs/admin-guide.*.md`), the Tecnica section (the English documents of `docs/`), the PDF.
- [x] **9.5b Contextual help: info icons that open the manual** (owner idea)
  - Tasks: the user manual is the user-manual section of the public site (9.7, §3.23: one page per chapter, stable anchors per section); the icons open it on the site in the installation's language (`https://docs.biblioviva.org/<lang>/manual/<page>/#<section>`, `rel="external"`; one documentation, the current release's, §3.23), since BiblioViva does not serve the site (without internet, e.g. in the local-network mode of 8.8 on a network that is closed to the outside, the link simply does not open); the help icon of the top bar (`help` icon, tooltip "Guida", every page: the page that explains the screen, 9.67) and small `HelpLink` icons in the trickier spots (fast-add stages, import wizard, cover capture, labels, backups, language packs) opens the matching manual page in a new tab; the mapping page → manual anchor lives in one table (`#lib/ui/help-links.ts`) so a renamed chapter is fixed in one place; `bun run site:check` checks that every anchor of the table exists in the generated HTML.
  - Acceptance: every main page has a help icon; clicking it opens the right chapter in both languages; the anchors test fails on a broken link; the small icons of the trickier spots stay unobtrusive (secondary tone, no text next to the title); the top bar's help button is the visible one of 9.47.
  - Depends on: 9.5, 9.7

- [ ] **9.7 Home page and documentation site** (owner request; Q131, Q132, Q134, ADR-039) — two static sites (§3.23). **Home page** (`home/`, `biblioviva.org`, Cloudflare Pages): the presentation the owner shaped on the mock — the logo large with the motto "Biblioteca facile per la Scuola" and the sentence under it, "Prova la demo"; the sentence that lights up while scrolling ("Leggi la tessera. Passa il libro. Fatto.") with the scanner panel ("Nessuna attrezzatura speciale."); the checkout desk drawn in three steps, the bright step always the one in sight (beside the pinned screen on a wide window, below it when the two stack, as on an iPad held upright), with reduced motion too, where the steps change without fading and the other effects stay still, and on a touch screen (a phone, a tablet), where the steps are the only effect (`tests/e2e/home-site.spec.ts`); the highlights (catalogue, scanned ID photos, cards, labels, stocktaking, reports, the phone as an optional extra), the privacy section, what BiblioViva does area by area, why BiblioViva, "Da zero al primo prestito." in four steps, the demo, a footer with the documentation, the project and help; pieces that rise into view while scrolling, replayed when scrolling back; the header with Documentazione, Installazione, the language switch (a globe, IT · EN, as in the documentation and the demo) and GitHub; "Sviluppato con l'aiuto di LLM" in the footer (the only mention of the development tools besides the READMEs); under the footer, last on the page, a short notice that BiblioViva is a public beta (ADR-048). The pages are in the repository in both languages (done); left: the drawn screens replaced by pictures of `docs:shots` once they exist, and the publication, which the owner manages (the zip of `bun run home:build` uploaded by hand to a direct-upload Cloudflare Pages project, the domain). **Documentation** (`site/`, `docs.biblioviva.org`, GitHub Pages, postponed until the repository is public, 9.36): the sections, kinds of page, paths, search and tone of §3.23, generated from the Markdown in `docs/` (the setup guide, `deploy.md`, the configuration reference, language packs, backups; the user manual of 9.5, one page per chapter with stable anchors, the target of the help icons of 9.5b); Italian first with an English version; one documentation, the current release's, without versions (§3.23, ADR-042); `bun run site:build` (`scripts/site-build.ts`: Markdown → HTML with `Bun.markdown`, the screenshots of `docs:shots`) runs in `bun run ci`, so a change that breaks a picture's steps fails at once, and in the Pages workflow of 1.13, which gains a build step, so the manuals never diverge from `docs/` nor from the app; the documentation replaces the "coming soon" page of `site/`, and `ONLINE.docs` in `scripts/home-build.ts` brings back the home page's links to it. Acceptance: Lighthouse performance and accessibility ≥ 95 on the home page and on the documentation's home, both languages, no external requests except the links; every picture of a BiblioViva screen comes from `docs:shots` (only third-party pages are screenshots taken by hand); `bun run site:check` and the home page's test green.
- [x] **9.8 Inventory (stocktaking) campaigns** (moved from 10.3 before the 0.9.0 release, owner decision)
  - Context (owner): the inventory is done by scanning **every book's barcode**, with the phone too, and the work spans **several days**; nothing is marked lost during the scanning. Only at the end, when the campaign is closed, the copies that were never scanned are marked as lost, in bulk.
  - Data: `inventory` (`id`, `name`, `status` open|closed, `started_at`, `started_by`, `closed_at`, `closed_by`, `notes`, `summary` JSON written at close) and `inventory_scan` (`inventory_id`, `item_id`, `scanned_at`, `scanned_by`, `shelf` — the optional shelf context typed or picked when a run starts, e.g. `B 4` or `590` —, `misplaced` 0/1, UNIQUE(`inventory_id`, `item_id`)); one migration regenerated (ADR-011). One campaign open at a time; a closed one stays as history with its summary.
  - Tasks: `services/inventory.ts` (`openInventory`, `recordScan` — idempotent per copy, unknown barcodes reported, a copy already `lost` that is scanned is set back to `available` with an audit row "found", copies on loan are recorded but never counted as missing; `misplaced` when a shelf context is set and the copy's `call.head` differs from it —, `progress` (seen / expected per classification shelf and overall; expected = every copy except on loan, withdrawn or `not_for_loan` kept elsewhere), `missingItems` (paginated, exportable CSV/ODS through the export engine of 1.9), `closeInventory` marks the never-seen copies `lost` with reason `inventario <name>` in one transaction — a confirmation shows the count first — and writes the summary, `reopenInventory` within 7 days); remote functions with `requireUser('catalog')`; page `/inventory` (permission `catalog`): the open campaign with its progress bars per shelf, "Nuova campagna", the scan panel built on `BarcodeInput` + `ScannerOverlay` (scanner-first, camera on the phone, continuous mode: scan after scan without touching the screen, the last five results as a list with colour + icon + text: seen, already seen today, misplaced, found again, on loan, unknown), the shelf-context chip, the missing list with filters (shelf, item type) and "Esporta", "Chiudi inventario" with the confirmation and the summary page; mobile-first (full-screen camera flow, 44 px targets, works one-handed, keeps the camera stream open like the census page); a dashboard tile while a campaign is open (progress and "Continua"); desk messages of Appendix I for "lost" copies keep working; `docs/operator-guide.it.md` chapter (with the English mirror) and a paragraph in the admin guide. (The guide chapter and paragraph are written with the manuals in 9.5, after the UI adjustments of the first tests: owner's instruction.)
  - Acceptance: unit tests for every service function (idempotent scans, unknown barcode, found-again path, on-loan handling, misplaced detection, progress per shelf, close marks only the never-seen copies and never those on loan, reopen); Playwright on both projects (desktop with the keyboard-wedge input, mobile with the fake camera fixture): open a campaign, scan across two "days" (two sessions, the second after a reload), see the progress and the missing list, close, verify the lost copies in the catalogue and the audit rows; axe clean; the campaign survives a server restart (data in the database, no session state).
  - Depends on: 3.3, 4.1, 3.10

- [x] **9.9 PWA** (moved from 10.6 before the 0.9.0 release, owner decision)
  - Tasks: web app manifest (name, icons from the logo, `display: standalone`, theme colour from the current colour set, start URL the dashboard) and a service worker (SvelteKit's `service-worker.ts`) that precaches the app shell and the immutable chunks, including the barcode WASM and OpenCV.js so the phone flows (census, inventory, fast-add, cover capture) start fast on the school Wi-Fi and survive short offline moments on the shell; **no offline data**: every remote call needs the server, and the worker never caches API responses or media (photos, covers need a session); "Aggiungi alla schermata Home" hint on phones (Chromium's install prompt); cache versioning tied to the build so an update replaces the old shell on the next load; documented in the setup guide (both languages).
  - Acceptance: Lighthouse PWA installability checks pass on the mobile project; an e2e test verifies the manifest, the registered worker and that `/healthz` and remote calls are never served from the cache; the OpenCV chunk is served from the cache on the second load of the cover page. (Lighthouse 12 has no PWA category, so the e2e test runs Chromium's own installability check through the DevTools protocol; the setup guide paragraph is written with the manuals in 9.5.)
  - Depends on: 3.7, 9.8

- [ ] **9.6 Release v0.9.0, the first release of the public beta** (the complete version of this plan is 0.9.0, owner decision; Q133, ADR-048) — made from the public repository of 9.36, where the **public beta** has started (the READMEs and the home page say so), as its first tagged release: changelog, git tag, multi-arch image `ghcr.io/<owner>/biblioviva:0.9.0` + `latest` (`latest` goes to the highest stable tag only, ADR-054), GitHub release notes, the documentation site published by hand from the release's tag (§3.23; the same at every release), `softwareVersion` and `releaseDate` of `publiccode.yml` set (9.55), STATUS.md closed. No workflow starts by itself (ADR-054): on the tag the owner runs, when the coding agent proposes them, `publish`, `i18n-packs` and `pages`, and `slow` as a last check. Depends on: 9.1–9.5b, 9.7, 9.8, 9.9, 9.19–9.21, 9.36, 9.44–9.60, 9.62–9.69 and the whole of Phases 11, 12 and 13 (required for the release, owner decision).

- [ ] **9.10 Field testing towards 1.0.0** (owner decision; Q133) — the public beta: the school year 2026/27 at the school on 0.9.x, until the end of lessons in June 2027; 1.0.0 is released for the start of the school year 2027/28 (September 2027), when the library begins to use BiblioViva for real; every problem found becomes a fix released as 0.9.x (patch releases, changelog); 1.0.0 is tagged when the owner declares the field test over, after a run of `bun run test:browsers` (Chromium, Firefox, WebKit, Q110) whose failures are fixed or explained. Until then the database keeps a single regenerated migration (Q82); a schema change during the field test is carried by export and restore. From 1.0.0 an update never loses data: the migrations of 9.37.

- [x] **9.12 Demo data: 5 000 books with standard codes** (owner request) — the synthetic seed (`db/seed.ts`, used by the first-run demo data, development and tests) creates 5 000 copies on about 4 000 titles, every copy with a barcode in the current format `YYYY-NNNNC` (acquisition year, counter, check digit) and every card with the 10-digit format with check digit; no legacy codes in the seed (legacy plain counters and `YYYY-NNNN` stay supported everywhere and keep their unit tests and the fake-camera Code 39 label). Acceptance: seed tests on counts and formats, sequences advanced past the seeded counters, e2e suite green on the new data, the query-plan and performance checks still within budget.
  - Depends on: 1.2

- [ ] **9.13 UI revisions from the owner's reviews** (owner request) — one step that collects the interface changes the owner asks for while trying the app, round by round, before the manuals are written (9.5). Each round is listed here, implemented with its tests, committed as `phase 9.13 (round N): …` and recorded in `docs/STATUS.md`; the step is ticked when the owner closes the reviews. `docs/navigation.md` follows every change of pages or links.
  - Round 1: (a) dashboard — the "Libri senza etichette" tile opens the label printing dialog and the separate labels card goes (the `pendingLabels` dashboard switch with it); the patron tiles read "Utenti senza tessera stampata" and "Utenti senza foto"; (b) the back button — checked against UX guidance first: it returns to the page the operator came from inside the app and says where it goes, falls back to the parent page when a page is opened directly, and is larger (a labelled button with a 44 px target); (c) the sidebar and the top bar stay visible while only the content scrolls; (d) the desk tabs of Prestiti and the controls at the top of the Stampe pages take the look of the dashboard's quick actions (icon buttons, the current one filled); (e) the factoring audit re-run, with a count of the candidates under stricter thresholds, reported to the owner before any refactor.
  - Round 2: the desk tabs and the Stampe filter sit in a card like the quick actions; the factoring audit also counts the static part of class attributes with expressions, and the shared looks it finds become components (`ToggleButton` for the small choice toggles, `Notice` for status lines, `IconTile` for large icon squares, one snippet for the print-list entries), with `Spinner`, a list-count `Hint` tone and a scrolling `DialogFrame` for the useful pairs.
  - Round 3: the patron list works as the catalogue — nothing until a filter is set or the search has 3 letters (a card number at any length), the filter choices loaded on their own; a status column with badges for loans in progress, overdue loans (the same loan icon, in red) and a missing photo; a new setting `photos.required` (on by default, in the Photos section form and the archive): off, nothing reminds that photos are missing (the dashboard tile, the list badge, the print-list filter) while photos can still be taken, uploaded and printed on the cards.
  - Round 4: the class and section filters of the patron list read "Classe: 3" and "Sezione: A"; the page actions of the top bar get a row of their own under the title (next to it only on very wide windows), so they never overlap the search. Print lists stay shared by every account with their permission (personal lists were tried and withdrawn at the owner's request).
  - Round 5 (first tries on the phone through the tailnet): fast add without the "Passa il lettore…" hint and with the material under the code field; the camera opens full screen on phones (`CameraStage` around every `BarcodeInput` camera); the camera keeps scanning past reads that are not a valid code or not the code the page wants (fast add: an ISBN or an EAN), showing a small warning, and stops at the first good one; no "Ferma fotocamera" button where the page has its own close; the census drops the superfluous texts ("Oppure…", "Foto di", "con foto"/"senza foto" under each name) and shows the classes two per row on phones.
  - Round 6: after saving a new book the first choice is "Fotografa la copertina" (the cover camera opens at once, then the download from the providers as before); the cover camera opens full screen on phones with a portrait preview that fills most of the screen (`CoverPhotoPanel`, shared with the record page; `CameraCapture portrait`, used by the patron photos too).
  - Round 7: ISBN lookups that came back empty for older books — OPAC SBN indexes books before 2007 by their ISBN-10 only, so a 978 ISBN is now searched in both forms (`@or`), and the metadata cache key moves to v3 so the empty answers are asked again; a diagnostic mode `LOG_LEVEL=debug` writes every camera read (reported by the browser, card numbers masked) and every metadata lookup to the container log; the first-run wizard asks about the demo data before the passwords, with the demo data every account gets the same easy password (`biblioviva`), and it creates the `report` account (role `reporting`) as well.
  - Round 8: the debug log of the next empty record showed the camera had taken `0101876694291`, a non-ISBN EAN-13 whose check digit happened to be right — a single-frame misread (or a second code on the cover). The camera scanner now counts a code only after reading it the same way in two consecutive detections (`#lib/scanner/confirm.ts`, `ScannerOverlay confirmations`), and fast add takes only ISBNs from the camera: any other valid code gets the amber badge "Non è un ISBN: inquadra il codice del libro" while scanning goes on, and a valid EAN-13 is offered with "Usa comunque `<codice>`" for DVDs and other material (`ScannerOverlay offer`, `BarcodeInput cameraOffer`).
  - Round 9: the next empty record came from the phone still running the code of before the update (the log showed a non-ISBN read `taken`, which the new fast add refuses): the root layout now loads the next page afresh once SvelteKit has noticed a new build (`beforeNavigate` + `updated`), and the scan reports carry the client build so the log flags a stale one (`staleBuild`). "Nuovo libro" opened again always starts from the code: remote forms keep their last result for the whole visit, so the confirmation of the book saved before came back — the page (and the patron, catalogue, loan and photo imports, same pattern) now ignores a result that predates the visit. The fast-add form has "Leggi un altro codice" at the top and says which code was read, so a wrong read is one tap from a new try. Firefox for Android (Fennec) has no installation event: the dashboard hint explains its ⋮ menu instead of an "Installa" button.
  - Round 10: the report account shows its username in the wizard like the others.
  - Round 11: **the cover goes with the form** — in "Nuovo libro" the cover is looked up online while the form is shown (`previewCover`: the cover chain without storing, as it will be stored), shown next to the form with "Sostituisci con una foto" (full-screen `CoverCapture`) and "Togli", or "Fotografa la copertina" first when none is found; it is stored when the record is saved (`saveCoverData`) and dropped otherwise; `covers.autoFetch` now means this lookup and is on by default (the old fetch at save time is gone). The confirmation keeps the cover's state with the summary (thumbnail and "Copertina scaricata da …", never among the buttons) and puts "Aggiungi un altro" first, full width on a phone and focused. **Cover corners**: when the standard edge search finds nothing, two more sensitive passes run (contrast-stretched grey with lower thresholds; each colour channel and the saturation), with a closing to join broken edges and a convex-hull second chance for almost-square contours — a light cover on a light table is found (browser test with 8 grey levels of difference, which the standard pass misses). **New patron**: the same idea for the photo — taken before the save next to the form ("La foto è richiesta" when `photos.required`), stored once the patron exists (`savePhotoData`; `createPatron` returns the id and the page opens the patron).
  - Round 12: **the diagnostic log follows a whole session** (`LOG_LEVEL=debug`): one `http` line per request (account, path with safe query keys, remote function name, status, time, error/redirect/issues outcome; static files and the health check left out), `error` lines from `handleError`, `desk` outcomes (scans with masked cards, checkout/renew/checkin reasons), `covers` per provider, `import`/`backup` summaries (`traced`: numbers, flags and codes of the result only), and `client:*` events from the browser through `reportEvent` (`#lib/debug.ts`: navigation, script errors, camera start/failure, code field entries, cover corners and the pass that found them, photo and cover captures, the fast-add stages and the cover lookup). Toasts and desk messages have an even border instead of the thick left one. The configuration section's "Impostazioni / JSON" and the template designer's "Disegno / Codice" are `ChoiceButtons` in a card, as the Stampe filter.
  - Round 13: **one layout rule for the buttons** (Q86): header = actions on the page, `AreaTabs` under the title = the other pages of the area (circulation desk, Catalogo/Inventario, Utenti/Censimento, Report/Statistiche with the year filter under them, configuration Impostazioni/Cronologia, print templates Modelli/Anteprime, the four imports); `DeskTabs` became `AreaTabs area="circulation"`. **Imports in Administration**: `/admin/imports` (hub) and `/admin/imports/{catalog,patrons,loans,photos}` (moved from `/catalog/import`, `/patrons/import`, `/circulation/import-loans`, `/admin/photos`), one "Importazioni" card on the administration home, the import permissions out of the default `cataloging` and `membership` roles.
  - Round 14: photos and covers are stored as **WebP by default** (`photos.format`, `covers.format`; owner decision after asking which is better: smaller files on the SD card and in the backups, read by every browser; JPEG stays selectable for photos that must go to another program such as Koha). Existing images keep their format.
  - Round 15 (the full `bun run ci` runs only before a commit, owner rule): password fields get the eye button that shows what was typed (`PasswordInput`: login, staff account dialog); the open-loans page loads its grid only with a filter or 3 characters of search, as the catalogue (Q83), with the count of open loans in the start message (`getOpenLoanOptions`); the overdue notices by class keep each class's table on one page (`break-inside: avoid`, header repeated when a class needs more than a page); new documents `docs/database.md` (the database with Mermaid diagrams) and `docs/studies/multi-library.md` (feasibility study: one installation for several libraries).
  - Round 16: the navigation review applied with the owner's answers — the back button returns to the previous page, previous tab included; the template previews are for administrators only (one entry, under Configurazione); the import permissions stay, with a dashboard quick action "Importazioni" for non-admin holders and a hub that shows their imports only; Stampe, the print basket and its quick action need `patrons` or `catalog`; borrowers' names on the record page only for `loans`/`patrons`, links to patron pages only with `patrons`; the census class in the address; the calendar's year paging in the page; no single-pill tab rows; one name per import; "Altro" highlighted on phones and a search button below `lg`; the configuration's first tab is "Sezioni". The code field has no automatic submit any more (Q87). A daily housekeeping job removes expired sessions, old metadata lookups (and those of older cache versions), old "no cover" answers and abandoned temporary files. `docs/navigation.md` updated.
  - Round 17: the first day of the week is a setting, `library.weekStart` (`monday` | `sunday` | `saturday`, in the Biblioteca section of the configuration and in its archive like every setting): the first-run wizard sets it from the chosen language (Monday for Italian, Sunday for English), the calendars (read-only page and the calendar editor, weekly closed days included) show the weeks from that day, and the dashboard's "this week" ends on the day before it (the empty message names that day).
  - Round 18: the service worker no longer downloads the whole shell again at every update: the files named after their content hash (`immutable`: OpenCV.js with its 10 MB, the barcode reader's WASM, every unchanged chunk) are copied from the previous build's cache, so an update fetches only what changed (OpenCV was downloaded again and again during the daily deployments).
  - Round 19: the pages of an area's tabs have no back button (Statistiche, Inventario, Censimento without a class, Cronologia): the tabs already lead to the first page; the owner found the "← Report" link of the statistics redundant with the tabs. Every page with area tabs, the Stampe pages and the administration home have the catalogue's width (`Page width="2xl"`, still narrowing with the window) and no subtitle, so switching tabs moves nothing (the census shows the open class next to its progress instead). Tests: `bun run ci` runs the independent checks side by side and the e2e suite on the build just made (`scripts/ci.ts`, `E2E_PREBUILT`), with cached Prettier/ESLint; the GitHub workflow runs them one by one with one worker (`lint:ci`, `--maxWorkers=1`, Playwright `workers: 1` under `CI`) and skips the font-dependent print baselines there; the print baselines were made again after an operating-system update changed the fonts.
  - Round 20: on phones the page header keeps its icon (smaller) and the dashboard keeps the BiblioViva logo (48 px), next to the title as on a desktop; a real space between the brand and the title, which a phone split in the middle of a word. The Content-Security-Policy messages seen in Firefox came from a browser extension's scripts (`content.js`, "sandbox eval code"), not from the app. The e2e browser now reads a fixed font configuration (`tests/fixtures/fontconfig/fonts.conf`: system fonts, no hinting or sub-pixel colour, fixed fallbacks) instead of the desktop's, whose settings (rewritten by KDE) had changed the print baselines from one day to the next.
  - Round 21: **header actions** (owner's choice among the layouts drawn on a phone): the main action first and in colour, at most one more button beside it, the rest in the "Altre azioni" menu (⋮, `#lib/ui/MoreMenu.svelte`), a destructive action last and in red, on every window size. The record page: Modifica (primary), Aggiungi copie, menu Stampa etichette, Aggiungi alla lista, Elimina scheda; the patron page: Modifica (primary), Aggiungi alla lista, menu Esporta i dati (`admin`), Rimuovi; a print list of copies: Stampa etichette (primary), Modifica in blocco, menu Rinomina (a list of patrons keeps its two buttons). `MenuItem` gains `tone="error"` and `disabled`; `AddToPrintList` can be opened from a menu entry (`trigger={false}`, `bind:open`).
  - Round 22: **header actions that fit** — the record page's second action is Aggiungi alla lista; `#lib/ui/PageActions.svelte` takes the actions as data (`PageAction`: label, icon, link or click, primary, danger) and shows them all as buttons when they fit on the header's row with 48 px to spare, else the first ones — two at most, as many as fit beside the menu, one at least — with the rest under "Altre azioni"; it measures a hidden copy of the buttons and of the menu's button at every change of the header's width, and stays invisible until the first measure (record, patron and print-list pages). **The dashboard's top band** is as high as the other pages': the BiblioViva logo at 48 px, and the search and the account stay on the title's row on every page (a long title wraps beside them). **The demo-data badge** shows on the dashboard only, right of the print basket. The development server prints Vite's usual output again (the `logLevel: "warn"` of the dev commit is removed).
  - Round 23: **the title is never squeezed** — the page's actions always take a row of their own under the title, very wide windows included (where they used to sit beside it and left the title a narrow column); from tablets up the title keeps 18rem at least beside the search and the account, which go to the next row, on the right, when there is no room for both.
  - Round 24 (a review on an iPad-sized window): the demo data are announced only by the dashboard's panel, now with the warning icon (the top bar's badge is gone, so the bar no longer wraps); the back button is the arrow alone, its tooltip and accessible name saying where it goes ("Torna a Catalogo"); Stampe is renamed **Liste** (the lists are for bulk edits too), with the icon of the lists (the print basket's) instead of the printer; the statistics page (6.4) is withdrawn, Report is a single page; the built-in reports `loans-by-patron-type`, `items-by-status`, `reading-list-by-class` and `patrons-without-loans` are removed. On the calendar a notable date marks the day's number itself (extra bold, in the tertiary colour, underlined) instead of a coloured line under the cell, the owner's choice among six marks drawn; the legend shows a sample number. **The top bar keeps one height** (owner's choice among the layouts drawn): from tablets up it is one row — back arrow, icon, title cut short with its tooltip (two lines at most on a phone), search (a button below `xl`), print basket, account (its name from `xl`) — and the page's views and actions move to a toolbar under it (`PageHeader views`/`actions`: a card with the switch between views on the first row and the buttons on the second, no line between them; on record and patron pages the actions are in the record card); no breadcrumbs. **Views never look like actions**: `ChoiceButtons` (the area pages of `AreaTabs`, the kind filter of Liste, the form/JSON and design/code switches) and the Skeleton tabs of the records are round pills in one grey track, the current one tinted with a blue border (with a tick in `ChoiceButtons`), on one line that scrolls sideways on a phone with the current one in sight; actions stay buttons, the main one filled. The sidebar is narrower on tablets (16rem, 18rem from `lg`). The print lists of the demo data each print within the public demo's cap of sheets (the teachers' cards and the series' labels were refused): ten teachers, the first 24 books of the series.
  - Round 25: the switches between views take the buttons' corners and a little more room between the pills; the page's actions sit on the right (the toolbar's second row, the bottom right of the record card); the calendar page keeps "Nuova data" and loses "Modifica chiusure" (the closures are edited only in Amministrazione → Configurazione → Calendario); the record and patron pages show the kind of page in the top bar ("Scheda del libro", "Scheda dell'utente": a text that never changes with the record) and the record's title, subtitle and facts in their card, the title being the page's heading; the dashboard opens with the quick actions above the pinned notes, and its tiles with the books loaned and returned today first; the administration home keeps the configuration and the jobs on the data (accounts, activity log, backups, imports, exports, class upgrade), while Aspetto e lingua (where the library's logo is uploaded), Classi and the print templates move into Configurazione, whose overview shows the editors ("Aspetto, classi e modelli": appearance, classes, classification, print templates, reports) apart from the settings of each section; the read-only calendar card goes (the desk's tabs and the dashboard lead there).
  - Round 26 (an upright tablet, 834 px): the record card puts the cover beside the title and the facts only from `lg` (above them on a tablet, where they were left a narrow column); the bar's title is 1.5rem below `lg`, so "Scheda del libro" fits; the page's actions sit on the views' row, on the right, when the buttons fit there, and go to a row of their own otherwise (a narrow window, the desk's six pages).
  - Round 27: the page of a report drops "Copia link" and carries "Esporta" (CSV, ODS, with the parameters the report ran with) in its header beside "Stampa", no longer under the grid.
  - Round 28: the record and patron pages put the title, the subtitle and the facts first, the cover or photo under them on phones and tablets and on their left from wide windows; the wait of the app is one veil over the page with a card in its centre ("Caricamento…") after 200 ms, in place of the pill under the top bar, held also while the password is checked.
  - Round 29: an entry of the "Altro" menu answers a tap anywhere on its row; the login page raises no error while it holds the wait; the wait's icon turns more slowly and every endless animation runs once under reduced motion; the About page without the development disclosure (kept in the READMEs and on the site's home).
  - Round 30: grid rows that open something show the pointer and a light tint; Back to a list finds its search and filters as they were left (catalogue, patrons, open loans).
  - Round 31: the public demo's library is called "Demo".
  - Round 32: the card designer puts a box's border and fill on a row each; dialog footers wrap their buttons on a phone; the demo data has loans and returns made this morning, so the dashboard is not empty when the demo opens.
  - Round 33: the checkout desk in one field and two steps (the card or a part of the name, then the books; a patron at the loan limit gets a dialog in the middle of the page, never a passing toast; the renewal button reads "Rinnova"); the patron searches find a part of the name anywhere, from three characters; code fields open the keyboard with letters (no numeric keyboard, no keyboard button); the overdue notices and the other slips draw their margin on every page, so the browser always prints without margins as for labels; on a phone the window shrinks above the keyboard, the bottom bar steps aside while the keyboard is open and a dialog taller than what is left scrolls; Aspetto e lingua in the order name, logo, language, area style, colour set, dashboard, the colour set in a card with its own button; a colour set tried and not saved (refused in the public demo, or the page left) no longer stays on the page.
  - Round 34: About without description, maintainer, site, the note on the generated list and the "Ruolo" column; the idle timeout of the connections is 120 s.
  - Round 35: the quick actions of the dashboard named as the tab or button they open (Prestiti, Restituzioni…), with the same i18n key.
  - Round 36: the checkout desk starts over from its own tab and the limit notice has its "Fine"; data loading show the spinner with "Caricamento…" instead of a line of text.
  - Round 37: the print lists' area is named **Stampe** again (menu, page, the dashboard's quick action), with the printer icon. The bulk change of copies leaves Stampe for **Catalogo → Liste** (`/catalog/lists`, the tab before Inventario): the same lists of copies, printed only from Stampe and changed only from the catalogue (`ListIndex` and `ListDetail` with a `purpose`). The texts of the interface take a plainer register: instructions in the infinitive ("Leggere la tessera"), states described impersonally, no second or first person, no "Benvenuto" (the owner's choices on a page of fifty texts, the same rule for the rest).
  - Round 38: the top bar loses the catalogue's search box (each area searches in its own page) and gains the **help icon** (9.5b begun: `#lib/ui/help-links.ts`, the manual of the area on `docs.biblioviva.org` in the installation's version and language, `latest` for a build that is not a release). **One wait** in the whole app: `Loading` is the large turning icon with "Caricamento…", centred across and down the page (`md` in a box or a dialog), and the wait overlay shows the same over the page's part of the window only, the menu and the bars left in sight (the whole window on the login). The checkout desk: the field only as wide as a code or a name needs, today's loans and returns in two boxes side by side under it; on a phone no box runs past the right edge any more (a grid without columns of its own has one column as wide as the page, `app.css`; fixed test first). The catalogue is for `CATALOG_READERS` (`loans`, `catalog`, `catalog.import`, `reports`): the cards' account no longer sees it nor the lists of books. Catalogo → Liste is gone, and with it the bulk change of the copies of a list: the lists of Stampe only print (the copies change in bulk from the catalogue's selection), with "Nuova lista utenti" and "Nuova lista libri" by permission, the kind filter only for an account that sees both kinds, no "Duplica", and under the lists the classes, each with "Stampa tessere" (`?group=`); the census offers its patron lists before the classes. The search hints say what to search by, without the minimum of letters or how the search works.
  - Depends on: 9.11

- [x] **9.14 Series, and the most complete record first** (owner request, Q84, Q85)
  - Tasks: (a) **series** — `biblio.series` (text) and `biblio.series_number` (text: `3`, `3.5`, `II`), both optional, in the single regenerated migration (Q82): record form (a "Serie" field with suggestions from the series already in the catalogue, and "Numero"), record page ("Harry Potter · 3", a link that searches the series), catalogue search (FTS column `series`) and a "Serie" column in the catalogue grid, sorting by series then number (numeric when the number is numeric), catalogue CSV export and import (`serie`, `numero_serie`, optional columns), Koha import unchanged (the school's Koha has no series), the data-part archives and restore carry the columns, the print templates get `{{series}}` and `{{seriesNumber}}`. Metadata fills them only from a real series: the UNIMARC `461` set of SBN (`$a` title, `$v` volume: "Il Signore degli anelli ; 2"); the `225`/`410` of SBN hold the publisher's *collana* (e.g. "Il battello a vapore. Serie azzurra ; 45") and are ignored by the owner's choice (Q84), and so are Open Library's edition `series` (mostly the collana too, "Puffin books") and Google Books' `seriesInfo` (an id without a name); the catalogue CSV import splits "Harry Potter ; 3" when there is no number column (`#lib/shared/series.ts`). (b) **record choice** — `z3950.maxRecordsIsbn` 5 → 20 (one ISBN has a record per reprint on SBN: 9788884510495 has 7, 2001–2008); every candidate gets a completeness score (`#lib/server/metadata/score.ts`: title, author, publisher, place, year, physical description, Dewey, subjects, ISBN, with an empty or malformed field costing its points) and the candidates are ordered by it, ties to the most recent year; an **ISBN** lookup opens the form at once with the best one and says "Scheda più completa tra N" with "Altre schede" back to the list; a **title/author** search keeps the list, ordered by completeness (Q85).
  - Acceptance: unit tests for the score, the ordering and the 461 series mapping (and for 225/410 left out); service tests for series in create/update/search/export/import; e2e: fast add with the mock provider opens the form with the most complete of several records, "Altre schede" shows them all; a series typed on one record is suggested on the next and the record page shows it; `bun run ci` green.
  - Depends on: 9.13

- [x] **9.15 Wishlist** (owner request, Q88)
  - Tasks: a very simple list of books the library would like to have. Table `wish` (`title`, `author`, `series`, `series_number`, `note`, `patron_id` → the patron who asked, nullable, set to NULL when the patron is removed/anonymized, `requests` ≥ 1, `created_at`/`updated_at`, `created_by`), in the single regenerated migration (Q82), in `docs/database.md`, in the `catalog` data part of backups/restores (with its staff column), audit rows without personal data. Service `#lib/server/services/wishlist.ts` (list with search/sort, create — at least one of title, author, series; an exact duplicate (same normalised title, author, series) adds a request instead of a second row —, update, add a request, delete, fulfil, `similar` = the matching catalogue records (with availability) and wishes). Page `/wishlist` for accounts with `loans` or `catalog`: a tab of the circulation desk area (and of the catalogue area for accounts without `loans`); an add form (title, author, series with the catalogue's suggestions, number, note, "Chi l'ha chiesto" through the desk patron picker — only for accounts that see patrons), the "already in the catalogue / already wished" warning under the form while typing, the grid (title, author, series · n, requests, requester — only with `loans`/`patrons` —, note, date) with search and sort, row click to edit, selection actions "+1 richiesta", "Cataloga" (with `catalog`: opens "Nuovo libro" with title, author, series and number prefilled, the wish removed when the record is saved) and "Elimina", CSV/ODS export without the requester. `docs/navigation.md` updated.
  - Acceptance: unit tests for the service (validation, duplicate → request, similar, anonymization clears the requester, fulfil); e2e: add from the desk tabs with the catalogue warning, +1, edit, "Cataloga" through fast add removes the wish, a catalogue-only account reaches it from the catalogue tabs without the requester column; `bun run ci` green.
  - Depends on: 9.14

- [x] **9.11 Navigation map** (owner request) — `docs/navigation.md`: the tree of every page of the app as a Mermaid diagram (renders on GitHub and in VS Code), grouped as the navigation shows them (sidebar and bottom bar areas, sub-pages, dialogs that act as steps), with the permission each page needs, the public pages and the print pages that open in a new tab; below it the main user paths as Mermaid flowcharts (desk loan and return, cataloguing by ISBN, new patron with photo and card, labels to print, stocktaking, class upgrade, first run, backup and restore), so changes to the navigation can be studied before they are made. Kept in sync by a test that fails when a page route is missing from the map or the map names a route that no longer exists. Acceptance: the diagram renders (GitHub Mermaid syntax), the sync test passes, and the owner can read every route and who can open it.
  - Depends on: 9.9

- [x] **9.16 A colour for every area in the top bar** (owner request, design chosen from the proposals page: hybrid colours, three styles; carried out **after Phase 12**) — the operator must see at once which area they are in: the top bar takes a colour of its own for each area of the navigation (Circolazione, Catalogo, Utenti, Stampe, Report, Amministrazione; the area of a page is the `NAV_ITEMS` entry its path belongs to, `isCurrent`), clearly distinct from one area to the next and **in tune with the chosen colour set without losing the difference**. **Colours (hybrid, owner choice):** every area has a **fixed hue**, the same in every colour set, so the colour of an area is learnt once — Prestiti indigo (OKLCH hue 270), Catalogo yellow (105, lightness +0.06), Utenti jade green (175, lightness +0.03; both moved towards yellow and green at the owner's request), Stampe raspberry (0, lightness −0.07), Report violet (320, lightness +0.035), Amministrazione anthracite (hue 255, chroma 0.03, lightness −0.14) —, while the **chroma and lightness follow the set**: chroma = the set's primary chroma × 0.9 within 0.10…0.17, plus half of the set's lightness shift (vivid sets give vivid bands, the soft and grey sets gentler ones, never below the floor). The hues and offsets were chosen by maximising the smallest perceptual distance between the areas and from the status colours (red 30, amber 78, green 150): measured on the 15 sets, the closest two areas of a set stay at an OKLab distance of 0.09–0.15 and no area comes near an error, warning or success colour; a unit test keeps both bounds (≥ 0.08 between areas, ≥ 0.07 from the status colours) for every set. The **dashboard stays neutral** (no area colour: the set's own look, its primary only on the page icon), which also avoids it matching Prestiti in the default Oceano set. The area tones are generated with the theme (`#lib/shared/theme-palette.ts`, `bun run themes:generate`) as CSS tokens (`--bv-area-<area>-*`: tint, strong, deep) and applied through a `data-area` attribute on the shell. **Three styles, chosen in the configuration** (`ui.areaStyle`: `tinted` default, `filled`, `accents`, or `none` for the neutral bar of today without area colours; owner: the three styles and the "no colour" option as one setting, replacing the on/off switch planned before): **tinted** — a light tint of the area as the bar background with a strong band of the area's colour along its bottom edge; **filled** — the whole bar in the area's deep shade with white text; **accents** — the bar neutral as today with a band of the area's colour along its left edge. In every style the page icon is filled with the area's colour and the sidebar's current item (and the phone's bottom bar) match it; white on the area colour keeps at least 3:1 (icons) and the white text of the filled bar 4.5:1. Colour is never the only cue (§3.18): the area's icon and name stay in the bar (the proposals page shows two areas can come close for colour-blind viewers). `ui.areaStyle` is edited on the Appearance page with a live preview of the three styles, is in the coverage map and the configuration archive; the colour swatches of the Appearance page and of the wizard preview the area colours of each set.
  - Acceptance: unit tests on the generated tokens for all fifteen sets: text and icons on every area background reach WCAG AA (4.5:1), every pair of areas within a set differs by a clear minimum distance in OKLab (ΔE threshold fixed in the test), every area colour keeps a minimum hue distance from the status tones; the committed theme files match the generator; e2e: each area shows its `data-area` and its band colour, the dashboard none, and each of the three styles chosen on the Appearance page changes the bar, `none` removes the area colours; visual snapshots of the bar in the three styles and in two sets (one vivid, one grey); axe on the main pages of every area.
  - Depends on: Phase 12, 2.3a, 11.13

- [x] **9.17 Public demo behind a Cloudflare Tunnel, reset every day** (owner request, Q111, Q112, Q118, Q119, Q121, ADR-028, ADR-035; not required for 0.9.0, linked from the presentation site 9.7) — a public instance anyone can try with the synthetic demo data, never the school's installation (which stays on the tailnet, Q21, Q111).
  - Context: a tunnel (`cloudflared`) reaches Cloudflare from inside the host, so no port is opened on the router and the browser gets HTTPS (the camera flows work); Cloudflare ends TLS, so it sees the traffic in clear, which is acceptable only because every datum of the demo is synthetic. Every visitor shares the same data and the same accounts, so the demo must not let one visitor break it for the others.
  - Tasks:
    - **Host: an Oracle Cloud Always Free virtual machine** (Q119): one `VM.Standard.A1.Flex` (Arm, within the Always Free allowance of 2 OCPU and 12 GB, a 50 GB boot volume) with Ubuntu Server and Docker, created in the home region of the account; no port opened in the VCN's security list or the host firewall except SSH from the administrator's address (the tunnel connects out). The account is upgraded to pay-as-you-go while staying inside the Always Free resources, with a budget alert at 1 €, so the instance is not reclaimed for being idle (an Always Free tenancy reclaims a machine whose CPU, network and memory stay under 20 % for a week) [VERIFY with Oracle's documentation when the demo is set up]; the multi-arch image of 9.6 runs on it as on a Raspberry Pi. When no A1 capacity is available, the host is a `VM.Standard.E2.1.Micro` (AMD, 1 GB, also Always Free) with a 2 GB swap file. The instance has an ephemeral public IPv4 address (free; without one it would need a NAT gateway, which is not free, to reach `ghcr.io` and Cloudflare). The app keeps the `small` profile and the container is limited to 512 MB and 1 CPU, as on a Raspberry Pi (`DEMO_MEM_LIMIT`, `DEMO_CPUS` in `.env`), so the demo behaves like a school's usual host and fits either shape.
    - `docker/compose.demo.yml`: the app container and a `cloudflared` sidecar (`cloudflare/cloudflared:<exact tag>`, a named tunnel whose token comes from `.env` as `TUNNEL_TOKEN`, ingress to the app's port, `demo.biblioviva.org` on the domain managed by Cloudflare); the app runs with `PROTOCOL_HEADER=x-forwarded-proto`, the client address from `ADDRESS_HEADER=cf-connecting-ip` (otherwise the login limiter of §3.5 sees every visitor as the tunnel and five wrong passwords lock everyone out) and the host from the `Host` header, which cloudflared keeps (`HOST_HEADER=host`); `BODY_SIZE_LIMIT=4M`, `mem_limit`, `cpus`, `restart: unless-stopped` and a health check on `/healthz`; `TUNNEL_TOKEN`, `DEMO_RESET_AT`, `DEMO_NOTES_PER_DAY`, `DEMO_MEM_LIMIT` and `DEMO_CPUS` in `docker/.env.example`; the host holds only this file and its `.env`, never the repository.
    - **Daily reset inside the container** (`DEMO_RESET_AT`, default `04:00` in `library.timezone`, Q112, Q119), so it works the same on any host with no timer of its own: with `DEMO_PUBLIC=1` the server **builds the demo at every start, before it opens the database or reads the configuration** (`#lib/server/demo/build.ts`: both volumes emptied, then the wizard's choices of Q101 with the default preset in Italian, the demo data of 9.12 and 12.8 seeded with the library's today so the loans stay current, the demo class picture of Q109, the generic library logo `demo/library-logo.png`, a copy of `docs/reference/demo/library-logo.png`; a few seconds); a folder that holds files without the demo's marker `.biblioviva-public-demo` is refused and the server stops, so the flag set by mistake on a school's volume never empties it. At the reset time the server exits, so `restart: unless-stopped` starts it again on a fresh demo (a few seconds of "service restarting" for whoever is on the page then). The first-run wizard never shows; the scheduled backups do not run.
    - **Demo mode** (`DEMO_PUBLIC=1` in `src/env.ts`, distinct from `DEMO`, which only pre-ticks the wizard's demo data): no band on the app's pages (the login page says it all, owner review); the usual login card on `/login`, with a box under it (i18n keys `common.demoPublic.*` in both locales): what BiblioViva is, what the demo holds (the counts of the demo data, made-up names and photos, the nightly reset, the configuration not saved), each account with its area's icon and colour and what it is for, and the one password `biblioviva`, typed in the form like anywhere else; `bun run demo` starts it locally on folders of its own (`local/demo/`, port 5174); `X-Robots-Tag: noindex` and a `robots.txt` that disallows everything; every staff session expires at the reset; the menu and Informazioni show as version the time of the build, `yyyy.mm.dd.hhmm` on the library's clock (the demo follows the main branch; archives and `/healthz` keep the release number); Amministrazione does not offer "Svuota dati dimostrativi".
    - **Blocked in demo mode** (one guard, `assertNotDemo(feature)` in `#lib/server/demo/public.ts`, checked by the services; the refusal reaches the browser as a notification in the style of Appendix I that says what is off in the demo and why, answered as `403` (never a `500`; a print sheet or a download opened in a tab of its own gets a small page with the same words and a link back to the app, `#lib/server/demo/refusal.ts`); the lists of Q112 and Q118): changing staff passwords and accounts; importing a configuration archive, restoring a backup and the manual backups (the class upgrade keeps its backup, one copy at a time, so visitors cannot fill the disk); "Svuota dati dimostrativi"; class pictures other than the shipped demo picture (the other pictures are replaced, below) and files to import beyond a size cap; downloading an archive or a backup (Esporta tutto, the chosen parts, a stored backup, the configuration archive: the buttons say so instead); sheets of labels or cards over 3 sheets of paper (`DEMO_PRINT_MAX_SHEETS`, refused before rendering: a sheet gives the turn to other requests while it is rendered, but a sheet of every copy would still take seconds of the demo's one CPU and megabytes of its memory from every visitor); the visitor's address stays in memory for the limits and is never written in the sessions or the audit log; the metadata and cover lookups run on `METADATA_PROVIDER=mock` (no outbound calls, so the demo is never a public proxy to OPAC SBN or the cover providers).
    - **Administration visible, saves blocked** (Q118): every page of Amministrazione opens and can be tried — the configuration sections, the classification editor, the template designer and code view, the report editor with its preview, the classes, the calendar — but every write of `CONFIG_DIR` (a section, the taxonomy, a template folder or asset, a stock, a report definition, the logo, the theme, a language pack) is refused by the guard of the configuration writes (`applyConfigChange`, through which every writer of the history goes, one check) and a "Salva" is answered by the notification that saving is off in the demo. Changes to the library's data (patrons, books, loans, classes of the database, print lists, inventory) stay allowed and are shared by every visitor until the reset (Q118).
    - **Reports in SQL off** (Q118): with no way to interrupt a statement (9.20), an SQL report that never ends would freeze the server for everyone, so in demo mode an SQL definition is never saved, uploaded or previewed; the SQL tab shows the compiled SQL of a guided report read-only, and the guided reports run as usual (their pieces are bounded).
    - **What a visitor sends is replaced by an example** (Q121, ADR-035): every flow can be tried to the end, but the server never keeps the content a visitor sends. One place in the services, on the model of `assertNotDemo`: `demoText(kind, sent, stored)`, `demoPatron`, `demoBiblio`, `demoItem` and `demoPicture()` in `#lib/server/demo/content.ts`, so it holds for a direct call of a remote function too; outside the demo they return what was sent. A value equal to the stored one is not the visitor's and stays (editing a copy of a seeded book keeps its title).
      - Pictures (patron photos, covers taken or uploaded, the photos of the ZIP import, the pictograms of the classification): the bytes received are dropped and the demo's placeholder is stored, with the date and time of the save drawn on it (a bitmap font of the module, no new library). A provider's cover sent by the browser is fetched again on the server; class pictures stay the shipped one only.
      - Staff notes: the text becomes "DEMO – segnalazione del <data e ora>"; colour and "In evidenza" stay as chosen; at most `DEMO_NOTES_PER_DAY` new notes per address and day.
      - Patrons: first name and surname from the generator of fake names of the demo data; email and external id emptied; a note or a desk note "Nota demo del <data e ora>".
      - Records: the title "Libro demo del <data e ora>", the author "AA. VV." and the publisher "s.n." (the special values of `catalog.*`), the other free texts emptied; a value of the mock provider's records (`MOCK_RECORDS`) is kept, so "Nuovo libro" from a lookup stores the provider's data. Copies: the call number generated from the configured format, the volume emptied, a note "Nota demo del …".
      - Classes and teachers groups, print lists, inventories (name, notes, shelf outside the shelves of the catalogue), wishes (title, author "AA. VV.", note) and the reasons of a forced loan, a lost copy or a change of status: "Classe demo del …", "Lista demo del …", "Inventario demo del …", "Desiderata demo del …", "Motivo demo del …"; a section of one or two letters or digits stays (the classes "A", "B" of "1 A"…"5 D").
      - CSV imports of students, teachers and the catalogue accept only the demo's example file, generated with the demo (`DATA_DIR/demo/imports/`, valid against its classes and classification) and recognised by its SHA-256; in the demo the template download of each import gives that file. The loans import, made of card numbers, barcodes and dates only, stays free. A stored upload is named after the example.
      - Free: codes from closed lists (item types, classification, levels, classes), dates, numbers (year, number in the series), barcodes and card numbers validated by the format table, ISBN, ISSN, EAN, Dewey numbers of their shape.
      - The visitor is told: the login box says "Nella demo il testo e le foto vengono sostituiti da un esempio", and a save that replaced something answers with the header `X-BiblioViva-Demo-Replaced`, which the browser turns into the same notification.
    - Limits for a public host: a per-address request limit on writes (60 a minute) and on the heavy downloads (exports, archives, print sheets: 20 a minute; `429` with `Retry-After` over it, `#lib/server/demo/limits.ts`), on top of the login limiter, the row caps unchanged, and the image and `yaz` concurrency of the `small` profile; Cloudflare's own protection in front. `compose.demo.yml` sets `mem_limit` and `cpus` for the app, `restart: unless-stopped` and a health check on `/healthz`, so a stuck server comes back on its own. The e2e run through the tunnel includes a few visitors at once (two phones and a desktop) to check that the Pi stays responsive.
    - `docs/demo.md` (English, technical): creating the Oracle Cloud account and the Always Free instance (Arm, or the 1 GB AMD shape with swap), its public address, the pay-as-you-go upgrade with the budget alert, the security list and SSH (links to Oracle's official pages); Docker on Ubuntu (link to Docker's official page); the domain on Cloudflare and creating the tunnel in Cloudflare's dashboard (links to the official pages); starting the stack; updating the demo to a new release; what to check when Oracle changes the Always Free allowance.
  - Acceptance: unit tests of the guard (every blocked feature refused in the service with `DEMO_PUBLIC=1`, allowed without; every configuration writer refused; an SQL report refused, a guided one previewed; the notes limit per address), of the next reset time across a DST change, of the address taken from `cf-connecting-ip`, of the per-address limits; the demo built in empty folders as the wizard would, built again over a visitor's changes with the same data, a folder without the marker refused untouched; unit tests of the replacement (every kind, a value unchanged kept, the mock provider's values kept, nothing changed outside the demo, the placeholder decoded with its text, every service of the list storing the example), of the example files (generated valid against the demo, any other file refused); e2e with `DEMO_PUBLIC=1`: the reset time and the credentials on `/login`, no band on the app's pages, a patron saved under a fake name with the notification, a note stored as the demo's text, a photo stored as the placeholder, an own CSV refused and the example file imported, a record from the mock lookup kept, `/setup` absent, the administration pages open with "Salva" refused and its notification, an SQL report refused, a note made and seen by a second visitor (another address) and the notes limit per address, `noindex` and `robots.txt`; a server started on a school's folder stops without touching it, and the reset time makes the process exit cleanly (unit test with a fake clock, e2e with a server of its own, then the restart in the compose stack on the host); `compose.demo.yml` validated with `docker compose config` and run once on the Oracle instance through a real tunnel (login, checkout, census with the demo picture from a phone on mobile data, a reset seen happen); `bun run ci` green.
  - Depends on: 8.4, 8.8, 9.12, 12.8, Q109; links: 9.7

- [x] **9.18 Segnalazioni: staff notes like post-its** (owner request, Q113, ADR-029; required for 0.9.0)
  - Context: the staff need a place to leave short messages to one another and to the administrator ("lo scanner del banco non legge", "manca il toner", "copia trovata rovinata sullo scaffale"), and the administrator a place for notices everyone sees on opening the app. A note is a post-it: written once, read by everyone, taken down by the administrator.
  - Tasks:
    - Table `note` (`id`, `body` 1–500 characters with its line breaks, `color` one of `yellow` (default), `pink`, `green`, `blue`, `orange`, `pinned` boolean, `created_by` → `staff_user`, `created_at`, `archived_at` and `archived_by` → `staff_user`, both null while the note is open; a check keeps an archived note unpinned), in the single regenerated migration (Q82) and in `docs/database.md`; a new data part **`notes`** of backups, restores and exports (11.12) with its staff columns; audit rows `note.create`, `note.pin`, `note.unpin`, `note.archive`, `note.restore`, `note.delete` with the note's id only, never its text.
    - Service `#lib/server/services/notes.ts`: the open notes (pinned first, then the newest), the archived ones (the most recently archived first, 48 at a time), create (every account; `pinned` only with `admin`), pin and unpin, archive (unpins) and restore (back among the open notes, not pinned), delete for good (archived notes only), the pinned notes for the home pages and the count of open notes. **Nobody edits a note** (owner, Q113): a wrong one is archived and written again.
    - Remote functions `#lib/remote/notes.remote.ts`: listing and creating need a staff session only (`requireUser()`); pin, unpin, archive, restore and delete need `admin`; a `pinned` note sent by an account without `admin` is refused.
    - Navigation: the area **Segnalazioni** (`/notes`, Lucide `sticky-note`, one icon for the concept in `#lib/ui/icons.ts`) between Stampe and Report, shown to every account (no permission); the seventh area of §3.18; on phones under "Altro". Its top-bar colour (9.16): **petrol blue**, fixed hue 210 with lightness −0.06, chosen with the same search as the other areas (across the 15 sets the nearest area stays at OKLab 0.10 and the nearest status colour at 0.14; white text and icons keep their contrast), covered by the 9.16 unit test and the area colours reference page.
    - Page `/notes`: `PageHeader` with "Nuova segnalazione" (primary); `AreaTabs` **Aperte** / **Archiviate** (the archive is readable by everyone); the notes as **post-it tiles** in a responsive grid (one column on phones, up to four on a wide desktop): the note's colour as background, a folded corner, a slight alternating tilt with no hover effect (owner review), the text with its line breaks (long text clamped, "Mostra tutto" opens it), the account's display name and the date and time at the bottom; pinned notes first with a pin icon and "In evidenza" (icon and text, colour never the only cue, §3.18). Administrator actions on each tile: "Metti in evidenza" / "Togli dall'evidenza", "Archivia"; in the archive, who archived it and when, "Ripristina" and "Elimina" (with a confirmation dialog). The new-note dialog: a text area with a character counter, the five colours as named swatches (a radio group), "In evidenza sulla dashboard" for administrators only, and the hint "Le segnalazioni le leggono tutti gli account: non scrivere dati personali degli alunni." `EmptyState` when there are none. The post-it colours are fixed light tints, the same in every colour set, with text contrast ≥ 4.5:1.
    - Home pages: the open pinned notes appear **at the top of the dashboard** (before the quick actions) as post-its under the heading "Segnalazioni" with the pin icon, without the "In evidenza" mark (every note there is pinned; owner review), always (no dashboard switch: the administrator decides by pinning), and at the top of the checkout desk for the accounts that open on the desk instead of the dashboard (`loans` only, 4.9) as a compact strip. Accounts with `admin` get a dashboard tile "Segnalazioni aperte" (the count, a link to `/notes`).
    - Seed: a few synthetic notes (one pinned) in the demo data (9.12), so the demo and the tests have content; the public demo (9.17) keeps notes writable, the daily reset clears them.
    - i18n `notes.json` in both languages (Italian "Segnalazioni", English "Notes"); `docs/navigation.md` (tree, route index, user paths), `docs/database.md`; the note tile in `/dev/ui`.
  - Acceptance: unit tests for the service (empty and too long text, unknown colour, `pinned` refused without `admin`, archive unpins, restore, delete only archived notes, order of the lists, audit rows without the text) and for the data part (round trip alone); the 9.16 colour tests with the new area; e2e: an operator account writes a note with a colour and sees it with no administrator action, and the remote functions refuse them; the administrator pins a note → it is at the top of the dashboard and, for the `prestiti` account, at the top of the desk; unpin and archive → gone from both, listed under Archiviate; restore; delete; on the phone viewport; axe clean; `bun run ci` green.
  - Depends on: 9.16

- [x] **9.19 Imports: English columns, templates with the chosen columns, students and teachers apart** (owner request, Q115; required for 0.9.0, carried out before 9.3 and the manuals of 9.5)
  - Context: the column names of a file are code, and code is English; the operator chooses which columns a file carries, and the template is generated with those only. What is required depends on the kind of import, and a key that is left out is generated or replaced by another way of matching, which the wizard says.
  - Tasks:
    - **Column catalogue** `#lib/shared/import-columns.ts`: for each import (students, teachers, catalogue, loans) the columns with their English header (`snake_case`, the only accepted spelling, compared without case and with spaces or hyphens read as `_`), their group (**required**, **key**, **optional**), the i18n label and hint, and for a key what happens when it is missing. A header cell outside the catalogue is an ignored column, never an alias: the Italian and Koha alias tables go, and the Koha queries in `docs/import/` output the English names. A file without a header is mapped by hand, except the student shapes `first_name;last_name;level;section` (4 columns) and `first_name;last_name;class` (3 columns) and the teacher shape `first_name;last_name` (2 columns), recognised by their count as today.
    - **Students** (`/admin/imports/students`, `patrons.import`): required `first_name`, `last_name` and the class, either **one column** `class` (`3A`, `3 A`, `3ª A`: matched against the labels of the existing classes, built from the `class_label` template of each group and level, ignoring case, spaces and the ordinal mark) or **two columns** `level` + `section` (as today: a level code, label or name, and the name of a group that hosts it); keys `card_number` (missing → generated), `external_id` (missing → students are matched by name and class); optional `email`. Modes "Aggiungi e aggiorna" and "Sincronizza studenti" as today.
    - **Teachers** (`/admin/imports/teachers`, `patrons.import`, a page of its own): required `first_name`, `last_name`; keys as for students; optional `email`, `group` (a teachers group; missing → the default teachers group). Modes "Aggiungi e aggiorna" and "Sincronizza docenti" (missing teachers offered for removal with the `anonymize` permission, as for students). No `patron_type` column: the page decides it.
    - **Catalogue** (`/admin/imports/catalog`): required `title`, `author`, `publisher` (an empty cell is an error unless "usa i valori speciali" is ticked, as today); optional `classification` (a genre or class code; the kind follows from it, so the separate `kind`, `genre_code` and `class_code` columns go, and the configuration check refuses a code that is both a genre and a class; missing or empty → the title goes to the list of books to classify of 9.21, and the preview counts them); keys `biblio_key` (missing → copies grouped by ISBN, else one title per row) and `barcode` (missing → generated in the current format, labels offered for printing); optional the other fields of §4.
    - **Loans** (`/admin/imports/loans`): required `card_number` and `barcode` (they name a patron and a copy that exist, nothing can be generated); optional `issued_on` (missing → today) and `due_on` (missing → computed as at the desk from the loan rules and the calendar). A copy of a book still to classify is accepted with a warning (the loan already exists on the shelf of the old system; only the desk refuses it, 9.21).
    - **Template generator**: on every import page a "Scarica modello" card lists the columns by group, the required ones ticked and locked, every key with its consequence when left out ("le tessere saranno generate"), the class choice for students (one column or two); the choice is remembered by the browser. `…/template.csv?columns=…` (validated against the catalogue) returns the header only (no sample rows that could be imported by mistake), `;`, BOM, `students-template.csv`, `teachers-template.csv`, `catalog-template.csv`, `loans-template.csv`.
    - **Mapping and preview**: `ColumnMapper` shows the columns of the import with their group; the mapping is complete when every required column (or the class alternative) is mapped, and the message names the missing ones. A missing key is announced at the mapping step and counted in the preview ("38 tessere saranno generate", "120 codici copia saranno generati: etichette da stampare", "nessuna chiave titolo: le copie sono raggruppate per ISBN").
    - **Fixes, test first**: an empty `card_number` cell of a matched patron keeps the card (it cleared it); the "mapping incomplete" message is per import; the "file too large" message gives the limit of the import; an unknown class lists the valid classes of that level (or all of them for the one-column form); `docs/import/README.md` describes the classes of Phase 12 (not `maxClassYear` and `library.sections`); the admin guides lead to Amministrazione → Importazioni (not "Utenti → Importa da CSV").
    - **Exports in the formats of the imports** (7.3) follow, so an exported file goes back in unchanged: `students` and `teachers` files instead of one patrons file (`level` + `section` for the students, `group` for the teachers), the catalogue with `classification` instead of `kind`, `genre_code` and `class_code`, the open loans as `card_number;barcode;issued_on;due_on`, and the loan history with English headers too.
    - Docs: `docs/import/README.md` and the samples with English headers, the Koha queries, the admin guides, `docs/navigation.md` (the two patron pages and the hub), Q97.
  - Acceptance: unit tests for the catalogue (unknown header ignored, no alias accepted, required sets, generated template headers for every choice, invalid `columns` refused), the one-column class (labels with and without spaces, ordinal mark, pluriclasse, unknown class with the list), teachers (group given, missing, unknown), loans without dates (today, due date from the rules), the empty card cell, the per-import messages, the counted notices; e2e: generate a student template with one class column and import it, a teacher import, a catalogue file without `barcode` and `biblio_key` (notices, labels offered), loans without `due_on`, the template download for each import; `bun run ci` green.
  - Depends on: 9.13, 9.21

- [x] **9.20 Reports: guided editor, pivot tables, built-ins reviewed** (owner request, Q116; required for 0.9.0, carried out after 9.19 and before 9.3 and the manuals of 9.5)
  - Context: an administrator must be able to change a report or define a new one without writing SQL, including a table with rows and columns and their totals, such as loans of the period by class year (rows) and section (columns); the built-in reports follow the principle of the templates: they can be copied and changed, and new ones added.
  - Tasks:
    - **Pivot tables** in the engine: a definition may carry `pivot` (`rows`: one or more column keys, `columns`: one key, `value`: one key, optional `columnOrder` key, `totals`: `none` | `rows` | `columns` | `both`); the SQL returns long rows, the engine builds the columns from the values found (ordered by `columnOrder`, then by value), fills missing cells with 0 and adds the totals; a row without a value for the column dimension (teachers in a class year × section table: they have no section) counts in the row total only. Grid, print view, CSV/ODS export and chart (stacked bars, one series per column value) show the pivoted table.
    - **Guided definitions**: instead of `sql`, a definition may carry `query`: `source` (`loans` from the class snapshots of the loan, `items`, `patrons` from the live data), `filters` (each fixed or asked at run time, which makes it a parameter: period, school year, patron type, stage, level, group, item type, classification kind, reading level, item status), `rows` and an optional `columns` dimension (class year, section, class, stage, patron type, month, weekday, school year, genre or class, reading level, item type, item status, decade of publication, acquisition year), one `measure` (loans, distinct readers, titles, copies, patrons, average loan days), `chart`. Teachers are one row "Docenti" of the class-year dimension and have no section; books still to classify (9.21) are one value "Da classificare" of the classification dimension. The SQL is generated on the server from a fixed catalogue of dimensions and measures (`#lib/server/reports/builder/`) and goes through the same checks and the read-only connection.
    - **Editor** `/admin/config/reports/<id>` (`admin`): tabs **Guidata** and **SQL** over the same file; a live preview runs the draft (200 rows); a guided report shows its generated SQL read-only, and "Modifica come SQL" turns it into an SQL report after a confirmation (never the other way); the SQL tab edits titles in every language, category, parameters, columns, chart, pivot and the SQL, with the validation messages next to the field. Saving validates, then tries the report on the read-only connection — compiled and run with its defaults (a sample for a required parameter without one) — and writes one configuration change (history, archive) only when SQLite accepts it; an error is shown with SQLite's message and nothing is saved, and a JSON part that does not parse blocks the save.
    - **Library** `/admin/config/reports`: on a built-in "Modifica" creates the customised copy with the same `id` ("Torna all'originale" removes it), "Duplica" creates a new report from any report, "Nuovo report" starts a guided one; upload and download stay.
    - **Built-ins reviewed**: removed `active-loans` (the open-loans page), `pending-labels` (the dashboard tile and the print basket), `patrons-without-card-or-photo` (the dashboard tiles and the census), `audit-summary` (the activity log page), `renewals-stats`; `loans-by-class-section` becomes the pivot of class year × section with both totals and the "Docenti" row, `patron-counts-by-class-section` the pivot of class year × section of active patrons, `loans-by-genre` becomes `loans-by-classification` (genres and classes); added `reading-index-by-class` (students, readers, share of readers, loans per student, per class), `loans-by-school-year` (by stage), `classification-by-level` (pivot genre or class × class year of the readers), `collection-age` (copies by decade of publication). Built-ins are written in the guided form wherever the builder can express them. The statistics page (6.4) keeps its panels with the new definitions.
    - Engine fixes: `performance.reportTimeoutMs` goes (`bun:sqlite` cannot interrupt a query, and a Worker stopped at the limit leaves its query running: the row cap and the read-only connection stay the limits; an installation that still has the key loads as before, the key is ignored); §3.11, Appendix B, step 6.3 (`loans-by-reading-level`, the code in `src/lib/server/reports/`) and `docs/reports-authoring.md` describe the format of the code (`level`/`stage`/`group` parameters, `doughnut` not `pie`, no `series`, `pivot`, `query`); `docs/navigation.md`.
  - Acceptance: unit tests for the pivot (dynamic columns, order, missing cells, totals, export rows), the builder (every dimension and measure compiles and runs on the seeded primaria and comprensivo, fixed and asked filters, teachers row), the editor service (save, conversion to SQL, refusals), every built-in valid and bilingual on both seeds; e2e: build the report of class year × section with totals in the guided editor, run, print and export it; customise a built-in and return to the original; duplicate; convert to SQL and edit; the statistics page; axe clean; `bun run ci` green.
  - Depends on: 9.19

- [x] **9.21 Books to classify** (owner request, Q117; required for 0.9.0, carried out before 9.19)
  - Context: entering a book and classifying it can happen at two different times (an import without classification, a pile of new books entered at the desk and classified later by the librarian); a book without classification waits in a list until somebody classifies it, and its copies do not circulate meanwhile.
  - Tasks:
    - Data: `biblio.kind` may be null ("da classificare"), with `genre_code`, `class_code` and `reading_level` null too (the check constraint allows the null kind); an index on the unclassified records; `docs/database.md`.
    - Entry: the record form ("Nuovo libro", the edit form) and the fast add offer **"Classifica dopo"**: the record is saved without kind and classification; everything else is validated as usual. The catalogue import leaves a title without `classification` unclassified (9.19).
    - **Da classificare** (`/catalog/to-classify`, permission `catalog`): a third tab of the Catalogo area (Catalogo, Inventario, Da classificare), the unclassified records oldest first (title, author, publisher, ISBN, copies, entered on); **"Inizia a classificare"** opens a flow that proposes them one after another: the record summary (cover, title, author, publisher, series, subjects, notes), the classification choice of the record form (genre or class with their images, the reading level for fiction), the suggested call number, then "Salva e avanti" or "Salta"; at the end, the list again. The record page shows a "Da classificare" badge with a "Classifica" button. Classifying a record (in the flow or the record form) gives its copies without a call number the suggested one.
    - Desk: a copy of an unclassified record is refused at checkout with the new message `item_unclassified` of Appendix I (not forceable), with "Classifica" for an account with `catalog`; check-in, renewal of an existing loan and the inventory work as usual.
    - Printing: the barcode label prints; the spine band and the call number wait for the classification: a pair job prints the barcode label of an unclassified copy with the band's cell left blank, a spine job leaves it out, and the print dialog says how many copies wait for their band; "Segna come stampate" never marks a band that was not printed, and the band of such a copy is not pending until the record is classified, then it is (so the barcode label is not printed twice).
    - Dashboard: a tile "Libri da classificare" (count, opens the tab) in the `tiles` section, shown only when there are some.
    - Catalogue list: a filter "Da classificare"; the classification column reads "Da classificare". Reports and statistics show them as one value "Da classificare" (9.20). i18n in both languages; `docs/navigation.md`.
  - Acceptance: unit tests (save without classification from the form and the fast add, classify later, the null kind refused nowhere else, the checkout refusal, label jobs without the band, the counts); e2e: fast add with "Classifica dopo" → the book in the tab and the dashboard tile → the flow classifies two books and skips one → the desk refuses a copy of the skipped one and lends the others; phone viewport; axe clean; `bun run ci` green.
  - Depends on: 9.13

- [x] **9.22 The patron's email on their page, no phone** (owner request, Q122; required for 0.9.0, carried out before 9.3 and the manuals of 9.5)
  - Context: the email of a student or teacher is the address the school gives them (internal mail, no access from outside); it will carry the notices of 10.2. The phone is not needed.
  - Tasks:
    - Data: `patron.phone` removed from the schema (single regenerated migration, Q82), `docs/database.md`, §4.3; the form's "Contatti" section keeps the email alone, with the hint that it is the school's address of the student or teacher; the Valibot schema, the patron service (tracked fields, detail), the anonymization (it still erases the email), the audit filter of personal keys, the demo replacement (`demoPatron`), the access-request export and the test fixtures follow.
    - Patron page: the email shown in the details when present (a `mailto:` link, `rel="external"`); editing as today.
    - Seed: every synthetic teacher and student gets a school address built from the generated names (`nome.cognome@scuola.example`, lower case, no diacritics or spaces, a number added on a duplicate), without faker calls, so the rest of the synthetic data stays the same; the demo's example import files carry the column `email`.
    - Docs: §3.13, §4.3, Q11, Q121 and step 9.17 (what the demo empties), `docs/demo.md`, the admin guides where the phone appears.
  - Acceptance: unit tests (no phone in the schema, form, imports, exports and demo replacement; the detail carries the email; the seeded addresses are unique and the same at every run; anonymization erases the email); e2e: the patron page shows the email, editing changes it, clearing it removes it; `bun run ci` green.
  - Depends on: 9.19

- [x] **9.23 Original title** (owner request, Q123; required for 0.9.0, carried out before 9.3 and the manuals of 9.5)
  - Context: the same book translated in different editions often carries different titles; the original title ties them together and lets the operator find the book by either.
  - Tasks:
    - Data: `biblio.original_title` (text, nullable, the length cap of the title) in the single regenerated migration (Q82), §4.1, `docs/database.md`; the FTS table gains the column (§4.1), weighted like the title.
    - Record form and fast add: "Titolo originale" under the title, with the hint "Solo se il libro è una traduzione"; the record page shows it in the details; the catalogue grid shows it beside the title, and the grid export has it as a column; the candidate cards of a lookup show it.
    - Metadata: `BiblioDraft.originalTitle` in every provider. SBN UNIMARC: 500$a only when 101$c is present and differs from 101$a (a translation), with $3 and $9 dropped and the sorting markers cleaned; the other providers fill it only from a field that really names the original work; old cache entries read as `null`. The mock provider gives the translated books an original title ("1984" → "Nineteen eighty-four", "Il piccolo principe" → "Le petit prince"). Appendix D gains the 500/101 row.
    - Import and export: the optional column `original_title` in the catalogue import (`#lib/shared/import-columns.ts`, the length cap of the form) and in the catalogue export, so an exported file goes back unchanged; the Koha query in `docs/import/` reads 500$a from the MARCXML when 101$c differs from 101$a.
    - Everywhere a title is used to find a book: the catalogue search (9.24), the wishlist's similar books (the duplicate check of "Nuovo libro" compares ISBNs only).
    - Demo: `demoBiblio` treats it like the subtitle (Q121). Seed: a few translated titles with their original title, deterministic, no faker call.
    - Docs: §4.1, Appendix D, `docs/import/README.md`, `docs/database.md`.
  - Acceptance: unit tests (mapping on the recorded SBN files: "1984" and "Le mille e una notte" give their original title, the English Harry Potter editions none, the Polish one its English title; the import and export round trip; the FTS finds a record by its original title; the demo replacement); e2e: a lookup fills the original title, edit it by hand, find the book by it; `bun run ci` green.
  - Depends on: 9.19

- [x] **9.24 Search that forgives typing mistakes** (owner request, Q124; required for 0.9.0, carried out before 9.3 and the manuals of 9.5)
  - Context: a title or a name typed with a mistake finds nothing today, because every word must be the prefix of a word of the record. The search must find the closest books and patrons, every word counting, and put first those where every word is found.
  - Tasks:
    - **Survey first** (owner): the existing JavaScript components for approximate search (MiniSearch, uFuzzy, Fuse.js, fuzzysort, FlexSearch, Orama, fastest-levenshtein and any other found) compared with our own code over the FTS vocabulary, on the 10 000-record seed: the books found for a set of misspelt queries, time on the server (and the estimate on the `small` profile), memory, size, maintenance and a licence compatible with GPL-3.0-or-later. A library is adopted only if it does clearly better, with its ADR and §2; the outcome is recorded in an ADR either way. SQLite extensions are excluded (`spellfix1` is not in Bun's SQLite, and a native library per architecture goes against §2.8).
    - **Fields**: a book is searched by title, original title (9.23), author's surname, copy barcode and ISBN, and by the other fields of the FTS as today; a patron by first name, last name and card number. Mistakes are forgiven on title, original title, author's surname and the patrons' names; barcodes, ISBN and card numbers match exactly or as a prefix of digits.
    - **Order**: the exact search runs first (every word a prefix, as today). When it finds **fewer than 3** books or patrons, the words of at least 4 letters are corrected (one mistake up to 6 letters, two from 7; shorter words and articles never) and the approximate results follow: first those that contain every word, corrected or not, then those with fewer words, by the number of words found, then closeness, then relevance. Approximate results are marked "Simile" (icon and text) wherever results are listed.
    - **Books** (`#lib/server/services/catalog-search.ts`): the vocabulary of titles, original titles and authors read from the FTS index (`fts5vocab`) and kept in memory, refreshed when the catalogue changes; a whole copy barcode typed in the catalogue's search box opens its record (5.1). Used by the catalogue grid, the top-bar search and the wishlist's similar books; exports carry the exact results only.
    - **Patrons** (`#lib/server/services/patron-search.ts`): the name condition plus the card number (the patrons grid sends digits that today match nothing: fixed test first); the approximate pass reads the normalised names of the active patrons (≤ 1 000) and scores them in memory. Used by the patrons grid, the desk's picker, the census and the quick search.
    - One shared module for normalisation, the bounded edit distance and the word score (with its unit tests), used by both.
    - Budgets (§3.14): catalogue < 50 ms on 10 000 records and patrons < 20 ms on 1 000 in the tests, the approximate pass included.
    - Docs: steps 5.1 and 5.2, `docs/performance.md`.
  - Acceptance: unit tests (misspelt queries: "piccolo principie", "hary poter", "calvno cosmicomice", an original title with a mistake; the threshold of 3; every word before some; short words never corrected; barcode, ISBN and card number; "Rosii" finds Rossi, "de lcua" finds De Luca; the budgets); e2e: a misspelt title in the catalogue grid shows the book marked "Simile", a misspelt surname at the desk finds the patron, a card number in the patrons grid finds them; `bun run ci` green.
  - Depends on: 9.23

- [x] **9.25 Notable dates on the calendar** (owner request, Q125; required for 0.9.0, carried out before 9.3 and the manuals of 9.5)
  - Context: besides the closures, the staff need to mark dates that matter to the library — a reading in a class, the deadlines of the bookmark contest, a meeting with an author — and to see the next ones on opening the app.
  - Tasks:
    - Table `calendar_event` (`id`, `starts_on`, `ends_on` nullable and not before `starts_on`, `title` 1–120 characters, `notes` up to 500 with line breaks, `created_by` and `updated_by` → `staff_user`, timestamps) in the single regenerated migration (Q82), §4.7, `docs/database.md`; a data part of backups, restores and exports (11.12); audit rows `calendar_event.create`, `.update`, `.delete` with the id only, never the text.
    - Service `#lib/server/services/calendar-events.ts` (the dates of a range, the next ones from today in the library's time zone, create, update, delete); remote functions: reading needs a staff session, writing `requireUser('loans')`.
    - Page `/calendar`, readable by every account: the months of the school year as in the read-only calendar of 4.1, with the closures (listed under each month, days in a row closed for one reason on one line, "da … a …") and the notable dates (a coloured underline on the day, the list under each month: date or period, title, note); "Nuova data", and a date opens its dialog to edit or delete it, for accounts with `loans`. The read-only view `/admin/calendar` becomes this page (the administrator keeps "Modifica chiusure" to the configuration editor; the calendar's words move from the `admin` dictionary, loaded only under `/admin`, to `circulation.calendar`). Reached from the dashboard section, from Amministrazione and from a tab "Calendario" of the Prestiti area (shown to the accounts with `loans`).
    - Dashboard section **"Prossime date"** (`DASHBOARD_SECTIONS`, switchable in 11.15, on by default, coverage map): the dates of the next 30 days, at most five, with "Apri il calendario".
    - Demo: title and note replaced with an example (Q121, `#lib/server/demo/content.ts`). Seed (no faker call, relative to the seed's today): "Lettura in classe: «Il piccolo principe»", "Concorso del segnalibro: consegna dei disegni", "Concorso del segnalibro: premiazione", "Giornata mondiale del libro" (23 April), "Incontro con l'autore", and one period of a few days ("Mostra del libro").
    - i18n in both languages; `docs/navigation.md` (trees, route index, user paths); the date list in `/dev/ui`.
  - Acceptance: unit tests (validation: empty or long title, end before start; the next dates in order across a period; writing refused without `loans`; the data part round trip; audit rows without the text; the demo replacement); e2e: an account with `loans` adds a date and a period, edits and deletes one; the dashboard lists the next dates; an account without `loans` reads the calendar and has no "Nuova data"; phone viewport; axe clean; `bun run ci` green.
  - Depends on: 11.15, 4.1

- [x] **9.26 Scan and photo: the two samples of the demo, rectangles turned by any angle** (owner request, Q126; required for 0.9.0, carried out before 9.3 and the manuals of 9.5)
  - Context: on a scan the photos lie flat, so their frames are rectangles that can be turned by any angle but never skewed; on a photo taken at an angle the frames are any quadrilaterals (perspective and rotation). The demo shows the difference with two samples.
  - Tasks:
    - **Scan detection** (`SCAN_DETECTION`, `#lib/vision/frames.ts`): rectangles turned by any angle instead of nearly upright ones only, with the same checks of contrast, fill and size; calibrated on about ten real scans, kept out of the repository (`local/`), with the numbers found recorded in `docs/STATUS.md`; the synthetic scans of the browser tests gain cards turned up to 45°.
    - **Two samples**: the current picture is the sample of a scan (`demo/census/class-cards.jpg`); the sample of a photo (`demo/census/class-cards-photo.jpg`) is made from it by a script (`scripts/make-class-photo.ts`, like `make-cover-fixture.ts`: the picture laid on a table in perspective, with light and shadow), which also writes its ground truth projected from `class-cards.frames.json`; the copies in `docs/reference/demo/` and `tests/fixtures/images/` with their `.frames.json`.
    - **Upload with a kind**: `uploadClassSheet` takes an optional `kind` (default `photo`), so the scan sample opens as "Scansione" and the photo sample as "Foto".
    - **Demo**: "Prova con l'immagine di esempio" becomes two buttons, "Esempio da scanner" and "Esempio da foto", with one line on the difference, on a class or list with a photo missing only; the media route serves either sample; the public demo accepts the bytes of either (two fingerprints).
    - Docs: steps 13.1 and 13.3, Q109, `docs/reference/demo/README.md`, `tests/fixtures/README.md`, `docs/demo.md`.
  - Acceptance: browser tests: the scan sample in scan mode gives 10 of 10 frames, rectangles, each within 2 % of the diagonal of the ground truth; the photo sample in photo mode 10 of 10; the synthetic scans with turned cards ≥ 95 % found and ≤ 2 % false; the real scans measured locally; unit tests: both fingerprints and nothing else accepted, the kind at upload; e2e (demo): each sample opens in its mode with "Foto trovate: 10"; `bun run ci` green.
  - Depends on: 13.3; real sample scans for the calibration

- [x] **9.27 Cards printed on both sides, with a calibration** (owner request, Q127; required for 0.9.0, carried out before 9.3 and the manuals of 9.5)
  - Context: a printer without two-sided printing needs the front and back side by side, folded (as today); a printer that prints both sides can put the back on the other side of the sheet, ten cards per A4 instead of four, provided the backs fall exactly behind the fronts. Printers shift the back by a millimetre or two, so the offset is measured once and stored. The template designer stays as it is: front and back are already separate faces.
  - Tasks:
    - Configuration: `cards.layout` (`side-by-side` default, `duplex`), replacing `cards.unit` (an installation that still has the key loads as before); `cards.duplex` with `flip` (`long-edge` default, `short-edge`) and `backOffsetMm` (`x`, `y`, from −10 to +10 mm, default 0); the duplex grid is as many cards as fit inside the margins with the gaps of `cards.sheet` (2 × 5 on A4 with the defaults), checked by the configuration validation; the cards editor (11.x), the coverage map and the configuration archive.
    - Rendering (`#lib/server/services/cards.ts`): every unit or card placed in mm from the corner of the paper (`@page { margin: 0 }`) in both modes, so the offset applies exactly; in duplex mode the fronts on the odd pages and the backs on the even pages at the mirrored places (long edge: x′ = paper width − x − card width; short edge: y′ = paper height − y − card height), plus `backOffsetMm`; the faces never mirrored or turned, so the photo and the images keep their place on each face; cut lines and crop marks on the fronts only; the last sheet always has its back page; `bleedMm` implemented: in duplex mode the face's background (its root element, copied empty behind it) runs `bleedMm` past the edge, and the designer shows the safe area 2 mm inside the edge as a guide.
    - **Print dialog for cards** (none today): side by side or both sides (default `cards.layout`), the template, and what to choose in the browser's print window ("Fronte-retro, capovolgi sul lato lungo", scale 100 % or "Dimensioni effettive", no margins); every entry point (patrons grid, patron page, print lists, import wizard, single card) opens it.
    - **Calibration** (`/admin/cards/calibration`, `admin`, linked from the cards settings and the dialog): a sample card of 150 × 100 mm centred on A4, printed on both sides with the configured flip: side 1 a large "1", the outline to cut along and "Ritaglia lungo la linea"; side 2 a large "2" and two rulers in mm (−10 … +10, a tick every millimetre, longer and numbered every 5, signs shown), a horizontal one across the place of the left edge and a vertical one across the place of the top edge. The page explains the steps (print both sides at 100 %, cut along the line on side 1, read on side 2 where the cut edge crosses each ruler), takes the two values with a drawing of their meaning, saves `backOffsetMm` (one configuration change, with history), and offers to print the sample again to check that the edges fall on 0.
    - Docs: §3.12, `docs/templates-authoring.md` (the two modes, bleed and safe area), `docs/config-reference.md`, `docs/navigation.md`; the admin guide (calibration steps, Italian and English, for non-technical readers) in the 9.5 sweep.
  - Acceptance: unit tests (geometry of both modes; the backs mirrored for both flips; the offset on the backs only; the bleed; the fit check; the calibration sheet: outline size, rulers at the mirrored places; the configuration with the old `cards.unit`); visual snapshots of a duplex front page and back page and of both calibration pages; the PDF alternates fronts and backs with an even page count; e2e: the dialog prints side by side and on both sides, the calibration saves the offset and the next print moves the backs; `bun run ci` green.
  - Depends on: 11.16

- [x] **9.28 Hardware profiles that work, and a `micro` one** (owner request; required for 0.9.0)
  - Context: the profile chose only the three SQLite settings; `imageConcurrency`, `yazConcurrency`, the profile's `argon2MemoryMb`, `backupCompress` and `smol` were declared and never read. The owner wants a fourth, smaller host: one slow core and 512 MB of RAM.
  - Tasks:
    - **`micro`** profile (one slow core, 512 MB, e.g. a Raspberry Pi Zero 2 W or the smallest VPS): `sqliteCacheMb` 8, `sqliteMmapMb` 0, `walAutocheckpointPages` 500, `imageConcurrency` 1, `yazConcurrency` 1, `argon2MemoryMb` 32, `smol` true. Values small | medium | large unchanged.
    - **Every value is read**: one resolver (`resolvePerformance`) gives the profile's values with the explicit keys over them, used by SQLite, the password hashing (accounts, wizard, demo), a limiter of the image work (patron photos, covers, class pictures, the logo: `Bun.Image` jobs beyond `imageConcurrency` wait their turn) and of the `yaz-client` processes (`yazConcurrency`); `smol` starts the server with `bun --smol` through a launcher (`cli/start.ts`, the container's entry point) that reads the profile from `CONFIG_DIR` before the server starts.
    - **`backupCompress` goes**: backups and archives are always compressed; an installation that still has the key loads as before (ignored).
    - **Container memory**: the `mem_limit` of each profile doubles — micro 512m, small 1g, medium 2g, large 4g (`docker/compose.yml`, `compose.lan.yml`, Appendix E, the setup guide); the public demo runs `small` with 1g.
    - **Verification** (resolves the `[VERIFY]` of §3.14): `bun --smol ./build` serves the app; with the demo data (5 000 copies) under `micro`, the server's peak memory measured through a session (login, catalogue search, checkout and return, a sheet of cards, a sheet of labels, a backup, a patron photo) stays under the micro container limit with room to spare; the measure recorded in `docs/STATUS.md`.
    - Configuration UI: the profile choice shows the four profiles with their hosts (both languages); `docs/config-reference.md` regenerated; §3.14, Appendix A, Q22.
  - Acceptance: unit tests for the resolver (each profile, overrides), the limiter (never more than N at once, order kept, errors released), the launcher's choice of `--smol`, the password memory from the profile; the measurement above; `bun run ci` green.
  - Depends on: 9.27

- [x] **9.29 Memory for the smallest host** (owner request after the load test of 9.28; required for 0.9.0)
  - Context: under load, with the largest library the system is planned for (10 000 copies, 1 000 students, 100 teachers, 400 open loans), the server's memory grew with the host's RAM (JavaScriptCore sizes its heap from the RAM it sees, not from the container's limit) and peaked on the sheets of cards, which carried the back's picture and the logo once per card (6.4 MB for a class); `--smol` changed nothing measurable.
  - Tasks:
    - **The engine told the container's memory**: the launcher `scripts/start.ts` reads the container's limit (cgroup v2 `memory.max`, v1 `memory.limit_in_bytes`) and starts the server with `BUN_JSC_forceRAMSize` set to three quarters of it (unless already set); it now always replaces itself with the server (`execve`), so the variable is read when the engine starts.
    - **Each picture once per sheet**: a picture that the template's styles use as a background (`url('data:…')`) is written once per printed document, as a CSS custom property, and every face refers to it (`var(--bv-asset-N)`); cards, label sheets and the previews; what is printed does not change (the visual baselines stay).
    - **Password hashes of 16 MB** on every profile (`argon2MemoryMb` 16, still overridable): the system is never exposed (owner); an existing hash keeps its cost until its password changes.
    - **Container limits halved**: micro 256m, small 512m, medium 1g, large 2g; the public demo `small` with 512m.
    - **The load test again** (one core, the largest library, 8 reading users and 2 desk users for 60 s, micro and small), results in `docs/STATUS.md` and `docs/performance.md`.
    - **Exports downloaded at the same time** (found by the load test): a streamed export iterates a statement of its own (`prepare`), never the shared cached one, which a second download ran again and broke.
  - Acceptance: unit tests for the cgroup limit read (v2, v1, unlimited), the launcher's environment, a sheet with one copy of each background; the print baselines unchanged; the load test within the halved limits; `bun run ci` green.
  - Depends on: 9.28

- [x] **9.30 Architecture review: defects, duplicated rules, dead code** (owner request; required for 0.9.0)
  - Context: a read-only review of the whole code base found the same rule or pipeline written three to five times with small differences, some of which have already become defects, and code that only the tests read. Nothing in the product changes on purpose: what a user sees stays the same except where it was wrong.
  - Tasks:
    - **Defects, each fixed test first**: the backup of chosen parts copies the faces of removed pupils (the painting over erased frames moves into the backup and export services, one `backupNow` shared by the scheduled and the manual backup, every removal of a patron covers the faces once its transaction has committed); a restore of patrons ignores the class tables (`class_group`, `class_group_level` travel with the patrons; a test checks that every table belongs to a part or to the list of tables that never travel); a print job of cards whose patron types use templates of different sizes takes the sheet of the last one (each template's cards on sheets of their own geometry, the audit names the templates used); `list=<id>` of the print routes accepts a list of the other kind; the full archive is unpacked without limits (one safe archive reader with the limits of the configuration archive, used by both archives and the language packs); the Z39.50 host is checked only by the form (the rule moves into the configuration schema); the language and colour set are written into `config.json` even when a `ui.json` fragment holds them; dates of "Da classificare" in the host's time zone; the loans search treats `%` and `_` as wildcards and drops the matches of the patron search; the card test sheet lost its fold and crop marks; the card print dialog still speaks of a red cut line; slip templates checked with a placeholder schema; camera pictures never released; a batch on copies and the clearing of its print list in two transactions.
    - **One implementation per rule**: the CSV imports (one pipeline for upload, mapping, validation and commit; one import wizard on the client); the configuration writes (one commit path with every guard, one check of a folder used by the import, `config:check` and the overview, one table of the configuration folder's files from which kinds, parts and defaults are derived); covers and patron photos (one stored-image module), one atomic file write, one file-name stamp; the print document and paper sizes, the label stock geometry in `#lib/shared/label-stock.ts`, one template loader, one sheet-fit check of a card size; service errors mapped to HTTP in one helper; patron names, dates, class order, ISBN recognition, overridable refusals, lendable statuses and label status from one shared helper each; repeated UI pieces (file upload through a remote form, camera capture, list filters, query states, confirmations that track their own promise, overlapping primitives) folded into one component or helper.
    - **Remote functions thin**: setup, classification, inventory, loans count, appearance and backups keep their logic and their audit in services.
    - **Large modules split at their seams** (catalogue search and copies, patron search and census, the erasure of class pictures, label geometry), pages split into components where a page holds several independent flows.
    - **Dead code**: exports that only the tests or nobody read are removed (or move to the test helpers), with the i18n keys that no screen uses.
  - Acceptance: a failing test first for each defect, then green; every moved rule keeps its unit tests (coverage gate unchanged); the print baselines unchanged; `docs/navigation.md` and `docs/database.md` unchanged unless a page or table changed; `bun run ci` green.
  - Depends on: 9.29

- [x] **9.31 One archive format; sheet marks from the configuration only** (owner decisions after the review of 9.30; required for 0.9.0)
  - Context: the configuration archive (11.3) and the full archive (export, backups, restore, 11.12) are two zip formats that do not read each other: a backup given to "Importa configurazione" is refused, a configuration archive given to "Ripristina" restores nothing. A card template could override the sheet's marks (`foldMark`, `cutMarks`, `cutLines` in `template.json`), a setting the designer does not show and the print dialog does not follow. Until 0.9.0 every archive and configuration is a trial: no old format is kept readable.
  - Tasks:
    - **One archive format**: every archive BiblioViva writes (Esporta configurazione, Esporta tutto, the archive of chosen parts, the backups) has the layout and manifest of the full archive (`config/`, `db/`, `uploads/`), and holds the parts it was asked for; "Esporta configurazione" is the archive of the configuration parts. "Importa configurazione" takes any archive and applies its configuration parts (an archive without them is refused with a readable message); "Ripristina" takes any archive and offers the parts it holds. Both check before writing with the same checks; the command-line tools (`config:export`, `config:import`, `backup:restore`) follow the same rules. The reader of the former configuration format goes.
    - **Sheet marks from the configuration only**: `foldMark`, `cutMarks` and `cutLines` leave `template.json` (like any key a template does not know, they are ignored); the marks and the outline come from `cards.sheet`, and the print dialog's cutting step follows them.
    - **The intermittent end-to-end failure of the record page** (`catalog.spec.ts`, the actions row on a desktop window resized several times): found and fixed so that it passes every run.
    - Docs: §3.6, 11.3 and 11.12 texts, the admin guides (it/en), `docs/deploy.md`, `docs/demo.md`, `docs/templates-authoring.md`, the cards reference.
  - Acceptance: unit tests for exporting the configuration parts in the archive format, importing the configuration from a full backup, restoring from a configuration-only archive, refusing an archive without configuration parts; e2e of the configuration archive round trip and of the restore updated; the record page spec green in repeated runs; `bun run ci` green.
  - Depends on: 9.30

- [x] **9.32 Heavy jobs one at a time on the smallest host** (owner request after a load test on a Raspberry Pi 4; required for 0.9.0)
  - Context: the load test of 9.29 again, on a Raspberry Pi 4 limited to half a core and 256 MB (`micro`), with twice the largest library planned (20 000 copies on 16 000 titles, 2 000 students, 200 teachers, 1 191 loans in progress, 1 050 photos): three users at once are served (searches under a second, memory stable around 110–210 MB), but a checkout waits up to 17 s while the cards of a class render, a sheet of cards or labels that takes more than 10 s before its first byte is cut by the server's idle timeout, and ten users at once for three minutes grow the memory until the container is stopped at 256 MB.
  - Tasks:
    - **Idle timeout of 120 s**: the server and the basic local-network front keep a connection that has sent nothing for 120 s (`CONNECTION_IDLE_TIMEOUT`, the image's default, overridable), so a slow print sheet or a long check is not cut.
    - **Heavy jobs wait their turn**: the print sheets (cards, labels, notices, receipts, the print view of a report) and the exports (CSV and ODS, the archives and backups) run through a limiter of their own, at most `performance.heavyConcurrency` at once (micro 1, small 1, medium 2, large 4; editable in Configurazione → Prestazioni with the other values of the profile), the others waiting in the order they came; never nested with the image limiter.
    - **The load test again** on the same Raspberry Pi with the same data and load (2 reading users and 1 desk user, 8 and 2, three minutes each): the desk's waits, the cut sheets and the memory compared with the first run; results in `docs/performance.md` and `docs/STATUS.md`.
  - Acceptance: unit tests for the limiter of heavy jobs (one at a time on micro, order kept, errors released, no nesting with the image limiter) and for the idle timeout passed to both servers; the configuration reference and the coverage map updated; the load test recorded; `bun run ci` green.
  - Depends on: 9.31

- [x] **9.33 A backup at start when the scheduled one was missed** (owner request, Q129; required for 0.9.0)
  - Context: BiblioViva may run on the desk computer itself (one PC with BiblioViva and the browser, Linux or Windows, 9.57–9.58), switched off at the end of the day. The scheduled backup of 1.9 (`Bun.cron(backup.cron)`, by default at night) then never runs, and nothing tells the operator.
  - Tasks:
    - **Catch-up at start**: when the server starts (`hooks.server.ts` `init`, beside the scheduler of 1.9), the backup service works out the last time `backup.cron` should have fired, in `library.timezone`, and compares it with the newest backup of the backups folder (`BACKUP_DIR`, 9.35); when that run is missing it runs **one** backup (never one per missed day), a minute after the start so the first pages are not slowed, through the same `backupNow` as the scheduled and the manual backup and through the limiter of heavy jobs of 9.32.
    - **Setting**: `backup.catchUp` (default on), editable in Configurazione → Backup beside the schedule, in the coverage map of 11.11 and in the configuration archive of 11.3.
    - **Shown to the operator**: the backups page marks a backup made at start ("recuperato all'avvio"); the first-run checklist of 8.7 counts it like any backup.
    - **Docs**: the admin guide and the installation guide say that a computer switched off at night makes its backup at the next start, and that the schedule can also be moved into the opening hours.
  - Acceptance: unit tests for the missed-run calculation (daily and weekly expressions, the time zone and a change of daylight saving time, a host off for several days makes one backup, no backup when the newest one is after the last expected run, the setting off), for the delay and for the shared `backupNow`; the configuration reference and the coverage map updated; `bun run ci` green.
  - Depends on: 1.9, 9.32

- [x] ~~**9.34 Windows: BiblioViva in Docker Desktop**~~ — superseded by 9.57: an installer that runs BiblioViva natively, as a Windows service (Q149, ADR-057).

- [x] **9.35 Backups in a volume of their own** (owner request; required for 0.9.0, carried out after 9.33 and before 9.34)
  - Context: the backups live in `DATA_DIR/backups`, inside the same volume as the database and the pictures they protect: a volume removed or damaged takes its backups with it, and an operator cannot copy them, or keep them on another disk, without knowing Docker. Until 0.9.0 every installation is a trial: nothing is moved for an existing one.
  - Tasks:
    - **Three volumes**: `/config` (`CONFIG_DIR`), `/data` (`DATA_DIR`: database, pictures, imports, temporary files) and `/backups` (`BACKUP_DIR`, new, declared in `src/env.ts`): the scheduled and manual backups, their copy of the pictures, the archives the helpers write, the state of the off-site copy (`offsite.json`), and what the backups page lists, downloads and restores. In development `./local/backups`.
    - **Compose files**: `/backups` is the folder `./backups` beside the compose file (a plain folder the operator can see, copy, or mount from a second disk or a USB drive), `/data` stays a named volume (the database's locking); the `offsite` service syncs `/backups`.
    - **Docs**: §1, §3.20, 8.1, 8.2, Appendix E, CLAUDE.md ("three volumes"), `docs/deploy.md` (volumes, backups on a second disk, restore from `/backups`), the admin guides (it/en: where the backups are and how to keep a copy elsewhere), the demo (`docs/demo.md`) and the helpers' examples (`/backups/<file>`).
  - Acceptance: unit tests for the folder of the backups (scheduled, manual, archive, pictures, off-site state, list and download, restore of a stored backup, the catch-up of 9.33) taken from `BACKUP_DIR`; the e2e of the backups page green; the container started with the three volumes on Linux makes, lists and restores a backup in `./backups`; `bun run ci` green.
  - Depends on: 9.33

- [x] **9.36 The public repository, from a snapshot** (owner decision; Q133, ADR-048; required for 0.9.0, carried out once the first sections of the documentation are written, the installation section first (8.7, 9.5), and before the documentation site of 9.7 goes online, since GitHub Pages publishes only from a public repository; the publication **starts the public beta**: the remaining steps of 0.9.0 are developed in public, the READMEs carry the status "public beta" with what BiblioViva does and does not do, and the home page ends with a short public-beta notice)
  - Context: the history of the private repository is not published (commit messages, working hours, old pictures); rewriting it was judged too much work. A fresh public repository starts from one commit of the current tree, and development goes on there only. A force-push of a snapshot onto the existing repository is not enough: its Dependabot pull requests, Activity log, Actions runs and commits reachable by their hash would stay visible.
  - Tasks:
    - **Audit**: before the snapshot, the tracked files that will be public are checked for times of day that reveal working hours (in the text, in file and folder names such as the migration folder's timestamp, in the metadata of pictures and archives) and for personal data (names, addresses, local paths, device names); dates by day in `docs/STATUS.md` and in the titles of the ADRs stay, times that are data of the product (the demo's reset hour, sample calendars, the clocks of the tests) stay. The findings are fixed by commits on the archive.
    - **Files left out**: what is not published (`docs/reviews/navigation.md`, a review already applied, and the pictures nothing uses) is removed by a commit on the archive, with the references to it, so the snapshot is the archive's `main` as it is.
    - **Archive**: the existing repository is renamed `itotm/biblioviva-archivio` and stays private with the whole history; it is never pushed to the public repository.
    - **Snapshot**: a new `itotm/biblioviva`, created empty, receives one commit of the tree, made by the rehearsed script (outside the repository): it checks that `main` is clean and pushed to the archive, keeps the archive as a second remote, makes one orphan commit of the tracked tree (author the GitHub noreply address, the date optionally fixed) and pushes it; the repository is then made public. No Dependabot pull requests, Actions runs or old commits come along.
    - **Settings**: the GHCR package `ghcr.io/itotm/biblioviva` given to the new repository (Actions access with role Write before the first push, so `publish.yml` can publish; the package's source link follows the image's label); GitHub Pages from Actions for `site/` with the custom domain `docs.biblioviva.org` (the domain verified in the account's Pages settings, the `docs` CNAME in Cloudflare "DNS only", HTTPS enforced, [deploy.md](docs/deploy.md)); a ruleset on `main` that refuses force-pushes and deletion (no required pull requests: one maintainer); Dependabot security alerts on and no version updates (exact pins, upgrades are deliberate commits); the description, the homepage `biblioviva.org` and the topics; `ONLINE.repo` on in `scripts/home-build.ts` for the home page's GitHub links (the home page built and uploaded again; its Cloudflare Pages project is not tied to the repository). The archive has no secrets, variables, webhooks or deploy keys to move.
    - **Docs**: the READMEs' links, the demo's build (it pulls the public image) and `docs/demo.md` checked against the new repository.
  - State: the archive `itotm/biblioviva-archivio` (private, archived); the public `itotm/biblioviva` from one snapshot commit, the image published from it, GitHub Pages with `docs.biblioviva.org` (HTTPS enforced), Dependabot security alerts, the description, the homepage and the topics, the ruleset `main` on the default branch (deletion and non-fast-forward refused), `ONLINE.repo` and `ONLINE.docs` on, CI green on it.
  - Acceptance: the public repository has one commit and the same tree as the archive's `main`; CI green on it; the image published from it; the home page built from it and the documentation site published from it.
  - Depends on: the first sections of the documentation, the installation section first (8.7, 9.5)

- [ ] **9.37 Updates with database migrations from 1.0.0** (owner decision; Q82, Q133; required for 1.0.0, carried out during 9.10)
  - Context: until 1.0.0 the database has one regenerated migration and a schema change is carried by export and restore (Q82, ADR-011). From 1.0.0 the school's data are real and every update must carry them forward by itself.
  - Tasks:
    - **Baseline**: when 1.0.0 is tagged, the single migration becomes the frozen baseline; from then on every schema change is a new migration generated by `bun run db:generate` and committed with the change; a released migration is never edited or deleted (CLAUDE.md, the migrations rule).
    - **At start**: pending migrations are applied when the server starts (as today), after a backup taken just before them (`pre-migration`, kept like a manual one), in one transaction; a failed migration leaves the database as it was and the server refuses to start with a readable message; the backups page shows the backup taken before an update.
    - **Restore across versions**: a backup of an older version is restored by migrating it after the restore; a backup of a newer version than the running one is refused with a readable message.
    - **Tests**: an upgrade test from the database of every released version (a small fixture database per release, kept in `tests/fixtures/releases/`) migrated to the current schema, the data checked; the migrations run on a copy of the demo data in CI.
    - **Docs**: `docs/deploy.md` and the admin guide (it/en): how an update works, the backup before it, what to do when it fails.
  - Acceptance: the upgrade test green from 1.0.0 onwards; a failed migration rolls back and the server says so; a restore of an older backup migrates; `bun run ci` green.
  - Depends on: 9.6

- [x] **9.38 Patron photos and book covers can be switched off** (owner request, Q135; required for 0.9.0)
  - Context: some schools do not want photos of their pupils, others do not care about covers; each must be able to leave the whole feature out, not only hide a reminder (`photos.required` keeps its meaning while photos are on).
  - Tasks:
    - **Configuration**: `photos.enabled` and `covers.enabled`, both true by default, edited in the generated settings pages of Foto degli utenti and Copertine (the first key of each) and asked in the wizard's Biblioteca step (two switches, on); in the configuration archive like every key. The root layout hands both flags to the pages (`#lib/ui/features.ts`); `requireFeature()` (`#lib/server/features.ts`) answers 404 in every page and remote function of a feature that is off.
    - **Photos off**: no photo taken, uploaded, imported (the Koha import of 3.9b), shown or asked for — the census and the class pictures of Phase 13 leave the patrons' tabs and answer 404, the patron page and the new-patron form have no photo, the lists, the desk and the pickers show no thumbnail, `photos.required` reminders are off whatever its value; the cards print without the photo: the shipped card templates come in a version without it (`config/cards/templates-no-photo/`, the same names, recorded as `cards-no-photo/<name>` by `templates:shipped`), and a copy in CONFIG_DIR never edited follows the switch at every reload; a template with a photo box keeps its placeholder; the demo data have no photos.
    - **Covers off**: no lookup at the providers (automatic or asked), no cover taken or uploaded, none shown (record page, catalogue, search, desk, classification flow, fast add); the providers block of the integrations says covers are off.
    - **Data kept**: switching off deletes nothing; the stored photos and covers stay in the data and in the backups, and come back when the feature is switched on again.
    - **Docs**: `docs/navigation.md` (the pages that disappear), the admin guide (it/en) when 9.5 writes it.
  - Acceptance: unit tests of the guard, of the template variant and of the reload that swaps the untouched copies; e2e with each feature switched off and on again: the pages and controls gone and back, the remote functions refused, a card printed without the photo; the wizard's two switches; `bun run ci` green.
  - Depends on: 11.2, 12.8

- [ ] **9.39 Language packs to download with each release** (owner idea, Q136; not required for 0.9.0)
  - Context: the image ships Italian and English only; more languages come as the packs of 1.14, JSON files that would weigh on every installation for nothing. Each release publishes them apart, and an administrator installs the one wanted from the configuration.
  - Tasks:
    - **Packs**: one folder per language in the repository (`i18n-packs/<code>/`, the same files as `src/lib/i18n/en/` plus `pack.json` with `appVersion`), checked by `bun run i18n:check` in CI; the release workflow (9.6) compresses each into `biblioviva-i18n-<code>-<version>.zip` and attaches them to the GitHub release, with an index `biblioviva-i18n-<version>.json` (code, native name, completeness, size). Languages (Q136): French, Spanish, Portuguese of Portugal and of Brazil, German, Dutch, Catalan, Romanian, Hungarian, Czech, Slovak, Polish, Slovenian, Croatian, Greek, Swedish, Norwegian, Danish, Finnish, Turkish, Russian, Ukrainian, Simplified Chinese, Japanese, Korean; Arabic and Hebrew wait for a right-to-left layout.
    - **Install from the app**: Amministrazione → Aspetto e lingua lists the packs of the release that matches the installed version (the index read from the release; a server-side download, refused in the public demo), installs the chosen one into `CONFIG_DIR/i18n/<code>/` after the validation of 1.14, and offers to switch to it; a zip downloaded by hand can be uploaded instead, for an installation without internet. A pack of another version is accepted when it validates, missing keys in English, with a warning; installed packs travel in the configuration archive (the `languages` part) and can be removed.
    - **What a language needs besides the words**: **plural forms** are done (ADR-051): every message that counts things writes `{{count}} {{count:plural; one:…; other:…;}}` (the parser picks by the locale's rules; the old `1:`/`default:` selectors were converted), a pack gives every form its language uses and `i18n:status` refuses one that lacks a form; dates and numbers come from `Intl` for any code (nothing to add); the scanner keyboard layouts stay the six there are (the wizard proposes the closest one and its hint says to choose the nearest, changeable later; more layouts for Czech, Slovak, Hungarian, Turkish and the Nordic keyboards wait for a school that needs one); fonts stay as they are (Inter and JetBrains Mono cover Latin, Cyrillic and Greek, the system's fonts do the rest, Chinese, Japanese and Korean included); school presets for the countries that lack one (9.41).
    - **Translations**: complete, kept in step with every change of the English dictionaries (a pack lagging behind a release is published with its completeness), reviewed by a native speaker where possible.
  - Acceptance: CI validates every pack against English; the release has a zip per language and the index; installing from the app (mocked release in the tests) and by upload works, the language appears in the list and switching to it shows its texts, dates and plurals; a pack of another version is accepted with its warning; e2e on Aspetto e lingua.
  - Depends on: 1.14, 9.6

- [x] **9.40 A beep when the phone's camera reads a code** (owner request, Q137; required for 0.9.0)
  - Context: with the phone the operator looks at the book, not at the screen; a short sound says the code was taken (a card, a copy's barcode or an ISBN). The USB scanner beeps by itself, so the sound belongs to the camera only.
  - Tasks:
    - **Sounds**: generated in the browser with Web Audio (`#lib/scanner/sound.ts`, no audio files): four sounds from the owner's choice on the mock — `till` (a sine at 2400 Hz, 90 ms), `scanner` (a square wave at 1800 Hz through a 3.5 kHz low-pass, 70 ms), `confirm` (two triangle notes rising a fifth, 660 → 990 Hz, 2 × 70 ms), `arpeggio` (three triangle notes, C6 E6 G6, 230 ms) — each drawn once into a buffer at the same peak level. The audio context is opened by the tap that opens the camera (browsers play sound only after a gesture); the sound follows the phone's media volume (an iPhone on silent stays silent).
    - **Where**: `ScannerOverlay` plays it when a read is taken (with the green flash and the vibration), in every camera flow: the desk, the check-in, fast add, the patron and copy fields, the inventory; never for a bad or refused read, never for the USB scanner.
    - **Configuration**: `barcodes.cameraSound` (`off`, `till`, `scanner`, `confirm`, `arpeggio`; default `confirm`), edited in Amministrazione → Codici a barre with a button that plays the chosen sound; in the configuration archive like every key.
    - **The rule of Q40**: the test that kept the application silent allows Web Audio in `#lib/scanner/sound.ts` only.
  - Acceptance: browser unit tests of the sound definitions (each renders to a buffer of its length at the common peak, sounding from the first millisecond) and of `off` opening no audio; the guard of Q40 with its one exception; e2e: a camera read of the fake video beeps once, and on Codici a barre a sound is chosen, played, saved and put back; `bun run ci` green.
  - Depends on: 1.6, 11.2

- [x] **9.41 Class names and school years for the countries of the language packs** (owner request, Q138; not required for 0.9.0; carried out before 9.39 publishes the packs and before 1.0.0, so its schema change still regenerates the single migration)
  - Context: the school structure of Phase 12 (stages, levels with a `next`, permanent groups, one label template with literal text) already writes the classes of almost every country of the packs (`6e2`, `2º ESO B`, `7.º B`, turma `601`, `a V-a B`, `5.a`, `IIIa`, `Β2`, `7A`, `0.b`, `5-A`, `5А`, `初一(3)班`, `1年2組`, `1학년 2반`); seven gaps remain, three of which show Italian or a wrong order to a school of another language.
  - Tasks:
    - **A label template per stage**: `school.stages[].classLabel`, optional, overrides `school.classLabel` for the levels of its stage and may leave out `{group}` (the label is then the level alone: the German Oberstufe `Q1`, with no classes, beside `7b` in the same Gymnasium; one class per year is enough for the upgrade). The mirror gives each level its stage's template (`school_level.class_label`) and the view `patron_class` reads it; `classLabel()`, `groupLabel()` and `findClass()` take the stage's template. The uniqueness rule of `structureProblems` becomes "two levels of the same template may not print alike" (labels may repeat across stages with different templates: `中{level}年` and `高{level}年` around `1`). Edited on the Scuola settings page; `docs/database.md`.
    - **Paths that split** (the Netherlands after the brugklas into vmbo, havo and vwo, which end at different years; Spain after 4º ESO; Portugal after 9.º): `next` of a level may be a **list of choices** (level codes, `null` for "leaves the school"), besides one code, `null` or absent. At the class upgrade every pupil of such a level is asked which (the first choice preselected); the class advances to the first choice, and a pupil who chooses another level is placed in a class hosting it, or left without one by the promotion rules; `null` makes a leaver. `structureProblems` checks every choice and the circle test follows every branch; the mirror's `next_code` holds the first choice [VERIFY that no report reads it otherwise]; the editor of the levels edits the list.
    - **School year**: the presets propose `library.schoolYearStart` (Brazil in February, Korea in March, Japan in April [VERIFY each]) and a new `library.schoolYearLabel` (`span` → `2026/2027`, `start` → `2027`, the name by the starting year of Brazil, Japan's 年度 and Korea's 학년도); the label is what the cards, the reports and the screens show, while the loans keep storing the school year as now. Edited with the other library settings, asked in the wizard with the school preset.
    - **The card's class line and the fixed Italian words of the shipped templates**: the line printed on the card becomes the template `school.cardClass` with `{word}` (`school.groupWord`, which stays the name of the group field in the forms and filters), `{group}`, `{level}` and `{class}` (the class label); default `{word} {group}` → `Sezione B`, `{group}組`, `{class}` → `Klasse 7b`. The shipped card templates (both versions, `config/cards/templates/` and `templates-no-photo/`) print it and take the teacher's word (`Docente`) from the installation's dictionary; the shipped slips (`checkout-receipt`, `overdue-patron`, `overdue-by-class`) take their fixed words from the dictionary too (a print namespace handed to the context, so a school that edits a copy can still write its own words); `bun run templates:shipped`.
    - **Order in the installation's language**: the collators of `#lib/shared/school.ts` and `#lib/server/reports/execute.ts` follow `ui.locale` instead of Italian (Å Ä Ö after Z in Swedish, Æ Ø Å in Danish and Norwegian, `ch` after `h` in Czech, Turkish `ç`, `ı`), the locale handed in by the callers.
    - **Classes recognised in the register files**: the matching of `findLevel()` and `findClass()` normalises with NFKC (the full-width digits of Japanese, Chinese and Korean registers, `１年２組`) and ignores more marks (`«»`, quotes, the Greek keraia `΄ʹ`, `-` and `/` between year and group: `5-A`, `9/B`), still refusing a text that two classes would match; a level gains optional `aliases` (`V` for `a V-a`, `三` for `3`, `一年级`), matched like its code, label and name, edited with the level.
    - **Presets**: `name` becomes a record by language code with English as the fallback (`setup.ts` and `school.remote.ts` pick the installation's language); the list puts first the presets of the language's countries (`pt-BR` → Brazil, `de` → Germany, Austria and Switzerland), then the others; the generic preset's stage and level names come from the dictionary. New presets for the countries of the packs that lack one: Portugal, Brazil, the Netherlands, Belgium, Catalonia, Austria, Switzerland, Romania, Hungary, Czechia, Slovakia, Slovenia, Croatia, Greece, Sweden, Norway, Denmark, Finland, Turkey, Russia, Ukraine, China, Japan, Korea; each one [VERIFY] with a teacher of the country before it is advertised, as the existing foreign presets.
  - Acceptance: unit tests of the per-stage template (Oberstufe without a group, labels repeated across stages, the uniqueness rule), of the branching `next` (structure problems, circles across branches, the upgrade plan with a pupil taking each choice and one leaving), of the school year label, of the card line's tokens, of the collation per locale, of the register matching (full-width digits, marks, aliases, ambiguity still refused) and of every preset loading valid; e2e: the class upgrade of a school with a branch (each pupil asked, placed in the chosen level's class), a card and a slip printed in English with no Italian word, the Scuola page editing a stage template and a level's choices and aliases; `bun run ci` green.
  - Depends on: 7.1, 12.3, 12.5, 12.7, 12.8, 12.9

- [x] **9.42 What the documentation showed** (owner decisions, found while writing the manual; required for 0.9.0)
  - Context: writing the guides of 9.5 against the code brought out behaviours the owner judged wrong.
  - Tasks:
    - **Demo data removed, classes kept**: "Svuota dati dimostrativi" keeps the classes and the teachers group made in
      the first-run wizard (they are configuration of the school, chosen before the demo data), and removes the patrons,
      books, loans and pictures of the demo; the accounts' demo password is reported as still to change.
    - **Printed is printed**: labels printed from the dashboard's "Libri senza etichette" can be marked as printed like
      those of a print list; cards printed for a class from Stampe → Classi are marked as printed (or offered to be); a
      copy whose segnatura is edited by hand gets its spine band back among the labels to print, as after a
      reclassification.
    - **Accounts kept on a configuration import**: in the configuration import (the archive of another installation or
      of this one), the part "Sicurezza e accessi" (the staff accounts and their passwords) is off by default; ticking
      it asks for a confirmation with a warning that the accounts and passwords of the archive replace the current ones.
    - **One name per account**: the shared accounts carry the names of the demo's panel everywhere (wizard, example
      configuration, documentation): Amministrazione, Gestione prestiti, Catalogazione, Tessere e foto, Report.
  - Acceptance: each behaviour fixed test first (a unit or Playwright test that fails before the change); the manual's
    pages updated (`remove-demo-data.md`, `print-book-labels.md`, `print-class-cards.md`, `edit-a-record.md`);
    `bun run ci` green.
  - Depends on: 9.5 (the drafts)

- [x] **9.43 Restore from the first-run wizard** (owner decision; required for 0.9.0)
  - Context: moving BiblioViva to a new computer, or starting again after a failure, meant completing the wizard with
    throwaway answers and then restoring the archive from Amministrazione → Backup.
  - Tasks: the first screen of the wizard offers two ways: configure a new library, or **restore from a backup** — an
    archive of "Esporta tutto" (configuration, data, pictures) uploaded from the computer, validated first like every
    import (the archive's version, its parts, refused with a readable message when it is not BiblioViva's or comes from
    a newer version), then restored in one go; at the end the login page opens with the archive's accounts. Only before
    the first configuration (the same guard as the wizard), not in the public demo. The installation section (`move.md`,
    `restore.md`, `steps/first-run.md`) and the admin guide describe it.
  - Acceptance: unit tests of the restore at first run (valid archive, wrong file, newer version, partial archive
    refused or completed as the restore service does); a Playwright spec that restores the demo's archive on a fresh
    server and logs in; `bun run ci` green.
  - Depends on: 9.35 (backups), 1.11 (wizard)

- [x] **9.44 Authors as "Surname, Name" in the demo data** (owner decision; required for 0.9.0)
  - Context: the author of a record is always stored as `Surname, Name`, the form the Z39.50 servers send (§4.1; the
    web providers' natural order is inverted by `invertName`, the form's hint says "Cognome, Nome"). The generated demo
    data draws its authors with `faker.book.author()`, which writes `Name Surname` ("Ralph Ellison"), so the demo, the
    public demo and the screenshots of the documentation show authors in the wrong order, and the segnatura of those
    copies takes the first three letters of the first name instead of the surname.
  - Tasks: the seed (`src/lib/server/db/seed.ts`) stores every drawn author as `Surname, Name` through the same
    inversion the providers use (one shared helper, multi-word surnames as the providers treat them); the segnature of
    the demo then follow from the surname; every other source of demo or example records checked for the same order
    (wishes, the examples of `#lib/server/demo/`, the metadata mock, the import templates and examples of
    `docs/import/`); the pages of `docs/` that quote a demo author or segnatura updated, both languages.
  - Acceptance: a unit test of the seed fails on any author that is neither `Surname, Name` nor a special value of
    `catalog.specialAuthors`, and checks that a copy's segnatura ends with the surname's three letters; `bun run ci`
    green; the screenshots taken again by `docs:shots`.
  - Depends on: 1.2 (seed)

- [x] **9.45 The item type belongs to the record** (owner decision, Q139; required for 0.9.0)
  - Context: the item type (`library.itemTypes`: book, DVD…) is the same for every copy of a title, yet it is a column
    of `item` and is edited copy by copy (the copy's dialog, the single-copy section of "Modifica scheda", "Modifica le
    copie"). The owner wants it edited with the record. The segnatura stays on the copy: it can change from one copy to
    another (Q139).
  - Tasks:
    - **Schema** (§4.1, §4.2, `docs/database.md`, the single migration regenerated, Q82): `biblio.item_type` NOT NULL
      (the first configured type by default); `item.item_type` dropped.
    - **Forms**: "Modifica scheda" and the new-book form gain the item type; the copy's dialog and "Aggiungi copie"
      lose it; the single-copy section of "Modifica scheda" (shown when the record has exactly one copy, none with two
      or more) keeps what is the copy's own: segnatura, reading level with `classPerItem`, enumeration, acquisition
      date, notes, not for loan; "Modifica le copie" loses "Tipo di materiale", and the catalogue's batch actions on the
      selected records offer the change of type instead.
    - **Everything that reads it** from the record: loan rules and not-for-loan by type, the catalogue's filter and
      column "Materiale", search, labels, inventory, print lists, exports and reports, fast-add, the import of the
      catalogue and of the loans.
    - **Imports** (§3.22): the catalogue import still reads `item_type` per row (one row per copy); copies of one record
      with different types are found in validation and answered by a question (Q139), never written partly.
    - The manual (`edit-a-record.md`, `add-a-copy.md`, `catalog-a-new-book.md`, the screens of the catalogue), the
      admin guide of the import and `docs/navigation.md` updated, both languages; the shot list too.
  - Acceptance: unit tests of the services touched (record update with the type, the copy update without it, the
    import question, loan rules by the record's type, the batch change of type on records); the catalogue specs on both
    Playwright projects (record with one copy: the type among the record's fields, the segnatura in the copy section;
    two copies: no copy section); `bun run ci` green.
  - Depends on: 3.1, 3.10, 9.42

- [x] **9.46 Problem boxes everywhere in the documentation** (owner request, Q141; required for 0.9.0)
  - Context: the guides of the circulation desk write their "Possibili problemi" as one `###` heading per problem, and
    the site turns each into a box that opens with a click (`scripts/site-build.ts`, `.trouble`); every other page (some
    sixty in Italian, the same in English: Manuale, Amministrazione, Installazione) wrote them as a bulleted list
    "symptom: cause and remedy", and every box repeated the warning triangle.
  - Tasks: every "Possibili problemi" section of `docs/it/` and `docs/en/` written as one `###` per problem: the heading
    is the symptom in a few words (a short sentence or a noun phrase, as in `lend-a-book.md`: «Il libro è già in
    catalogo»), the body keeps the message quoted in full, the cause and the remedy; nothing else of the text changes.
    The page Aiuto → Problemi comuni shows its problems as boxes too (their anchors kept, other pages link to them).
    Written by Sonnet agents section by section, Italian first, after `docs/writing-guide.md` (method of 9.5); the
    writing guide gains the rule. One icon only (Q141): a life buoy (`life-buoy`) in a tinted tile beside the heading
    "Possibili problemi", the boxes with their arrow only; `site:build` warns when a "Possibili problemi" section is
    still a list. A link to the anchor of a problem opens its box (the page's script, `site/assets/lang.js`, opens
    the `<details>` reached by its fragment, on load and on `hashchange`, in every browser).
  - Acceptance: no "Possibili problemi" / "Possible problems" section written as a list (the build's warning count is
    zero); the anchors of the boxes resolve (`site:check`); the two languages mirror each other; `bun run ci` green.
  - Depends on: 9.5 (the drafts), 9.7 (the site)

- [x] **9.47 A help button that is seen** (owner request, Q140; required for 0.9.0)
  - Context: the help icon of the top bar (9.5b) was a 20 px icon without text between the print basket and the
    account, and it went unnoticed.
  - Tasks (Q140): on the computer (from the `md` breakpoint up) a "Guida" button with the icon and the word, 40 px high,
    in the top bar's corner where the icon was; on the phone a round button of 44 px with the icon only, right after the
    page title; both filled with the primary colour (white icon and text, a soft shadow, a hover state); still
    `rel="external"` and the same table of `#lib/ui/help-links.ts`; the style guide (`/dev/ui`), `docs/navigation.md`
    and the pages of the manual that show or name the icon updated, both languages.
  - Acceptance: the help button visible and labelled on the main pages of both Playwright projects (a spec checks its
    place, size and link); axe clean; `bun run ci` green.
  - Depends on: 9.5b

- [x] **9.48 A language pack from the first-run wizard** (owner request, Q142; required for 0.9.0)
  - Context: a language pack (9.39) could be added only from Amministrazione → Aspetto e lingua, after the wizard had
    been completed in Italian or English.
  - Tasks: the first screen of the wizard, beside the languages already there (English, Italian, the packs already in
    `CONFIG_DIR/i18n/`), offers **another language**: the packs of the release of this version (the same list,
    download and check as Aspetto e lingua, `language-pack-releases.ts`) or a zip uploaded from the computer
    (`installPack`); once installed the pack is chosen, the wizard goes on in it and it becomes the installation's
    language (`ui.locale`). The choice of English or Italian keeps its meaning: the language of the wizard and the
    default of the installation. The remote functions answer only before the first configuration (the same guard as
    the wizard and its restore, 9.43), never in the public demo; without internet the list says so and the upload is
    still there. The installation section (`steps/first-run.md`) and the admin guide (`add-a-language.md`) describe
    it, both languages; `docs/navigation.md` too.
  - Acceptance: unit tests of the guard (refused after the setup, refused in the demo) and of the installation from the
    wizard; a Playwright spec that installs a pack from a local release in the wizard (as the e2e of 9.39 does), sees
    the wizard in that language and finishes with `ui.locale` set to it; `bun run ci` green.
  - Depends on: 9.39, 1.11 (wizard)

- [x] **9.49 "Consultazione" is not a material** (owner decision, Q139; required for 0.9.0)
  - Context: the default materials mixed formats (libro, DVD, rivista) with a use, "consultazione" (not lent),
    the source of copies of one title with different types in Koha's data.
  - Tasks: "consultazione" out of the default materials (`config.example.json`, Appendix A, the seed, the test
    configurations); a reference copy is a copy with "Solo consultazione (non si presta)"; the catalogue import reads an
    `item_type` of `consultazione` / `reference` / `ref` (Koha's `REF`) as a copy excluded from loans that does not
    count among the title's materials; the interface says "Materiali" / "Materiale" where it said "Tipi di copia" /
    "Tipo di copia", and "Escluso dal prestito" for a material kept from loans; documentation updated (IT, EN).
  - Acceptance: unit tests of the import (a reference copy, no question for it) and of the seed; `bun run ci` green.
  - Depends on: 9.45

- [x] **9.50 The segnatura computed from a scheme** (owner request, Q143; required for 0.9.0)
  - Context: the segnatura was a free string on each copy, suggested from the classification and edited copy by copy,
    so two copies of one title could differ by mistake, and the level was written twice (in the copy's field and inside
    the string, `B 4 DEL`), kept in step by rewriting the second word (`moveLevelInCallNumbers`). In the systems built
    on MARC holdings (Alma, Evergreen) the call number belongs to the copies shelved together and is made of parts (the
    classification, the item part, prefix and suffix); Koha keeps one string per copy and only suggests it.
  - Tasks (Q143):
    - **The scheme** (`classification.callNumber`): the three patterns `fiction`, `fictionWithClass`, `nonfiction` keep
      their placeholders; computed parts `{{genre}}`, `{{class}}` (the shelf mark of the reading level), `{{code}}`,
      `{{author3}}`, `{{title1}}`, written parts `{{text}}` (one per title) and `{{copytext}}` (one per copy); `text`
      names what `{{text}}` proposes (`author3`, `title1`, `none`). The choice is made in two questions, in the
      first-run wizard and in Amministrazione → Configurazione → Classificazione: **the order** — genre then level (`B 4 DEL`, the
      default), level then genre (`4 B DEL`), genre without the level (`B DEL`, the only one offered with the levels off,
      besides the free one), free (`{{copytext}}`: written on each copy) — and **the end** — the author's initials
      computed (`{{author3}}`, not editable; the default), the initials proposed and editable per title, emptiable
      (`{{text}}` with `author3`), nothing. Amministrazione also edits the three patterns by hand ("Personalizzato"),
      with a preview on three demo books; an unknown placeholder is refused.
    - **Storage** (§4.1, §4.2, `docs/database.md`, the single migration regenerated, Q82): `biblio.call_text` (the
      `{{text}}` of the title; NULL follows the proposal, so the initials follow a corrected author; an empty string is
      no text), `item.call_text` (the `{{copytext}}` of the copy), `item.call_number` and `item.call_head` computed by
      the server and never written by hand (the whole segnatura; its shelf part, the classification placeholders it
      begins with, which the spine band prints large and the inventory groups by). Labels, search, inventory, print
      lists and exports read them as before. A record not yet classified has none (Q117).
    - **One computation** (`#lib/shared/classification.ts`, a service that refreshes the copies of given records or of
      all): after a record's save (classification, author, title, text), a copy's (level, copy text), the copies added,
      the classify flow, the batch reclassification and level change, fast add, the catalogue import, the taxonomy save
      (a code or a level renamed or removed, the level moved between record and copies, the scheme changed; its plan
      counts the copies whose segnatura changes) and the seed. A changed segnatura puts the copy's labels back to print
      (9.42). `moveLevelInCallNumbers` and the string rewriting of renamed codes go; the batch reclassification loses
      "Ricalcola le segnature" (always so).
    - **Forms**: the copy's dialog, "Aggiungi copie" and the single-copy section of "Modifica scheda" lose the
      segnatura field and show the computed one; the field of the copy's text appears only when the scheme has
      `{{copytext}}`; "Modifica scheda" and the new-book form show the segnatura, with the title's text field only when
      the scheme has `{{text}}`.
    - **Changing the scheme**: through the taxonomy plan ("N copie cambiano segnatura"); to the free scheme, the
      segnature of the copies become their written text, so nothing changes until the operator edits them.
    - **Catalogue import** (§3.22): with `{{text}}`, the title's text is read from the file's segnatura after its shelf
      part (the most frequent among the copies); with the free scheme, the file's segnatura is the copy's text;
      otherwise, copies whose segnatura in the file differs from the computed one are counted and the operator answers
      once whether to use the computed one (refusing turns those rows into errors), as for the material.
    - Documentation (IT, EN): the manual's pages that show or edit the segnatura, the admin guide of the
      classification and of the import, the wizard's step, `docs/config-reference.md`, `docs/database.md`,
      `docs/import/`.
  - Acceptance: unit tests of the computation (every order and end, the levels off, free, the shelf part, NULL and
    empty text), of the refresh after each change listed, of the scheme change plan and of the import (text read from
    the file, the question); the catalogue and wizard specs on both projects; `bun run ci` green.
  - Depends on: 9.45

- [x] **9.51 Personal accounts beside the shared ones** (owner request, Q144; required for 0.9.0)
  - Context: the wizard creates one shared account per role (Amministrazione, Gestione prestiti, Catalogazione,
    Tessere e foto, Report); Amministrazione → Account del personale already creates more accounts with one or more
    roles, and the roles are bundles of permissions edited on the same page (§3.5), so a person never gets single
    permissions. What a personal account still lacks: changing one's own password, a password to change at the first
    login, the wizard saying that personal accounts are possible.
  - Tasks: "Cambia password" in the account menu for every account (the current password, the new one twice; the
    configuration's hash rewritten, the account's other sessions closed); "Da cambiare al primo accesso" when an
    administrator creates an account or sets a new password (`must_change_password`, a page that asks for it before
    any other: the page **Cambia password**, `/password`, outside the app's frame; every check of a permission is refused
    until then); the wizard's and the admin guide's text on shared and personal accounts; the audit records the
    account as now (Q69).
  - Acceptance: unit tests (own password change, the forced change, sessions closed); a Playwright spec (an
    administrator creates a personal account, the person logs in, must change the password, works with the role's
    permissions); documentation (IT, EN); `bun run ci` green.
  - Depends on: 11.7

- [x] **9.52 A loan right after a return** (owner request, Q145; required for 0.9.0)
  - Context: a pupil often brings a book back with the next one already chosen; at the desk the operator returns the
    book, then reads the pupil's card to lend the new one.
  - Tasks (Q145): on the **Prestito** desk with no patron chosen, a copy on loan is returned there and then (with the
    return's messages, Appendix I) and its borrower becomes the desk's patron, as if the card had been read: the next
    copy read is lent to them; the patron stays until another card is read or the operator closes it, as after a
    card. On the **Restituzione** desk each return shows "Presta a <nome>", which opens the Prestito desk with that
    patron. A borrower who cannot borrow (blocked, the limit reached) is chosen anyway and the desk says why, as after
    a card. The desk's guides and `docs/navigation.md` updated, both languages; the catalogue of Appendix I gains the
    message.
  - Acceptance: unit tests of the desk's state (return then loan, another card replaces the patron); a Playwright spec
    on both projects (return by scanning on the Prestito desk, lend the next book without the card; "Presta a" from the
    Restituzione desk); `bun run ci` green.
  - Depends on: 4.1, 4.2

- [x] **9.53 Database diagrams and the libraries in the technical documentation** (owner request, Q146; required for
  0.9.0)
  - Context: `docs/database.md` draws the tables as Mermaid `erDiagram` blocks, which GitHub renders but the
    documentation site shows as code; the libraries in use are listed only on the app's Informazioni page.
  - Tasks (Q146): the diagrams of `docs/database.md` (all tables, catalogue, patrons and circulation, staff and audit,
    support tables, the smaller ones of the sections) checked against `schema.ts` (keys, relations, cardinality) and
    drawn into SVG pictures by `bun run docs:diagrams` (Mermaid in the build's browser, ADR-053; the Pages workflow
    runs it before `site:build`, which puts the drawings in the pages; no script on the site); `docs/database.md`
    joins the Tecnica section of the site; a test fails when a table or a column of `schema.ts` is missing from the
    diagrams, or the diagrams draw one that does not exist. A technical
    page **Librerie** (`docs/libraries.md`: name, version, licence, home page; the build and runtime parts as on the
    Informazioni page) generated by `bun run deps:generate` with the inventory it already writes; the Informazioni page
    keeps the version and the licence and links that page of the documentation, in the installation's language, in
    place of its tables (the tables were a list, not the licence texts: the libraries' licence comments the bundle
    keeps are unchanged).
  - Acceptance: the site shows the diagrams as pictures (`site:check`); the libraries page and the About link; the
    tests; `bun run ci` green.
  - Depends on: 9.7, 1.12

- [x] **9.54 Accessibility to WCAG 2.2 AA** (owner decision, Q147; required for 0.9.0, carried out before the manual
  checks and the walkthrough of 9.3)
  - Context: Legge 4/2004 and the AgID guidelines require of schools EN 301 549 v3.2.1, i.e. WCAG 2.1 AA, also for the
    applications of an intranet; EN 301 549 v4.1.1 moves to WCAG 2.2. The code audit of `docs/studies/adoption.md` §2
    fixed six gaps (skip link, grid keys, field errors, field contrast, focus outline, navigation names) and left six.
  - Tasks: the page's title is the page's first heading (`PageHeader` writes it at the top of the page for screen
    readers; the top bar, after the page in the DOM because it renders what the page publishes, keeps the visible copy
    hidden from them: WCAG 1.3.2, 2.4.6); a visible mark on required fields — an asterisk after the label (CSS, silent
    for screen readers, which hear the control's `required`) and one line «I campi con * sono obbligatori» above a
    form that has one (3.3.2; the default of Q147); no drag needed (2.5.7, 2.1.1): the photo crop moves with a tap
    (the point to the centre) and with the arrow keys, a cover's corners with a tap (the nearest corner) and with the
    arrow keys, a class picture's frames are selected with Enter, their handles moved with the arrow keys and a frame
    added with a tap or Enter; the phone's full-screen camera a modal dialog (focus on open, Escape closes, the page
    behind inert, focus back on close); the page title whole on a phone (1.4.4); axe also on an open dialog, a form
    with errors and the camera overlay; a reflow check at 320 CSS px on eleven main pages (1.4.10: filter selects and
    segmented groups no wider than the window); `docs/accessibility.md` updated (target WCAG 2.2 AA, what is met, the
    limits: the title on one line on a computer, the top bar's buttons after the page in the Tab order, titles in
    other languages without `lang` because the record has no language, Q73); the guides of the photo, cover and
    class-picture flows name the alternatives.
  - Acceptance: unit and component tests for each fix; the a11y e2e spec extended on both projects; `bun run ci` green.
    The checks with NVDA and Orca, at 200 % and 400 % zoom and with Windows contrast themes stay with 9.3 (the owner).
  - Depends on: 9.3 (automated part)

- [ ] **9.55 `publiccode.yml` and the Developers Italia catalogue** (owner decision, Q148; required for 0.9.0; the
  listing once the public repository exists, 9.36)
  - Context: the CAD (art. 68–69) and the AgID guidelines on acquiring and reusing software make administrations look
    for open-source software in the Developers Italia catalogue, which its crawler fills from the `publiccode.yml`
    files of public repositories.
  - Tasks: `publiccode.yml` at the root of the repository (standard version `0`): name, repository and site, logo,
    platforms, category `integrated-library-system`, status `beta`, `standalone/web`, audience `education` in Italy,
    descriptions in Italian and English in the plain tone of the documentation (short, long, features, documentation
    link), licence, maintenance and contact, languages, Docker as the dependency; a unit test that checks the
    mandatory keys, the lengths and the allowed values of the standard; the release checklist (9.6) sets
    `softwareVersion` and `releaseDate`; once the public repository exists, the owner registers it on Developers Italia.
  - Acceptance: the test; the file valid for the official parser (`publiccode-parser-go`, run by the owner or by the
    catalogue's crawler); `bun run ci` green.
  - Depends on: 9.36 (the listing only)

- [ ] **9.56 One executable for each system** (owner decision, Q149, ADR-057; required for 0.9.0, carried out before
  9.57 and 9.58)
  - Context: the study `docs/studies/installable.md` showed that `adapter-bun`'s `compile` option builds the server,
    the Bun runtime and every page asset into one file — 133 MB on Linux, 139 MB on Windows, about 50 MB compressed,
    70 MB of memory idle —, for Linux and, cross-compiled from Linux, for Windows. The native packages of 9.57 and 9.58
    are made from it; the container image stays as it is.
  - Tasks:
    - **Build**: `bun run build:exe [target…]` writes one executable per target into `dist/exe/`
      (`bun-windows-x64-baseline`, `bun-linux-x64-baseline`, `bun-linux-arm64`; baseline so that CPUs without AVX2 run
      it): `vite.config.ts` turns on the adapter's `compile` with the target and the output from the environment, and
      leaves the container build unchanged. The shipped files read at runtime (the `config/` defaults, `drizzle/`,
      `demo/`) are embedded (`--asset`) or read from the executable's folder; `EXAMPLE_CONFIG_DIR`, `MIGRATIONS_DIR` and
      the demo portraits find them either way.
    - **One program**: the helpers (`backup-restore`, `hash-password`, `config-check`, `config-export`,
      `config-import`) become subcommands of the executable (`biblioviva restore <zip>`, …); with no subcommand it
      serves.
    - **Start**: no `process.execve` and no cgroup limit on a native host. The executable starts the server as its
      child with the hardware profile's settings (`--smol`, `BUN_JSC_forceRAMSize` from the profile's memory,
      `CONNECTION_IDLE_TIMEOUT`), passes the stop on, and starts it again when the profile changes [VERIFY:
      `--compile-exec-argv` or `BUN_OPTIONS` instead of a child process].
    - **Compression**: the adapter ignores `precompress` with `compile`; the text assets (CSS, JS, JSON, SVG) are
      compressed on the fly or embedded precompressed, so a phone on Wi-Fi does not download the raw style sheet
      [VERIFY: the cheaper of the two].
    - **Portability**: the default folders per system (§3.20); `services/template-editor.ts` without a symbolic link (a
      copy, or a directory junction on Windows); the three `rename` sites safe on Windows (a file open elsewhere is not
      replaced); archive entries always with `/`; `YAZ_CLIENT` pointing to the packaged `yaz-client`; `BV_PACKAGE`
      (`windows`, `appimage`, `deb`; absent in the container and in development; declared in `src/env.ts`) tells the app
      which package it runs in.
    - **Tests**: the unit tests on a Windows runner, a job of the manual `ci` workflow (ADR-054); a smoke test of each
      executable (`scripts/exe-smoke.ts`: a fresh folder, `/healthz`, the first-run wizard, a page asset, `yaz-client`
      found and `z3950:test` against the mock); the Playwright suite (project `desktop-chromium`) against the Linux
      executable in a job of the same workflow and against the Windows one on the Windows runner [VERIFY: the suite
      leans on the Linux fixtures (fontconfig, the fake camera); if the whole suite does not run on Windows, a subset
      of it does — the login, the desk, a print preview]; `publish` attaches the executables to a release.
    - **Measures**: the load test of 9.28–9.29 repeated on the Linux executable with the profiles `micro` and `small`
      under a memory limit (`systemd-run -p MemoryMax=…`), the memory idle and under load, recorded in
      `docs/performance.md` beside the container's; the same on Windows, an owner's check with 9.57.
    - **Docs**: `docs/deploy.md` gains the native packages (build, folders, subcommands, `BV_PACKAGE`); the commands
      in CLAUDE.md and in the READMEs' table of commands (`build:exe`). Nothing of the school's documentation changes
      yet: it describes the packages from 9.57 and 9.58.
  - Acceptance: the three executables built on Linux; the Linux one passes the smoke test locally, the Windows one on
    the Windows runner; the unit tests green on Windows; the container image unchanged in size and behaviour; `bun run
    ci` green.
  - Depends on: 9.32

- [ ] **9.57 Windows: an installer, BiblioViva as a service** (owner decision, Q149, ADR-057; required for 0.9.0,
  in place of 9.34; carried out before the Windows paths of the setup guide of 8.7 and the manuals of 9.5)
  - Context: in many schools the desk computer runs Windows. Docker Desktop needs virtualization in the BIOS, a WSL 2
    virtual machine of 1.5–3 GB, and runs only while a user is signed in; the executable of 9.56 needs none of that.
  - Tasks:
    - **Installer** (NSIS, built on Linux with `makensis` from `packaging/windows/`; `bun run package:windows` into
      `dist/`): Windows 10 1809 or
      later, 64-bit; installs into `C:\Program Files\BiblioViva\` the executable, `yaz-client.exe` with its DLLs (from
      Index Data's Windows build, revised BSD licence) and WinSW; creates `C:\ProgramData\BiblioViva\config`, `data`
      and `backups`; asks the network mode (Tailscale or the local network), the hardware profile and the port, the
      questions of `setup.sh`; its pages in Italian and English.
    - **Service**: BiblioViva runs as a Windows service (WinSW) from start-up, whether a user is signed in or not,
      started again when it stops; its log in `C:\ProgramData\BiblioViva\logs`, with a size limit; the account
      `LocalService` with the rights on its folders [VERIFY: `LocalService` or `LocalSystem`, for a USB drive and a
      network folder as the backups folder of 9.59].
    - **Window**: a Start menu and desktop shortcut "BiblioViva" that opens `http://localhost:<port>` in Edge in app mode
      (`msedge.exe --app=…`), the default browser when Edge is missing; the web manifest lets the operator install it
      from Chrome too.
    - **Network**: with the local network, an inbound firewall rule for the port, private networks only; with
      Tailscale none: the guide has the operator install Tailscale for Windows from the official page and sign in with
      the school's account, and the installer runs `tailscale serve --bg http://127.0.0.1:<port>` when Tailscale is
      there (the checklist page of 8.7 says when it is missing) [VERIFY: `tailscale serve` from an installer run as
      administrator].
    - **Update and removal**: a newer installer over an older one stops the service, replaces the program, keeps the
      folders and starts the service again; the uninstaller keeps the folders unless the operator ticks "remove the
      data too"; "Modifica" in the Windows settings asks the questions again (network mode, profile, port).
    - **Not signed in 0.9.0**: the guide explains SmartScreen's warning ("Ulteriori informazioni" → "Esegui comunque")
      until 9.61.
    - **Docs** (written by the method of 9.5 — Sonnet agents section by section after `docs/writing-guide.md`, Italian
      first, English as a faithful mirror —, in the same commit as the code; the owner is told to publish the site and
      the home page again, ADR-050):
      - *Tecnica*: `docs/deploy.md` (the Windows package, the service and its account, the folders, the log, the
        firewall rule, `tailscale serve` on the PC, a restore with `biblioviva restore`), `package:windows` in the
        READMEs' table of commands.
      - *Installazione* (`docs/<lang>/setup/`): `README.md` (the table of the paths, with the Windows ones and their
        time), `choose-computer.md` (the choice of Q149, in place of "this guide does not describe Windows"),
        `choose-network.md` (on the PC's own Tailscale client: the school's account signed in on the PC, no tagged
        key), `material.md` (Windows 10 1809 or later, 64-bit); the paths `windows-tailscale` and `windows-lan` and
        a `windows` block in each shared step they take (`prepare-computer`, `install` — the installer in place of the
        terminal and `setup.sh` —, `network`, `devices`, `first-run`, `scanner-printer`, `backups`; `terminal` is not
        part of these paths); a Windows block in `update.md` (the newer installer), `move.md`, `restore.md`,
        `lan-to-tailscale.md` ("Modifica" in the Windows settings) and `uninstall.md` (the data kept or removed).
      - *Aiuto*: `problems.md` (the address does not open; the service is stopped; the firewall asks or blocks; the
        SmartScreen warning; Edge missing), `glossary.md` (servizio, installer, modalità app).
      - *Pictures*: mocks of the installer's pages, of SmartScreen's warning and of the shortcut (ADR-046, in
        `docs/mocks/`), in the shot list `docs/shots.ts`.
      - *Facts said elsewhere* (the owner rule on documentation that goes stale): the READMEs (installation: the
        Windows installer from the release page in place of "the Windows path with Docker Desktop is in
        preparation"), the home page (`home/it.html`, `home/en.html`: the installation steps and "Basta un vecchio PC"),
        the overview `docs/<lang>/features.md` ("BiblioViva gira su un computer con Linux…"), `publiccode.yml` (the
        descriptions, the platforms `windows` and `linux`, the dependencies), the site's strings in
        `scripts/site-build.ts` (the technical section "per chi conosce Docker e Linux").
  - Acceptance: on a Windows 11 PC (an owner's check, recorded in `docs/STATUS.md`): the installer brings BiblioViva up
    in both network modes; the login page opens from the shortcut and, with Tailscale, on a phone; after a restart of
    Windows, with nobody signed in, BiblioViva answers on the phone; a backup, a download of the full archive and a
    restore work; a newer installer keeps the data; the uninstaller keeps the folders; a second run is harmless; `bun
    run ci` green.
  - Depends on: 9.56, 8.8

- [ ] **9.58 Linux: an AppImage for a desk computer** (owner decision, Q149, ADR-057; required for 0.9.0, carried out
  after 9.56 and before the AppImage paths of 8.7)
  - Context: when the library's only computer runs Linux and is a desk PC used and switched off by its operator, Docker
    is more than it needs. An AppImage is one file to download and run, with no runtime to install. Flatpak is not used
    (Flathub accepts neither console software nor prebuilt binaries). Several computers, or a computer that stays on,
    keep the Docker paths (Q149).
  - Tasks:
    - **Package** (`packaging/appimage/`; `bun run package:appimage` into `dist/`, x86-64 and arm64): the executable of 9.56, `yaz-client`
      with the libraries it links (collected as in the Dockerfile), `AppRun`, the icon and the desktop entry; built with
      `appimagetool` and the static type-2 runtime, so the target needs no `libfuse2` (Ubuntu 24.04 and later ship
      fuse3 only).
    - **Launch**: `AppRun` sets the folders under `~/.local/share/biblioviva/` (§3.20), starts the server in the
      background when it is not running and opens `http://localhost:<port>` in Chrome or Chromium in app mode when one
      is installed, otherwise in the default browser; the first run asks the network mode, the profile and the port
      [VERIFY: a small page of BiblioViva on the loopback, or the first-run wizard]; "Avvia BiblioViva all'accesso"
      writes a systemd user unit or an entry in `~/.config/autostart`, and "Aggiungi al menu" a desktop entry.
    - **Network**: with Tailscale, the operator installs the official client and the guide runs `tailscale serve --bg
      http://127.0.0.1:<port>`; with the local network, the port as in 8.8 (a firewall rule only where the distribution
      has one active).
    - **Update**: a newer AppImage replaces the file; the data stay in their folders.
    - **Docs** (by the method of 9.5, Italian first, in the same commit; the owner is told to publish the site and the
      home page again):
      - *Tecnica*: `docs/deploy.md` (the AppImage, its folders, the autostart, the libraries of `yaz-client`),
        `package:appimage` in the READMEs' table of commands.
      - *Installazione*: the paths `appimage-tailscale` and `appimage-lan` and an `appimage` block in each shared step
        they take (`prepare-computer`: download the file and allow it to run; `install`; `network`; `devices`;
        `first-run`; `scanner-printer`; `backups`); `README.md`, `choose-computer.md` and `material.md` with the
        AppImage; an AppImage block in `update.md`, `move.md`, `restore.md`, `lan-to-tailscale.md` and
        `uninstall.md`.
      - *Aiuto*: `problems.md` (the file does not start: not executable, an old distribution without FUSE; the browser
        opens on a blank page; BiblioViva not started after the sign-in), `glossary.md` (AppImage).
      - *Pictures*: mocks of the file manager's "allow executing" and of the first-run questions if they are not a page
        of BiblioViva (ADR-046).
      - *Facts said elsewhere*: the READMEs, the home page, `docs/<lang>/features.md` and `publiccode.yml` name the
        AppImage beside the Windows installer and Docker.
  - Acceptance: on Ubuntu 24.04 and Fedora (an owner's check on one of them, the other in a virtual machine): the
    AppImage starts with a double click, the login page opens, a phone reaches it with Tailscale, BiblioViva starts
    again after a reboot and a sign-in, a backup and a restore work, a newer AppImage keeps the data; `bun run ci` green.
  - Depends on: 9.56, 8.8

- [ ] **9.59 The backups folder chosen in the native packages; a reminder in Amministrazione** (owner decision, Q151,
  ADR-058; required for 0.9.0, carried out with 9.57, 9.58 and 9.62)
  - Context: in the container the backups are the folder `./backups` beside the compose file, and the `offsite` service
    (rclone) can copy them elsewhere (1.9). In a native package rclone makes no sense: the operator chooses the folder
    of the automatic backups — a second disk, a USB drive, a network folder —, and BiblioViva reminds the administrator
    while that choice is missing.
  - Tasks:
    - **Setting** `backup.dir` (an absolute path, empty by default), editable in Configurazione → Backup in a native
      package only (`BV_PACKAGE` set; in the container the folder is the volume and the field is not shown), in the
      coverage map of 11.11 and, as a part of its own that an import on another computer can leave out, in the
      configuration archive of 11.3 [VERIFY: whether a path of this computer travels in the archive at all].
      `backupsDir()` returns it when set, `BACKUP_DIR` otherwise; nothing else learns where the backups are.
    - **Choosing**: a folder field checked before saving (it exists, BiblioViva can write there, the free space);
      "Tieni la cartella predefinita" confirms the default folder on purpose; the backups already made stay where they
      are, and the page says so with the old folder's path.
    - **Reminder**: the Amministrazione page (`/admin`) shows a box "Backup da configurare", with a button to
      Configurazione → Backup, while in a native package no folder has been chosen or confirmed, or (in every
      installation) the folder cannot be written (a USB drive unplugged) or the last automatic backup failed; the
      checklist page of 8.7 counts the same items. Colour, icon and text (§3.18).
    - **No rclone in the native packages**: the off-site part of the backups page is hidden there.
    - **Docs** (by the method of 9.5, Italian first, in the same commit; the owner is told to publish the site
      again): the step `backups.md` of the setup guide (the `windows` and `appimage` blocks: choose the folder,
      a USB drive left plugged in, a network folder; no off-site copy with rclone); the admin guide `make-a-backup.md`
      and a guide on choosing the backups folder; `first-steps.md` (the reminder in Amministrazione); the Aiuto
      problems ("Backup da configurare", the USB drive not plugged in, a network folder the service cannot write);
      `docs/config-reference.md` (`backup.dir`); `docs/navigation.md` (the box's link); `docs/deploy.md`; the shots of
      the reminder and of the folder field (the shots' server with `BV_PACKAGE` set).
  - Acceptance: unit tests for `backupsDir()` with and without the setting, the folder check (missing, not writable,
    full) and the reminder's conditions; e2e: the reminder shown and gone once a folder is confirmed (`BV_PACKAGE` set
    in the test server), the field absent without it; `bun run ci` green.
  - Depends on: 9.35, 9.56

- [ ] **9.60 A notice when a new version is out** (owner decision, Q152; required for 0.9.0; it finds releases once
  the public repository of 9.36 has them)
  - Context: the native packages and the container are updated by hand; the administrator should know that a release
    exists, and nothing should install itself.
  - Tasks: the server asks GitHub's API once a day for the latest release of the public repository (from
    `#lib/server/`, with a timeout, never from the browser: the CSP's `connect-src 'self'`), keeps the answer and
    compares it with its own version (a pre-release is announced only to a pre-release); Informazioni (`/about`) shows
    "È disponibile la versione X.Y.Z" with a link to the release notes and to the update guide of this installation
    (`BV_PACKAGE`: the Windows installer, the AppImage, the Debian package, or `update.md` for Docker), and the Amministrazione page repeats
    it in one line; nothing is downloaded or installed. Setting `updates.check` (on by default; editable in
    Configurazione, in the coverage map and in the configuration archive); off and hidden in the public demo; no error
    shown when GitHub does not answer. **Docs** (Italian first, in the same commit; the owner is told to publish the
    site again): `update.md` of the setup guide (how the notice looks and where it leads), the Informazioni page in the
    manual (`manual/screens/about.md`), `docs/config-reference.md` (`updates.check`), `docs/security.md` (the one request to GitHub, what it
    carries: nothing about the library), `docs/navigation.md` (the links of the notice), the shot of Informazioni with
    the notice.
  - Acceptance: unit tests (the version comparison, pre-releases, the kept answer, a failed request, the setting off,
    the demo); e2e with a mocked release: the notice on Informazioni and on Amministrazione, gone when the version is
    current; `bun run ci` green.
  - Depends on: 9.36, 9.56

- [ ] **9.61 The Windows installer signed by the SignPath Foundation** (owner decision, Q150; not required for 0.9.0;
  after the public repository of 9.36 and a first release with the installer, 9.6)
  - Context: an unsigned installer meets SmartScreen's warning and, for executables compiled by Bun, sometimes an
    antivirus false positive [VERIFY]. The SignPath Foundation signs open-source projects for free: an OSI licence,
    builds from CI, a manual approval of each release, multi-factor authentication for every member, a project already
    released in the form to be signed.
  - Tasks: the application to the SignPath Foundation (the owner); the `publish` workflow, run by hand (ADR-054), sends
    the installer and the executable to SignPath and attaches the signed files to the release after the owner's
    approval there; the code-signing policy page SignPath asks for (who builds, who approves, the repository) in the
    technical documentation; the guide drops the SmartScreen explanation, its mock and its Aiuto problem, in Italian
    and English [VERIFY: whether SmartScreen still warns until the certificate gains reputation]; the owner is told to
    publish the site again.
  - Acceptance: a release whose installer and executable carry the SignPath Foundation's signature (the file's
    properties on Windows, or `signtool verify`).
  - Depends on: 9.36, 9.57, 9.6

- [x] **9.67 The help button opens the page of the screen in sight** (owner request; required for 0.9.0)
  - Context: the help button (9.5b, 9.47) opened the reference page of the area's main screen: on Restituzioni,
    on Nuovo libro or on a patron's record it showed the page of Prestiti, of the catalogue or of the patrons, and the
    reader had to look for the right one.
  - Tasks: one table in `#lib/ui/help-links.ts` from each page of the app, by its SvelteKit route id
    (`/(app)/circulation/checkin`, `/(app)/patrons/[id]/edit`…), to the page of the documentation that explains it,
    with the anchor of its section where the screen is part of a larger page (Nuovo utente and Modifica utente in
    the patron's record, the page of one list in Stampe, one report, the archived notes, the one section of the
    settings by its key, the editor of a template); the reference page of the screen (`manual/<screen>/`,
    `admin/screens/<screen>/`) first, a guide where the screen has no page of its own but one guide explains it
    whole (each import, the classification editor, the calibration of the backs); the anchors are the headings'
    anchors in each language of the documentation, so the table keeps one anchor per language. The two help buttons
    of the shell (computer and phone) take the target of the current route; a page without an entry falls back to
    the area's page, as before. `docs/navigation.md` and the manual's README say it, both languages.
  - Acceptance: a unit test fails when a page of `src/routes/(app)/` has no entry, when a target page is missing
    from `docs/it/` or `docs/en/`, or when an anchor is not a heading of that page in that language; `shell.spec.ts`
    checks the link on Restituzioni, Nuovo libro and a patron's Modifica utente; `bun run ci` green.
  - Depends on: 9.5b (the table), 9.5 (the pages of the manual)

- [ ] **9.62 Debian: a `.deb` package with a systemd service** (owner decision, Q153, ADR-057; required for 0.9.0,
  carried out after 9.56 and with 9.59)
  - Context: a dedicated computer that stays on — a Raspberry Pi, a Linux PC in a cupboard — runs Docker today (8.7,
    `setup.sh`). The Docker daemon costs memory on a Raspberry Pi with 2 GB; a Debian package runs the executable of
    9.56 directly as a systemd service and is installed with the system's own tools. The container stays (the Tailscale
    sidecar, the `offsite` service, the public demo); the guide advises Docker with Tailscale (its compose
    file, with the Tailscale container, ready to copy) and the package on the local network (Q158); the measure below
    states what the package saves.
  - Tasks:
    - **Package** (`packaging/deb/`; `bun run package:deb` into `dist/`, with `dpkg-deb`, no other tool):
      `biblioviva_X.Y.Z_amd64.deb` and `_arm64.deb` from the executables `bun-linux-x64-baseline` and
      `bun-linux-arm64`: `/usr/bin/biblioviva`, the unit `/usr/lib/systemd/system/biblioviva.service`, and
      `Depends: yaz` (Debian's package supplies `yaz-client`: nothing of it is bundled). Tailscale is not in Debian's
      archive: the guide links its official page. Supported: Raspberry Pi OS 64-bit, Debian and Ubuntu releases whose
      glibc runs Bun [VERIFY: the oldest].
    - **Service**: the maintainer scripts create the system user `biblioviva` (no login, no shell) and the folders
      `/var/lib/biblioviva/{config,data,backups}` [VERIFY: the configuration under `/etc/biblioviva` instead]; the unit
      runs as that user with `Restart=always`, `NoNewPrivileges`, `PrivateTmp`, `ProtectHome` and `ProtectSystem=full`
      rather than `strict`, so that the backups folder chosen in 9.59 (a USB drive under `/media` or `/mnt`) can be
      written [VERIFY]; the service is enabled and started at the installation.
    - **Settings**: it starts in the local-network mode of 8.8 on port 8080 with the `small` profile, and the first-run
      wizard of the app is the first screen; `sudo biblioviva setup` (a subcommand of 9.56) asks the questions of
      `setup.sh` — network mode, port, hardware profile — writes `/etc/default/biblioviva` (the unit's environment
      file), runs `tailscale serve --bg http://127.0.0.1:<port>` in the Tailscale mode when the client is installed,
      and restarts the service; the profile stays editable from the admin UI like any setting.
    - **Update and removal**: a newer file installed with `apt install ./biblioviva_….deb` replaces the program and
      restarts the service; the maintainer scripts never touch the folders. `apt remove` and `apt purge` keep
      `/var/lib/biblioviva` (the guide says how to delete it by hand) [VERIFY: Debian policy for a service's data].
      **No APT repository** is built: the installation never updates itself, and the notice of 9.60 (`BV_PACKAGE=deb`)
      tells the administrator that a release exists and links to the update guide; a signed repository, which would
      update BiblioViva with the system's own upgrades, is left out on purpose.
    - **Window**: the browser of the computer, or of any device of the school's network; the package installs no
      launcher.
    - **Tests**: `lintian`; a job of the manual `ci` workflow (ADR-054) on GitHub's Ubuntu runners, amd64 and arm64
      (the arm64 runners are free for public repositories, §2.6), installs the package, runs the smoke test of 9.56
      against the service and goes through upgrade, remove and purge.
    - **Measures**: on a Raspberry Pi 4 with 2 GB, the load test of 9.28–9.29 with the container and with the package;
      the memory of the whole system, idle and under load; recorded in `docs/performance.md`, which decides what
      `choose-computer.md` advises on a Raspberry Pi.
    - **Docs** (by the method of 9.5, Italian first, in the same commit; the owner is told to publish the site and the
      home page again):
      - *Tecnica*: `docs/deploy.md` (the package, the unit, the folders, the environment file, `biblioviva setup`),
        `package:deb` in the READMEs' table of commands.
      - *Installazione*: `README.md`, `choose-computer.md`, `choose-network.md` and `material.md` with the package;
        the paths `deb-tailscale` and `deb-lan` and a `deb` block in each shared step they take (a Raspberry Pi is
        prepared with the `raspberry` block of `prepare-computer`, linked from the path), with `install` as `apt install`
        and `biblioviva setup` in place of `setup.sh`; a `deb` block in `update.md`, `move.md`, `restore.md`,
        `lan-to-tailscale.md` and `uninstall.md`.
      - *Aiuto*: `problems.md` (the service is not running — `systemctl status biblioviva` and `journalctl -u
        biblioviva` —, the port is taken, a USB drive is not mounted when the backup runs), `glossary.md` (pacchetto,
        servizio).
      - *Facts said elsewhere*: the READMEs, the home page, `docs/<lang>/features.md`, `publiccode.yml` and the site's
        strings name the package beside Docker.
  - Acceptance: on a Raspberry Pi 4 (an owner's check, recorded in `docs/STATUS.md`): `apt install ./biblioviva_….deb`
    brings BiblioViva up and a second device reaches it in both network modes; after a restart of the computer it is
    back; a backup, a download of the full archive and a restore work; a newer package keeps the data; `apt remove`
    keeps the folders; the measure is in `docs/performance.md`; `bun run ci` green.
  - Depends on: 9.56, 8.8

- [x] **9.63 The section Normativa of the documentation; the rules on the home page** (owner decision, Q154, ADR-059;
  required for 0.9.0)
  - Context: a school that adopts BiblioViva answers to the rules of the public administration (the study
    `docs/studies/adoption.md`): data protection, accessibility, open source, ICT security. The head teacher, the DSGA,
    the DPO and the Responsabile per la transizione digitale need the facts in one place, in their words, and a file
    they can keep with the school's records.
  - Tasks:
    - **Documentation**: a sixth section **Normativa** (`docs/<lang>/compliance/`, `/<lang>/compliance/<page>/`), before
      Tecnica in the top bar, written by the method of 9.5 (Italian first, English mirror; the kind «Normativa page» of
      `docs/writing-guide.md`), citing every rule that applies to a school adopting BiblioViva and how BiblioViva
      implements each (owner): `README.md` (what the section is for, why the rules apply — a state school is a public
      administration —, the table of every rule with what BiblioViva does, once that the decisions are the school's and
      its DPO's), `data-protection.md` (GDPR and D.Lgs. 196/2003: what BiblioViva stores, where,
      for how long, who sees it, what leaves the school; the ready texts for the record of processing, art. 30, and
      for the information notice, art. 13), `accessibility.md` (Legge 4/2004, the AgID guidelines, EN 301 549, the
      target WCAG 2.2 AA of Q147, with the technical page `docs/accessibility.md`), `open-source.md` (CAD art. 68–69,
      the AgID guidelines on acquisition and reuse, the licence, `publiccode.yml` and the Developers Italia catalogue,
      the exports), `security.md` (the AgID minimum ICT security measures, GDPR art. 32, the ACN rules on cloud
      services), `inclusion.md` (L. 170/2010, L. 104/1992), `school-inventory.md` (D.I. 129/2018, what BiblioViva
      records today), `other-rules.md` (the rules checked that do not concern BiblioViva, or only in part: the
      European Accessibility Act, NIS 2, SPID and CIE, pagoPA, copyright and the covers, the preservation of IT
      documents). `docs/<lang>/features.md` links the section.
    - **PDF**: the whole section as one PDF per language (`/<lang>/compliance/biblioviva-normativa.pdf`,
      `/<lang>/compliance/biblioviva-compliance.pdf`), printed by Chromium from a print page that `site:build` writes
      (`/<lang>/compliance/print/`: a cover with the release, the pages in the order of the section, each link written
      out); `bun run docs:pdf` (Playwright on `site:serve`) after `site:build`, a step of the Pages workflow; the
      section's first page on the site carries the download link.
    - **Home page**: after the section on the data that stay at school, a section on the rules (accessibility, data
      protection, open source in the PA, security), each in a sentence, with the link to the section Normativa and to the
      PDF.
  - Acceptance: the site builds the section in both languages with the same headings; the PDF opens and holds every
  page; the home page's mirror test; `bun run ci` green; the owner reads the Italian pages.
  - Depends on: 9.54, 9.55

- [x] **9.64 The school inventory of library books** (owner decision, Q155; required for 0.9.0)
  - Context: D.I. 129/2018 art. 31 counts the library's books among the school's inventoried assets: each item in
    chronological order with a progressive number, its origin, place, condition and value; a lost or worn-out item
    leaves the inventory by a decree of the head teacher; the assets are checked at least every five years
    (`docs/studies/adoption.md` §4). The library must hand the office what the office needs from it.
  - Tasks: optional and off by default (`catalog.inventory.enabled`), so the lean model stays the default; the price
    dropped by Q73 comes back as the copy's **value**, only with the inventory on. On the copy: **inventory number**
    (unique when set; the form proposes the next number after the highest numeric one), **origin** (a configurable list
    `catalog.inventory.origins`, by default purchase, gift, other) and **value** (euro, optional); the setting and the
    list in Amministrazione (Phase 11 completeness rule); the import and export columns (`#lib/shared/import-columns.ts`,
    optional); two reports, **copies withdrawn in a period** (inventory number, title, reason, value: the annex to the
    discharge decree) and **copies entered in a period** (what the office registers); the inventory number in the
    stocktaking report (9.8), for the five-yearly check; schema in the single migration (ADR-011), `docs/database.md`.
    The withdrawal of a copy keeps its date and reason on the copy itself (today the reason is only in the audit log,
    which is purged after `privacy.auditRetentionMonths`), so the list of withdrawn copies covers any period. The
    rule as read on the decree (art. 31: c. 1 lett. c the books, c. 2–3 the entries, c. 5–6 what is not inventoried,
    c. 9 the checks; art. 33 the discharge) is in `docs/<lang>/compliance/school-inventory.md`.
  - Docs: the page `school-inventory.md` and the table of the section Normativa (9.63) say what BiblioViva records now,
    the copy's fields in the manual, the setting in the administration pages, both languages.
  - Acceptance: unit tests (numbering, uniqueness, reports), the copy form and the two reports in Playwright on both
    projects; `bun run ci` green.
  - Depends on: 9.8, 9.63

- [x] **9.65 MARC export and import; the whole catalogue in the list** (owner decision, Q156; required for 0.9.0)
  - Context: a school chooses more easily a software it can leave, and comes more easily from another: Koha,
    SebinaNEXT, Clavis and the regional networks exchange MARC files (`docs/studies/adoption.md` §6). The parser and
    the UNIMARC map exist (`#lib/server/marc/`).
  - Tasks:
    - **The whole catalogue**: the catalogue list, which loads nothing until a filter is set (Q83), gets a button
      **Mostra tutti i libri** in place of the hint, so the whole catalogue can be seen and exported; the grid pages on
      the server as it does for a filter.
    - **Export**: UNIMARC and MARC21, in ISO 2709 and MARCXML, one record per title with its copies (995 in UNIMARC, 952
      in MARC21, the fields Koha reads), from the **Esporta** menu of every list whose rows are books or copies (the
      catalogue, the copies of a print list, the missing copies of a stocktaking campaign); the export engine of
      1.9.
    - **Import**: a MARC file (ISO 2709 or MARCXML, UNIMARC or MARC21, recognised from the file) in the catalogue
      import, under the rules of §3.22: the whole file validated first, the questions asked (a genre or a class
      missing, a code already in the catalogue), «Importa» only with zero errors, one transaction; the copies from
      995/952 with their barcodes, recognised by the format table (Phase 12).
  - Docs: the export formats and the import in the manual and in `docs/import/`; `open-source.md` of the section
    Normativa names MARC among the exports.
  - Acceptance: unit tests on the writer and the reader (a round trip keeps every field the catalogue has; a file of
    Koha and one of OPAC SBN as fixtures, synthetic); Playwright: show all, export, import a MARC file with a question;
    `bun run ci` green.
  - Depends on: 3.9, 7.3

- [x] **9.66 Accessible books** (owner decision, Q157; required for 0.9.0)
  - Context: school librarians are asked for the books a pupil with dyslexia (L. 170/2010) or with a disability
    (L. 104/1992) can read: high-readability editions, books in symbols (CAA), audiobooks, large print, tactile books
    (`docs/studies/adoption.md` §8).
  - Tasks: a configurable list `catalog.accessibleFormats` (by default alta leggibilità, in simboli (CAA), audiolibro,
    caratteri grandi, tattile), one or more per record; a filter of the catalogue list, a badge on the record, a column
    of the import and the export, a report by format; the list editable in Amministrazione; schema in the single
    migration (ADR-011), `docs/database.md`.
  - Docs: a line in the catalogue pages of the manual and in the settings, the page `inclusion.md` of the section
    Normativa, both languages.
  - Acceptance: unit tests (config, filter, import column); Playwright: a record marked and found by the filter;
    `bun run ci` green.
  - Depends on: 5.1

- [x] **9.68 A warning before an early renewal** (owner request, Q159; required for 0.9.0)
  - Context: a pupil sometimes asks to renew a book a few days after borrowing it, and the desk renews it without
    noticing; the owner wants the desk to stop and ask.
  - Tasks: the current period of a loan runs from its last renewal (or, never renewed, from the loan) to its due
    date, in days of `library.timezone`; a renewal is **early** when less than half of the period's days have passed
    (exactly half is not early). The renewal services answer an early renewal with the reason code `renewal_early`
    of Appendix I instead of renewing, unless the request carries the confirmation; the warning comes after the
    refusals (renewal limit, overdue block, hard due date) and only for a renewal that would move the due date; any
    account with `loans` confirms it, and the administrator's override does not skip it. Every place a renewal
    starts (the return desk, the loan desk when the copy is already lent to the same patron, the patron's loans,
    the lists of loans, the renewal of all the loans of a patron) shows a dialog in the middle of the page with
    what happened and the two buttons **Rinnova comunque** and **Annulla**; a renewal of several loans asks once,
    listing the early copies: **Rinnova comunque** renews every loan asked, **Annulla** none; the focus starts on
    **Annulla**, so a stray Enter of the scanner changes nothing. No setting: the rule is fixed.
  - Docs: the pages of the manual that describe renewals, both languages.
  - Acceptance: unit tests of the rule (half of the period exactly, odd periods, a renewed loan, the confirmation,
    the order with the refusals); Playwright on both projects: confirm and cancel at the desk and on the patron's
    page; `bun run ci` green.
  - Depends on: 4.5

- [x] **9.69 Non-Latin names in the search and the segnatura** (owner decision, Q169; required for 0.9.0; the part of
  14.9 that already touches Italian schools)
  - Context: pupils and authors with Arabic, Hebrew, Cyrillic, Greek or Asian names already appear in Italian
    schools. The search text split their words (the marks of Arabic and Hebrew became spaces: `إبراهيم` was
    searched as `ا براهيم`), the catalogue's full-text index did not match a word written with its marks against the
    same word without them, and the letters of the author in the segnatura kept only `A–Z`, so `Достоевский` or
    `نجيب محفوظ` gave a segnatura without them (rtl study §10).
  - Tasks: one fold of the search text, on write and on query, for the patrons, the wishes and the catalogue's index:
    every combining mark dropped, the Arabic letter variants and digits unified, the Latin results unchanged; the
    catalogue's index rebuilt when its definition changes; `author3` and `title3` by Unicode letters, the Latin ones
    unchanged, the Arabic article skipped, the Hebrew one in titles only (a Hebrew surname may begin with ה) [VERIFY
    with a native librarian]; names of Chinese, Japanese or Korean script give two characters.
  - Acceptance: unit tests (the fold: Arabic, Hebrew, Latin unchanged; the author's letters: Latin, Cyrillic, Greek,
    Arabic with the article, Hebrew, Chinese; `محفوظ، نجيب` gives `محف`); searching `احمد` finds `أحمد` and `كتاب` finds `كِتَابُ` among the
    patrons and in the catalogue, `jose` still finds `José`; `bun run ci` green.
  - Depends on: 5.1, 9.50

- [x] **9.70 Visits of the classes** (owner request, Q170–Q176; required for 0.9.0)
  - Context: in some primary schools the pupils do not go to the library by themselves: each class comes with its
    teacher on a fixed day of the week, gives back the books of the last visit and takes the next ones. The library
    needs the timetable of those visits, a desk that works class by class and, when it wants, loans that last from
    one visit to the next. Every other library keeps working as before: the feature is **off by default**
    (`circulation.classVisits.enabled`) and with it off no page, button, due date or notice changes.
  - Tasks: §3.8 "Visits of the classes". Configuration `circulation.classVisits` (`enabled`, `dueAt` rule|visit,
    `visitsPerLoan` 1–4) with its settings in Administration; tables `class_visit_slot`, `class_visit_skip`,
    `class_visit` and the loan event `due_change` (§4.7, §4.5), in the data part of the patrons; the pure module
    `#lib/shared/class-visits.ts` (the days a class visits, the nth visit after a day) and the service
    `services/class-visits.ts` (timetable and exceptions written by `admin`, the visits of a day, the due timetable,
    the day a late loan enters the notices, "Allinea le scadenze", the pupils of a class at the desk, the
    register); the due date of checkouts and renewals through `dueDateFor`; the overdue notices and their print
    (`dueToday`); the class upgrade and the archiving of a class empty the timetable; the daily housekeeping closes
    the visits left open. Pages: `/circulation/visits` ("Visite", a tab of the Prestiti area shown only while the
    feature is on: the visits of today, the weekly timetable, the cancelled and moved visits, the register; the
    administrator adds, edits and removes weekly visits, cancels or moves one, brings the due dates of a class into
    line); the checkout desk with `?visit=<class>` (the class beside the desk, "Stampa per l'insegnante", "Chiudi
    visita"); the timetable over the months of `/calendar` and the exceptions under theirs; "Visite di oggi" on the
    dashboard on the days a class comes; the line of the class upgrade. The seed gives every class of the first
    stage a weekly visit, so the demo shows the feature as soon as it is switched on.
  - Docs: a page of the manual (the visit at the desk, the timetable, the register) and one of the administration
    (switching the visits on, the due dates at the visits, the class upgrade), both languages; the overview of the
    features; `docs/navigation.md`, `docs/database.md`, `docs/config-reference.md`.
  - Acceptance: unit tests of the pure module (weekly and every-few-weeks rhythm, first week, closed days,
    cancelled and moved visits, the nth visit) and of the service (the refusals of the timetable and of the
    exceptions, due dates of checkouts and renewals in both modes, the hard due date, "Allinea le scadenze", the
    notices, the register, the class upgrade); with the feature off every existing test passes unchanged;
    Playwright (`class-visits.final.spec.ts`, it changes the shared configuration): the switch, the timetable
    written by the administrator, a visit at the desk from the roster to "Chiudi visita", the calendar and the
    dashboard, the phone-sized window, axe on the new page; `bun run ci` green.
  - Depends on: 4.3, 4.6, 7.1, 9.25, 9.52, 12.5

### Phase 10 — Post-v1 extensions (Koha-inspired; each needs owner approval)

- [ ] **10.1 Personal staff accounts from the admin UI** (`security.auth.mode = 'database'`: create/edit users, roles, reset password, must-change-password flag, per-user locale; config accounts keep working alongside) — Q20.
- [ ] **10.2 Email notifications** (SMTP config; the per-class "solleciti" of 4.6 sent to class teachers and overdue reminders to patrons with an email, pre-due reminders; `nodemailer` or Bun-native SMTP if available; the slip rendering of 4.6 is reused as the email body) — Q17 resolved: print only in v1, email planned.
- [x] ~~**10.3 Inventory / stocktaking mode**~~ — moved before the 0.9.0 release as **9.8** (owner decision).
- [ ] **10.4 Reading lists ("bibliografie") and purchase suggestions** (staff-managed lists per class or topic, printable and exportable; suggestions recorded by staff on behalf of patrons).
- [x] ~~**10.5 Visual designer for labels, spine bands and cards**~~ — moved to Phase 11 as **11.10** (owner decision).
- [x] ~~**10.6 PWA**~~ — moved before the 0.9.0 release as **9.9** (owner decision).
- [x] ~~**10.7 Pure-TypeScript Z39.50 client**~~ — dropped (Q25 resolved: the `yaz-client` wrapper is the permanent solution).
- [ ] **10.8 More metadata targets** (BnF SRU UNIMARC XML, Library of Congress SRU MARC21, other Italian Z39.50 targets from `z3950.targets`).
- [ ] **10.9 Fines** — only if ever required (Q15).
- [ ] **10.10 UNIMARC / MARCXML file import** (`.mrc`, `.xml` reusing `unimarc-map.ts`, items from 9xx local fields or generated barcodes) — Q31: future development, not needed for the Koha migration.
- [ ] **10.11 Smarter class pictures** (possible future improvements of Phase 13, Q107: not now) — face detection to find portraits in pictures without frames (an OpenCV cascade, about 1 MB more) and OCR of the names printed next to the photos to propose the patron in the drop-down (a new dependency, ADR).
- [ ] **10.12 Types of notable dates** (a possible later development of 9.25, Q125: not for 1.0) — configurable types of the calendar's notable dates (reading, deadline, contest, event…) with a colour and an icon each, a filter on the calendar page, their editor and archive part (Phase 11 completeness rule).

### Phase 11 — Configuration from the admin UI (required for 0.9.0)

**Required for the 0.9.0 release** (owner decision): carried out after Phase 8 and before Phase 9 (§0 rule 2), and the classification taxonomy editor is the **first** step. The configuration folder (§3.6) stays the single source of truth; the UI reads it, validates edits with the same Valibot schema, writes each section back to the file it comes from atomically (temp file + rename, previous version kept in `CONFIG_DIR/history/`), reloads the configuration and records the change in the audit log. Editing the files by hand keeps working.

**Completeness rule (owner):** at the end of the phase **every setting is editable from the admin UI**; no key of the configuration schema, no template, stock, image, report definition or language pack may remain reachable only by editing files. Secrets are not configuration: they stay in environment variables (`src/env.ts`) and are only shown as present/missing. The coverage map and its test (11.2, closed in 11.11) enforce the rule. The whole configuration also travels as **one archive** (export and import, 11.3), because it is many JSON files in a folder tree plus images (card backgrounds, pictograms for the spine bands, the library logo, template assets).

- [x] **11.1 Classification taxonomy** (first step, owner decision) — genres and the two-level non-fiction tree with drag-and-drop ordering, colour picker, pictogram upload (stored in `CONFIG_DIR/classification/images/`), Dewey map editor, preview of the spine band; reclassification impact shown before a code is removed. Being first, it builds the write-back plumbing every later editor reuses: `services/config-edit.ts` learns to write a section to the file it was read from (`classification.json` here), keeps the previous versions in `CONFIG_DIR/history/`, reloads and audits `config.<section>`; Administration gains the "Configurazione" entry with the taxonomy as its first page.
- [x] **11.2 Settings framework** — "Configurazione" area for `admin` showing every section with its current values, validation status and **the file it comes from** (§3.6); JSON view with schema-based errors; "Ricarica" and "Ripristina versione precedente" (the history of 11.1); per-section edit forms generated from the schema where possible; edits are written back to the fragment or folder that defines the section, never merged into `config.json`. Introduces the **coverage map** `#lib/admin/config-coverage.ts` (every leaf key of the schema and every kind of configuration file → the editor that handles it) and its unit test, with a list of what is still pending that the following steps empty.
- [x] **11.3 Configuration archive: export and import** (owner request) — "Esporta configurazione" downloads the archive of the configuration parts in the one archive format (§3.6: the files under `config/`, with the manifest): `config.json`, the section fragments, `calendar.*.json`, `labels/stocks/`, every template folder with its assets (cards, labels, slips), `classification/images/`, `branding/` (the library logo, 4.10), `reports/`, `i18n/` language packs; never `history/` and never secrets. "Importa configurazione" takes any archive of that format (a backup or "Esporta tutto" too: only its configuration parts are taken, an archive without them is refused) and **validates first** (§3.22): unpacked into a temporary folder with safe paths only (no absolute paths, `..`, links; size and file-count limits), loaded and checked exactly like the live folder (schema, fragments, stocks, templates, pictograms, reports, language packs), then a summary of the differences (files added, changed, removed; sections changed) and of the problems; "Importa" is enabled only with zero errors; the current folder is saved as a history snapshot, the new one swapped in atomically, the configuration reloaded, the audit written; the database is untouched. `fflate` (already pinned) builds and reads the zip; CLI twins `bun run config:export [file]` and `bun run config:import <zip> [--yes]`. Admin guide section in both languages.
  - Acceptance: unit tests (round trip of a full folder byte for byte, zip slip and link refused, oversize refused, invalid config or template reported with the file, history snapshot written, nothing changed when validation fails); e2e: export, change a value, import the exported archive, the value is back.
- [x] **11.4 Library, item types, sections, school year, special values, barcodes** — forms with inline validation; renaming a code shows how many items/patrons use it; the barcode settings (formats, counters, Code 39 option) with a preview.
- [x] **11.5 Circulation rules and calendar** — rule matrix editor (patron type × item type overrides), due-date mode, hard due date, overdue notices (`circulation.overdueNotice`), receipts; calendar editor with a month grid: click to toggle closed days, ranges with reason, holiday generator per year.
- [x] **11.6 Cards, labels, slips and stocks** — template selection per patron type, sheet geometry for cards, label stock editor with a live drawing of the sheet and the calibration print, default stock per label kind, slip template choice; template folders can be duplicated, renamed, deleted and their assets uploaded from the UI.
- [x] **11.7 Roles, permissions and staff accounts** — role editor over the fixed permission list; the shared staff accounts of `security.users` (create, rename, deactivate, **set a new password**, written as a hash); guard against removing `admin` from the last admin.
- [x] **11.8 Integrations, privacy, backup, security, appearance, performance, languages** — Z39.50 targets (with a "Prova connessione" button), metadata and cover providers with their flags, photo and cover formats and sizes, privacy, backup schedule and retention (with "next run" preview), session and login limits, theme, language and checkout idle time, the hardware profile with its overridable keys, language packs (upload a pack folder, validation report, remove).
- [x] **11.9 Reports library** — list of report definitions with validation, upload of new JSON definitions, "Prova" run with parameters.
- [x] **11.10 Visual designer for labels, spine bands and cards** (Q56, owner decision): drag-and-drop placement of fields, pictogram, barcode and images on the real stock or card geometry with live preview, plus direct HTML/CSS editing for advanced users (slips included); saves ordinary template folders in `CONFIG_DIR/{cards,labels,slips}/templates/`, so hand-written templates and designed ones are interchangeable; builds on the stock editor of 11.6.
- [x] **11.12 Granular backup, restore, export and import** (owner request) — every backup, restore, export and import offers **checkboxes to choose what it covers**, all granular: the library's data (patrons, catalogue with its copies, loans and their history, print lists, patron photos, covers, audit log) and every part of the configuration (the settings of each section, the classification with its pictograms, reports, card templates, label templates by kind — pair, barcode label, spine band —, slip templates, adhesive stocks, calendars, language packs, the logo). Applies to the configuration archive (11.3: export a selection; import only the selected parts of an archive, the others left as they are), the full export "Esporta tutto" and its restore (1.9b: a selection of data and configuration; the restore validates first, §3.22, and refuses a selection that would break references — e.g. loans without their patrons or copies — explaining what to add), and the backups page (a manual backup of a selection; restoring a backup chooses what to take from it). The selection is recorded in the archive manifest; every archive has the one format of §3.6, so the restore and the configuration import read any of them; the CLI helpers take the same choices (`--only`/`--except`). Acceptance: unit tests per part (round trip of each part alone, refusal of an inconsistent data selection, the untouched parts byte for byte unchanged); e2e: export only the templates, change a template and a setting, import the archive with only templates selected, the template is back and the setting is not.
- [x] **11.13 Appearance: library name and more colour sets** (owner request; one style, colour sets only: no separate accent colour, owner decision) — the library's name, set in the first-run wizard, is edited on the Appearance page next to the logo (it stays in the `library` section form too); six more colour sets beside the nine of 2.3a (fifteen), generated the same way (colours only, contrast-checked). Every setting is in the coverage map, editable from the UI and part of the configuration archive. Acceptance: unit tests (palette, contrast of every set, manifest), e2e (rename the library and see it in the shell, on the dashboard and in the manifest; the archive round trip changes it too).
  - Depends on: 11.2, 2.3a

- [x] **11.14 Generated pictograms for the spine bands** (owner request) — the pictograms the library uses today were given as an example only and must not be in the repository: `docs/reference/classification/koha-pictograms.png` is removed and the reference printout `docs/reference/labels/koha-etichette.png` keeps its layout with the symbols masked. New pictograms are generated for every genre and every non-fiction hundred by `bun run pictograms:generate` from Lucide icons (ISC, already a dependency): a disc in the node's colour, a dark outline and a white or dark symbol chosen by contrast, legible in black and white; written as SVG into the shipped `config/classification/images/` and referenced by `classification.json`. They are ordinary files of the configuration: replaced from the classification editor, exported and imported with the classification part. Acceptance: generator test (one file per genre and hundred, valid SVG, no script), the label and spine band previews show them, visual snapshot of the pair sheet updated.
  - Depends on: 11.1, 3.8

- [x] **11.15 Configurable dashboard** (owner request) — every section of the dashboard can be switched on or off for the installation (`ui.dashboard`: `quickActions`, `tiles`, `inventory`, `installHint`, `dueThisWeek`, `todayActivity`, all on by default; the labels card and its `pendingLabels` switch went in 9.13 round 1, the labels tile opens the printing dialog), from a "Dashboard" card of the Appearance page with one switch per section; the **quick actions come first**, right under the page title, then the tiles, the stocktaking in progress, the install hint, the loans due this week and today's activity (one of the last two alone takes the whole width). A section switched off is not computed on the server either. Permissions still decide what each account sees inside a section. The setting is in the coverage map, editable from the UI and part of the configuration archive (settings of the `ui` section). Acceptance: unit tests (default, sections not computed when off), e2e (switch sections off and on, quick actions first, round trip through the archive).
  - Depends on: 4.9, 11.2

- [x] **11.16 Drawing and code always in step** (owner request) — every card and label template, the built-in ones included, opens both in "Disegno" and in "Codice", and a change made in one is what the other shows: nothing is ever lost or dropped by switching. **The HTML files of the faces are the only source**; there is no separate layout file. An *element* is a direct child of the face's root element (or of the file, when the file has no single root); it carries its place and size in millimetres and its look in its own `style` attribute (`position: absolute; left; top; width; height` and font, size, bold, italic, capitals, alignment, colour, border, background), so the file reads the same way the panel does. The designer reads the files into elements — field, fixed text, barcode (`class="bv-barcode"`, sized by a base rule the template engine adds to every template), photo, pictogram, image of `assets/`, box, and **free HTML** for anything else (its content edited as code from the panel, the box still moved, resized and styled on the canvas) — and writes back only the elements that changed, keeping every other byte of the files: attributes, comments, Mustache sections, style declarations it does not know, `style.css`, `template.json`. Elements without a place in their `style` (placed by `style.css` or by the normal flow) are drawn where the preview shows them, measured in the preview frame; the first move on such a face fixes all of them where they are, writing the measured places into the HTML, so nothing jumps. Moves and sizes snap to a grid chosen from a drop-down above the canvas (none, 0.5, 1, 2, 2.5, 5, 10 mm, 2 mm by default; drawn over the face line by line, where the moves land, the arrow keys move by one step). Label **variants** by cell height are faces of their own (the full and the compact layout, each previewed on a stock of the template that selects it), so a save never drops `variants`. The built-in card `default` places each element in its own `style` and prints as before (visual baselines unchanged); the built-in labels `pair-default`, `spine-default` and `barcode-default` keep their flow layout, which adapts to the width of every stock, and are drawn from the preview's measures until their first move (the compact spine sticker keeps its Mustache sections inside its elements). A `design.json` in a template folder is not read, and the next save removes it. `docs/templates-authoring.md` describes the form; CLAUDE.md gains the rule.
  - Tests: reading and writing back every built-in template unchanged byte for byte, and hand-written samples with sections, comments and unknown declarations; the kind of each element; an edit touching only its element; fixing the measured places (designer state in the browser project); e2e: a copy of the built-in card moved and restyled in the drawing, changed in the code, the change seen in the drawing, saved and reopened; a compact label face fixed by a move without losing the variants.
  - Depends on: 11.10

- [x] **11.17 Card backgrounds and three ready-made cards** (owner request; required for 0.9.0) — the illustrations the owner chose (41 of them, made for BiblioViva, cleaned, made exactly rectangular and enlarged to 300 dpi) ship in `config/cards/backgrounds/` (WebP, `backgrounds.json` with each one's orientation), each one the card plus 3 mm of bleed on every side. The card designer offers them for a face's background ("Scegli uno sfondo": a dialog with those of the face's orientation, shown cut as on the card) and copies the chosen one into the template's `assets/` as `background-<name>.webp`, written with `background-size: calc(100% + 6mm) calc(100% + 6mm)`; "Carica un'immagine" uploads a picture of one's own into `assets/` (written with `cover`). Three card templates are always shipped: `default` (the library's card as adjusted by the owner, background D4 on the back), `fronte-retro` (horizontal, text on both sides, background C8) and `verticale` (a portrait card, `cardMm` 53.98 × 85.6, background H5); the previous back picture goes. A sheet of portrait cards takes the rows that fit the page. **The size of each card is its own**: the designer's "Formato della tessera" (width, height, rotate, back to the default) writes `cardMm` in the template's `template.json` (the rest of the file kept), and the faces are drawn at that size; without it a card takes `cards.cardMm` of the configuration. **Crop marks** in place of the red outline: every cut line of the cards is extended into the paper's margins and the gaps between the cards by a short black line 1 mm away from the card (on the page of the fronts when printed on both sides), the fold of a side-by-side unit the same way, dashed; `cards.sheet.cutMarks` and `foldMarks` on by default, `cutLines` null by default; every template follows the configuration. D4 is made 8 % smaller, a little low, with a frame of its edges' colours, so the feather no longer touches the top of the card.
  - Acceptance: unit tests for the backgrounds list, the copy into `assets/` and the background with bleed read and written by the designer, for the portrait sheet, the crop marks (never over a card, in the margins and the gaps) and the size written into `template.json`; e2e: the designer's gallery (the face's orientation only), a shipped background and an uploaded picture on a face, a card's size set, turned and taken back; the shipped templates listed and printable, the sheets' visual baselines with their marks; `bun run ci` green.
  - Depends on: 11.16

- [x] **11.11 Completeness check** (owner rule) — the pending list of the coverage map is empty and its test fails on any new schema key or file kind without an editor; the admin guide, the setup guides and the first-run wizard summary no longer ask anyone to edit a JSON file (hand editing stays documented in `config-reference.md`; the sweep of the admin and setup guides is done with 9.5, after the owner's UI adjustments — owner: no manual or site work before then); e2e round trip: change one value in every editor, export the archive, restore the previous version, import the archive, every value is back.

### Phase 12 — Configurable barcodes and school structure (required for 0.9.0)

**New part of the project** (owner decisions, Q90–Q102), designed in `docs/studies/barcodes-and-school-classes.md` (the study keeps the survey of practices around the world, the alternatives and the estimates; this phase is what was chosen). It replaces the fixed formats of §3.7 and the fixed school structure of Q12 (`library.schoolType`, `library.maxClassYear`, `library.sections`, `patron.class_year`/`section`, the reading class `1…maxClassYear`) with configuration chosen in the first-run wizard and editable later, following the practice of Italian and foreign schools and libraries. Required for 0.9.0 and carried out **after Phase 11 and before the remaining steps of Phase 9** (Q98), so the hardening, documentation and release cover it. Before 1.0 there is no compatibility layer (Q95): the single migration is regenerated (Q82), the built-in reports, seed and tests are rewritten, nothing keeps the old column names alive. The Phase 11 completeness rule applies to every new key (editor, coverage map, configuration archive).

**Barcode rules (Q90–Q93):**

- A format is a **pattern of fixed-width tokens**, never a free regex: `YYYY`/`YY` (calendar year of creation in `library.timezone`), `N…N` (zero-padded counter, restarting every year when the pattern has a year), `C` (the check character, anywhere in the pattern, computed over the digits of the payload in order), `{lib}` (the optional library code `barcodes.libraryCode`: supported, not used by this library), digits and `-` as literals, upper-case letters as quoted literals (`'T'`), never `I`, `O`, `Q`.
- Check characters: **`luhn`** (digit), **`damm`** (digit; catches every single error and every adjacent transposition), **`mod23`** (a **letter**: the payload's value mod 23 mapped onto the 23 letters without `I O Q`, the scheme of the Spanish DNI letter on a safer alphabet; catches every single-digit error, every adjacent transposition and every jump transposition). Others considered in the study (Verhoeff, EAN, ISO 7064 variants, the codice fiscale letter) are not shipped.
- **Never confused (owner rule, Q90):** a pair of formats is accepted only when (1) no string is valid for both kinds, also after the scanner repairs (dash lost or replaced, layout table) and also against the other kind's legacy and retired formats and ISBN/ISSN/EAN; the decision never relies on the check character's value; and (2) a person can tell them apart by at least one visible sign: a **length difference of at least 2 characters**, a **letter (check or literal) in a different position**, or a **different separator pattern**. The editor, `config:check` and the startup validation refuse a pair that breaks the rule and show two example codes that would be confused.
- New default formats (Q91): copies **`YYYY-CNNNN`** (year, dash, check character, 4-digit counter: `2026-E0267` with the letter, `2026-70267` with a digit), cards **`CNNNNNN`** (check character and 6-digit counter: `U012345`); the check algorithm is a choice for both, the **mod-23 letter** by default (Q92), so the defaults read `2026-E0267` and `U012345`. Legacy codes (plain counters, `YYYY-NNNN`, 10-digit zero-padded cards) and any format generated earlier keep working everywhere (recognised, looked up, validated); only new copies and cards get the new format; numbers are never reused.
- Scanner repair tables per keyboard layout (`barcodes.keyboardLayout`: `it`, `es`, `de`, `fr`, `uk`, `us`), Q93.

**School structure rules (Q94–Q97, Q99, Q100, Q102):**

- **Levels** (configuration, `school.levels`): an ordered list, each with a stable `code`, a short `label` (`1ª`, `CM1`, `6e`, `Year 7`, `III`), a full `name`, a `stage` (infanzia, primaria, secondaria-I…) and a `next` level (default: the following one; `null`: the pupil leaves the school). Infanzia is a stage like the others; an **istituto comprensivo** is one list with three stages, and the step from the last primaria level to the first secondaria level is a promotion, not a departure.
- **Groups** (data, not configuration — Q94): a class or section is **its own object in the database** (`class_group`), no longer two attributes of the patron. A group has a name (`B`, `Coccinelle`, `Oak`) and the level or levels it hosts (more than one = a **pluriclasse**/composite class); a student belongs to one group and has their own level (one of the group's levels). Groups are **persistent cohorts** (Q100): at the class upgrade the group advances with its pupils (`3 B` becomes `4 B`), and a group whose pupils leave is archived, never deleted. Groups are created, renamed, re-levelled and archived **only by `admin`** (Q99); whoever manages patrons only picks an existing group.
- **Teacher groups** (Q100, Q102): teachers belong to a group too, of a special kind (`class_group.kind = teachers`): it hosts no level, the class upgrade and the student synchronisation never touch it, and its name is its label (`Docenti`). The wizard creates one (`Docenti`); `admin` may add others (e.g. `Docenti primaria`, `Docenti secondaria` in a comprensivo, with an optional stage for the filters). A student is always in a student group and a teacher in a teacher group.
- **Class label** from a configurable template (`school.classLabel`, default `{level} {group}` → `3 B`, Q94); one shared function builds it everywhere (screens, cards, slips, notices, exports, reports).
- **History is a photo** (Q95): loans store a snapshot of the class as it was (level code and position, stage, group name, label) that **never changes**, not even when a group or level is renamed; reports on live data (current patrons and groups) follow the renames.
- **Reading levels** of books (Q96) are an **independent scale** (`classification.readingLevels`: code, label, shelf mark printed in the call number), not the school levels: the presets propose one level per class for primaria (1–5) and none for infanzia and secondaria, where several levels make little sense; the scale stays editable.
- **Presets** (Q94): Italian by default (`it-infanzia`, `it-primaria` (default), `it-secondaria-I`, `it-secondaria-II`, `it-comprensivo`) and ready presets for other countries (France, Germany, Spain, United Kingdom, USA, Poland, generic), each one an ordinary editable configuration once chosen. The facts of every foreign preset are checked against an official source before it ships (`[VERIFY]` items of the study).
- Student import (Q97, Q115): the class is one column `class` matched against the labels of the existing classes, or two columns `level` + `section` resolved to a level and a group (9.19).

**Steps:**

- [x] **12.1 Barcode format engine** — `#lib/shared/barcodes/` replaces `barcodes.ts`/`luhn.ts`: pattern parser and generator, the three check algorithms with published test vectors, `compareFormats(a, b)` (structural disjointness and the visible-sign rule, returning the colliding examples), the keyboard repair tables; `#lib/shared/scan.ts` becomes table-driven: `normalizeScan` and `recognise` take a **format table** compiled from the configuration (current, retired and legacy formats of each kind, plus ISBN/ISSN/EAN), which the client receives with the layout data so `BarcodeInput` and the camera scanner keep recognising locally; a separator is restored only when exactly one format matches.
  - Acceptance: unit tests per algorithm (vectors; every single error and adjacent transposition detected by `damm` and `mod23`), per token, for `compareFormats` (accepted and refused pairs, each refusal with its example), and a generated test that produces 10 000 codes of each kind for every preset and checks each is recognised as its own kind only, with and without the mishaps of every layout; desk, inventory, catalogue search and camera keep their behaviour on legacy codes.
  - Depends on: 11.4

- [x] **12.2 Barcode configuration, generation and editor** — `barcodes` section reshaped: `libraryCode`, `keyboardLayout`, `item` and `patron` each with `format` (`pattern`, `check`), `retired[]`, `legacy[]` (declared legacy shapes with their lengths, proposed from what the database holds), `symbology`, and `counterStart` for cards; the literal keys (`totalDigits`, `checkDigit`, `pattern`, `yearSource`, `acceptLegacy`) go. Counters named per format (`sequence`), "continue after the highest existing code" for any pattern; a **cross-table guard** (a new card number may not be an existing copy barcode and vice versa: creation, import, manual edit); catalogue, patron and loan imports validate codes against the format table (a code of the other kind is an error with its explanation). Administration → Codici a barre: preset choice (the new defaults, today's `YYYY-NNNNC` + 10 digits, letter prefix, Codabar 14 as in the study), the pattern editor behind "Avanzate", ten example codes per kind, the verdict of the rule ("copie e tessere non si possono confondere" or the two colliding codes), a "Prova un codice" box running the recognition table, the next code of each kind, the retired and legacy formats with their counts; changing a format moves the old one to `retired` and is audited. Coverage map and configuration archive updated; §3.7, §4.2–4.3, Appendix A, `config-reference.md` and the CLAUDE.md barcode rule rewritten.
  - Acceptance: unit tests (schema, counters per format and per year, guard, imports, preview without burning numbers); e2e: change the copy format, catalogue a book (new format), check out an old copy (legacy) and a card in the old format, the editor refuses a confusable pair and shows the example.
  - Depends on: 12.1

- [x] **12.3 School structure: configuration and database** (carried out with 12.4, 12.5 and 12.7 as one change: the old columns could not go one screen at a time) — `school` section (`preset`, `levels[]`, `classLabel`, `groupWord` (`Sezione`, `Form`, `Klasse`…), `onPromotion` per stage boundary, default keep within a stage and ask across stages) replacing `library.schoolType`, `library.maxClassYear` and `library.sections`; validation (unique codes, existing `next`, no cycles, labels that compose without ambiguity). Presets as JSON files under `config/school-presets/` (built in, read from the application like the reports, ADR). Database (single migration regenerated): `school_level` mirrored from the configuration at startup and on reload (code, position, label, name, stage, next), **`class_group`** (id, `kind` `students` | `teachers`, name, `stage` (teacher groups only, optional), created_at, archived_at, notes) and **`class_group_level`** (group, level; student groups only), `patron.class_group_id` (students and teachers, the kind matching `patron_type`) and `patron.level_code` (students only, one of the group's levels) in place of `class_year`/`section`, loan snapshots `level_snapshot`, `level_position_snapshot`, `stage_snapshot`, `group_snapshot`, `class_label_snapshot` in place of `class_year_snapshot`/`section_snapshot`, a view `patron_class` (patron, level, positions, group, stage, label) for reports. `#lib/shared/school.ts`: `classLabel`, `compareClass` (level position, then group order), level navigation; every place that builds a label or sorts classes today (study §B1) uses it. `docs/database.md` updated (diagrams, tables).
  - Acceptance: unit tests (schema and validation of every preset, mirror on reload, labels and ordering for Italian, French, German, Polish, pluriclasse and teacher-group cases, kind of group matching the patron type, snapshots unchanged after a rename); `config:check` on every preset.
  - Depends on: 11.4

- [x] **12.4 Groups and patrons** (with 12.3; the patron list filters by year and class — the stage filter comes with the comprensivo demo of 12.8 —; a level in use cannot be removed from the configuration, the planner that moves its pupils and classes is left to 12.9) — Amministrazione → **Classi** (permission `admin` only, Q99): list of student groups by stage and level with pupil counts and of teacher groups with their counts, create (one or many: "da 1 A a 5 D"; a teacher group by name), rename, set the levels of a pluriclasse, archive an empty group; the patron form (permission `patrons`) picks an existing group of the right kind — a teacher gets the default teacher group unless another is chosen — and, for a pluriclasse, the pupil's level; filters by stage, level and group in the patron list, the census, card printing (`/print/cards?group=`), print-list quick filters and loan lists (no single-digit parsers left); the student import resolves the `classe;sezione` columns to a level and an existing group (an unknown pair is an error listing the valid classes, §3.22; groups are not created by the import), teachers in the file go to the default teacher group; exports use the label and the codes. Removing or renaming a level in the configuration is planned like the section rename of 11.4 (counts, where the pupils and groups go), the loans untouched. `docs/navigation.md` updated.
  - Acceptance: unit tests (group service, admin-only access, validation of patrons against groups, kinds and levels, import resolution); e2e: create classes and a second teacher group, add a student to a pluriclasse with their level and a teacher to the new teacher group, filter and print cards by class, import a register file; an account without `admin` cannot open Classi.
  - Depends on: 12.3, 2.6

- [x] **12.5 Class upgrade on levels and groups** (with 12.3; an empty class stays at its level, so the new first classes can be made before the upgrade; the final e2e runs on the seeded primaria, the comprensivo one comes with the demo data of 12.8) — `/admin/rollover` rewritten on the new model: each group advances to the `next` of its levels (a pluriclasse: each pupil's level advances, pupils whose new level the group does not host are listed to be placed in another group); the last level of the school makes leavers (anonymized after confirmation, as today, Q32); across stages (5ª primaria → 1ª secondaria in a comprensivo) the pupils stay and the operator chooses or creates their new groups (`onPromotion: ask`); within a stage the group is kept (default) or cleared by configuration; per-pupil exceptions (repeat, change group) as today; groups emptied by leavers are archived; teacher groups and teachers are never touched. Backup guard, 180-day confirmation and audit kept.
  - Acceptance: unit tests on the transition matrix (promote, repeat, change group, pluriclasse, stage boundary, leaver confirmed and unticked, leaver with open loans blocks) for the Italian presets and one foreign one; `*.final.spec.ts` e2e on the seeded comprensivo.
  - Depends on: 12.4, 7.1

- [x] **12.6 Reading levels** (carried out before 12.3: it frees the books from `library.maxClassYear` before that key goes) — `classification.readingLevels` (code, label; the code is the shelf mark printed in the call number) replaces the `1…maxClassYear` range, edited with the classification (options tab) and mirrored into the table `reading_level` for the reports; `biblio.reading_level` and `item.reading_level` (text codes) replace `reading_class`; `classification.fictionByClass` stays the switch and `classPerItem` keeps its meaning; pickers, batch edit, reclassification, catalogue filters, call-number suggestion (`{{class}}` = the shelf mark, `B 4 DEL`), labels, catalogue import and the Koha mapping of `items.location` through the shelf marks; removing a level is planned (counts, replacement) like the taxonomy edits of 11.1.
  - Acceptance: unit tests (scale validation, call numbers, import mapping, removal plan); e2e: add a reading level, classify a book with it, print its pair label.
  - Depends on: 11.1

- [x] **12.7 Reports, notices, cards and slips** (with 12.3; the built-in reports run on the seeded primaria, on a comprensivo with 12.8) — report parameter types `level`, `stage`, `group` (replacing `classYear`, `section`), report context from the configuration and the groups; the built-in reports that use classes rewritten on the `patron_class` view (live data) or on the snapshots (history); overdue notices grouped by the current class with `compareClass` order, teachers by their teacher group after the classes (today's single `Docente` group); card and slip fields `patron.class_label`, `patron.level_label`, `patron.level_name`, `patron.group`, `school.groupWord` (the default card prints `{{school.groupWord}} {{patron.group}}`, unchanged look in Italy); `docs/templates-authoring.md` and `reports-authoring.md` updated.
  - Acceptance: every built-in report runs on the seeded comprensivo; rendering tests of the card, slip and notice fields; the overdue notice visual snapshot unchanged for the Italian default.
  - Depends on: 12.4, 12.6

- [x] **12.8 First-run wizard and generated demo data** — new wizard steps **before the demo-data question**: "Scuola" (country and school type → preset; levels, groups to create — e.g. sections A–D, plus the teacher group `Docenti` —, reading levels, class label shown as a preview and editable later) and "Codici" (the copy format and the card format each chosen apart among the ready-made ones, the recommended one proposed for both, check character, scanner keyboard layout — following the language chosen in the first step until the operator picks one —, with example codes and the verdict of the rule). The demo data are **generated** from these choices (instead of the fixed classes `1…5`, sections `A…D` and fixed formats of the first `db/seed.ts`): the seed takes the configuration — levels, groups (pluriclassi included when the preset has them), reading levels, item types, barcode formats, names from the faker locale of the country — and stays deterministic; `bun run db:seed` and `dev:reset` use the development configuration the same way. The summary lists the choices.
  - Acceptance: e2e: wizard with `it-comprensivo` and letter check characters → demo data whose classes, reading levels, copy barcodes and card numbers follow the choices; a second run with a foreign preset; seed tests per preset (deterministic, valid against the configuration); the class upgrade (`*.final.spec.ts`) and every built-in report on a seeded comprensivo (left from 12.5 and 12.7).
  - Depends on: 12.2, 12.5, 12.6, 12.7, 1.11

- [x] **12.9 Closure** — the planner for removing a level in use (counts, where its pupils and classes go, left from 12.4); §3.7, §3.17, §4 and Appendix A describe the new model only; ADRs in `docs/DECISIONS.md` (pattern language and check characters, groups as data, presets as built-in files); `config-reference.md`, `docs/database.md`, `docs/navigation.md` complete; admin guide sections (it/en) on codes, classes and the class upgrade written with the 9.5 sweep; the coverage map has no pending entry; CLAUDE.md product rules (barcodes, school structure, reading class) rewritten.
  - Acceptance: `bun run ci` green; the configuration archive round trip covers `barcodes`, `school` and `classification.readingLevels`; the study is marked as implemented.
  - Depends on: 12.1–12.8

### Phase 13 — Photo census from class pictures (required for 0.9.0)

**New part of the project** (owner request, Q103–Q109). Patron photos arrive in four ways: imported one file per patron (3.9b), taken with the camera or uploaded from the patron's page (2.3), photographed one after the other in the census (2.4), and — new with this phase — **imported in bulk for a class or a list from a scanned or photographed picture with many faces**: the sheet of portraits the school photographer delivers, the class's cards laid on a table, a page of ID photos (Q104). Group photos without frames are out of scope: there is no face detection (Q104, Q107). This phase lets the operator upload such a picture, finds the photo frames in it and assigns each frame to a patron with one drop-down per photo. It builds on the class as an object of Phase 12 (`class_group`) and on the patron print lists (2.8), and runs **after Phase 12 and before the remaining steps of Phase 9** (Q103), so the operator guide and its illustrations (9.5) cover it. The demonstration uses `docs/reference/demo/class-cards.jpg` (ten cards of synthetic cartoon faces, four without a name) on the seeded class without photos (step 1.2: class 2 C; the group generated in its place by 12.8).

**Workflow (owner):** Censimento foto → choose the class **or the patron list** → "Da un'immagine" → upload (or take) the picture → automatic processing → **list of the photos found, each with a drop-down to pick the patron** → "Salva le foto". One patron per photo and one photo per patron.

**Rules:**

- **Census targets: classes and lists** (Q108, owner): the census (camera and picture alike) lets the operator choose among the classes (teacher groups included) **and the patron print lists** (2.8), and offers **only those with at least one patron without a photo**. The census and the print lists share one notion of "a set of patrons" (a class or a list → its active members), factored out of the two (`services/patron-sets.ts`), so the progress counter, the "senza foto" filter and the drop-down candidates are computed once.
- A **class picture** (`class_photo_sheet`) belongs to one class (`class_group`) **or** one patron list (`print_list` of kind `patrons`), exactly one of the two; each can have **several** pictures (a sheet per half of the class, a second sheet for latecomers). The original file is kept **until the class upgrade** (Q106): the upgrade (12.5) deletes every class picture, after the backup it already requires; a picture of a list also goes when its list is deleted. Until then the assignment can be finished later, by another operator or on another device.
- **Detection** finds the rectangular photo frames in the picture: portrait-shaped quadrilaterals (height/width between `photos.sheet.minAspect` and `maxAspect`, default 1.0 and 1.6, Q105), not nested in one another, of plausible size relative to the picture and to each other, slightly rotated or in perspective (cards photographed on a table). It runs **in the browser with OpenCV.js** (already vendored and lazy-loaded for the covers, ADR-022; no new dependency), reusing the candidate scoring of `#lib/vision/dewarp.ts` (side contrast, refinement onto the edges) generalised from "the best quad" to "every good quad". Frames are listed in reading order (rows top to bottom, then left to right). The browser sends only the corners: the **server** straightens each frame (a perspective transform in plain TypeScript, `#lib/server/images/warp.ts`) into a photo of exactly the configured size and keeps it next to the picture, so the crop the operator sees is the photo the patron gets. Face detection, OCR of the printed names and any server-side image analysis are **not** part of this phase (Q107; listed as possible future improvements in 10.11).
- **Correction before assignment:** the picture is shown with the frames drawn and numbered; the operator can drag a corner, delete a false frame or draw a missing one (two taps or a drag), and the crop updates. On a phone the same screen works in full-screen with the 44 px handles of the cover capture.
- **Assignment:** next to each crop a drop-down lists **only the patrons of the chosen class or list** (Q108; alphabetical; those without a photo first, marked; those with a photo show a thumbnail and "ha già una foto"); a patron outside it is reached by adding them to a list, not from the drop-down. A patron already chosen for another frame of the same class or list (in any of its pictures) is shown disabled with that frame's number; "Nessuno" leaves the frame unassigned and "Ignora" hides it. Choices are saved as **drafts** as they are made (the list survives a reload) and nothing touches the patrons until "Salva le foto".
- **Saving** follows §3.22: a summary first (N photos to save, M of them replace an existing photo, listed with the old and new thumbnails, a confirmation for the replacements), then one transaction that stores each crop as the patron's photo through the same service as the camera census (`savePatronPhoto`: configured size and format, metadata dropped, audit `patron.photo_upload` with the source `class_sheet`, no names in the log); the frames become "saved" and keep their patron. The progress counter of the class or list ("12 di 14 con foto") updates like in the camera census.
- **Privacy** (§3.13): the class picture is personal data of minors, often with names printed. It lives under `DATA_DIR/uploads/class-sheets/<sheet>/` with the photos of its frames (re-encoded, EXIF/GPS removed, longest side capped by `photos.sheet.maxPixels`, Q105), is served only through an authorised media route, travels with the "patron photos" part of backups, exports and restores (11.12), and is deleted at the class upgrade (Q106). **Anonymizing a patron** (2.9) during the year **paints over every frame assigned to them** in the stored pictures (a solid grey a little beyond the frame, irreversible) and erases the frame's photo, so the face no longer exists anywhere while the picture stays with its class or list (Q106; the frame becomes `erased`). The photo file goes inside the removal's transaction; the painting, which decodes and encodes the picture, runs right after it, and the picture route, the backups and the exports run it too before they read a picture. The confirmation of the removal says how many frames are covered. "Elimina immagine" removes the picture and its frames at any time; photos already saved stay on the patrons.
- Permission **`patrons`** (like the census).
- **Limits are configuration** (Q105, owner: configurable values): `photos.sheet` — `maxUploadBytes` (default 32 MB, a picture of the whole class is larger than a portrait), `maxPixels` (longest side stored, default 4 000 px), `maxFrames` (default 60), `minAspect` and `maxAspect` (1.0 and 1.6: the photos of the demo cards measure 1.10–1.18, too close to the 1.1 first proposed) — validated by the schema, edited in the photos editor (11.8), in the coverage map and the configuration archive (Phase 11 completeness rule).
- **Labels match the page they open** (owner): the patrons area tab says "Censimento foto", like the page, the dashboard tile and the quick action. Survey of the same mismatch elsewhere, fixed with 13.3: the area tabs "In prestito" (page "Libri in prestito") and "Desideri" (page "Lista desideri", in the desk and catalogue areas), and "Modelli" in the print templates area where every page and the administration card say "Template di stampa" (two words for one thing). The tabs inside the Importazioni and Configurazione areas ("Catalogo" for "Importa il catalogo", "Cronologia" for "Cronologia della configurazione") shorten a title the area already explains and stay as they are.

**Steps:**

- [x] **13.1 Multi-frame detection** (three clear sides are enough — a white shirt on white paper leaves no bottom edge —, and a frame whose clear side goes on past a corner is one cut short) — `#lib/vision/frames.ts`: `detectFrames(cv, image, options)` → frames `{ quad, score }[]` in reading order, built on the passes and the `sideContrasts`/`refineQuad` scoring of `dewarp.ts` (shared helpers moved, not copied): every convex quad with portrait proportions and all four sides above the contrast threshold, nested and overlapping duplicates merged (the inner photo of a card wins over the card, the tile over the grid cell), outliers by size dropped (a frame much smaller or larger than the median of the others), a frame lying almost wholly inside one at most 2.5 times its size dropped as a detail of that photo; on a scan (`SCAN_DETECTION`) only rectangles drawn by long straight edges, upright or turned by any angle up to 45° (9.26, Q126: the picture is looked at as it is and turned by the angles of its long lines, `scanAngles`, at most five, the rectangles found there turned back; a turn adds only the photos the upright look did not outline; on a photo the same rectangles are looked for when the quadrilaterals are fewer than five, and replace them when they find more photos, some not outlined by any quadrilateral, so a scan sent as a photo gives the frames of a scan) (`rectanglesFromRuns`: colour edges at low thresholds, opened with long thin kernels across and down; every side drawn for 80 % by a line that does not run on past both corners, or by the line's own runs when the photo is glued against the edge of its card or sleeve; full along every side inside, lighter or darker than the paper's grey or coloured, or, for a portrait on a white background, full in the middle and along the bottom and half full on both sides, `photoFill`; at least half a percent of the picture, so the rectangles inside a stamp's rings are left out; of two about the same size the one with sharper sides), for pale photos on cards crossed by stamps, touched by ruled lines, in plastic sleeves; a photo with a white background on a white card can stay unfound and is drawn by hand; `readingOrder(frames)` (rows by vertical overlap, then x); the crop is made on the server (13.2). Fixtures: `tests/fixtures/images/class-cards.jpg` (the demo picture) and `portraits-sheet.jpg` (the 30-face sheet of step 1.2) with hand-measured ground truth (`*.frames.json`: corners of every frame), plus synthetic sheets generated like the cover benchmark (grids of 2–40 portraits, rotation up to 10°, perspective, white, coloured and textured backgrounds, shadows, a phone photo of a printed sheet) and synthetic scans of a page of school cards (eight cards a little askew, ID photos on pale backgrounds, ruled lines with handwriting, printed lines, a stamp across each photo's corner).
  - Acceptance: unit tests (reading order, merging, size outliers, proportions); browser tests: the demo picture gives **10 of 10** frames and the portrait sheet **30 of 30**, each within 2 % of the diagonal of the ground truth, no false frame; on the synthetic set ≥ 95 % of frames found and ≤ 2 % false frames (numbers recorded in STATUS.md); detection of a 12 MP picture under 1 s on the desktop and under 4 s at 4× CPU throttle.
  - Depends on: 3.7 (detection)

- [x] **13.2 Class pictures: data, storage and service** — tables (single migration regenerated, Q82) `class_photo_sheet` (id, `class_group_id` or `print_list_id` — exactly one —, file path, width, height, original file name, uploaded_at, uploaded_by, `status` `open`/`done`) and `class_photo_frame` (id, sheet, `position` in reading order, the four corners in picture pixels, `state` `pending`/`ignored`/`saved`, `patron_id` nullable, assigned_at, saved_at; one frame per patron among the pictures of one class or list, Q108); `#lib/server/images/warp.ts` (homography from the frame's corners, bilinear sampling, the frame's own proportions kept and the excess cut evenly, exactly the photo size); `services/class-sheets.ts` (`uploadSheet` re-encodes and stores the picture, `setFrames` stores the frames the browser found (once) and `addFrame` / `moveFrame` / `deleteFrame` the operator's corrections, each frame straightened and stored as a photo-sized crop, `assignFrame` / `ignoreFrame` (drafts, uniqueness checked with a readable error naming the other frame), `planSave` (summary of §3.22: new, replacing, unassigned), `saveSheet` writes the crops as the patrons' photos (new files first, then one transaction, then the replaced files removed), `deleteSheet`, `deleteSheetsAtUpgrade` called by the class upgrade (12.5), `eraseFramesOfPatron` used by the anonymization and `paintErasedFrames` right after it); `services/patron-sets.ts` (a class or a list → its active patrons, with or without a photo; used by the census, the print lists and the drop-downs); `class-sheets.remote.ts` (thin, `requireUser('patrons')`); media route `/media/class-sheets/[id]` (session required, private cache); anonymization (2.9), class upgrade (12.5), list deletion (2.8), backups and the granular data parts (11.12: with the patron photos) updated; `photos.sheet` (`maxUploadBytes`, `maxPixels`, `maxFrames`, `minAspect`, `maxAspect`) in the schema, the photos editor (11.8), the coverage map and the configuration archive; `docs/database.md` updated.
  - Acceptance: unit tests (upload re-encodes and strips EXIF, one patron per frame and one frame per patron across the pictures of a class or list, drop-down candidates limited to its members, the save plan, the transaction rolls back when one crop is unreadable, replacement of an existing photo, anonymization erases the frames of that patron and the painting covers them in the picture, which stays, deleting a sheet keeps the saved photos, the class upgrade deletes every class picture, the configured limits refuse an oversize picture and too many frames, archive and restore round trip of the part); media route 401 without a session.
  - Depends on: 12.4, 12.5, 2.3, 2.8, 2.9

- [x] **13.3 Census screens** (the camera through the phone's file input with `capture`, which opens the full camera app at its own resolution, and native drop-downs, the most usable list on a phone; detection of a 12 MP picture 612 ms at 4× CPU throttle) — the census's first step lists the classes and the patron lists that have at least one patron without a photo (Q108); the page of a class or list (`/census?group=…`, `?list=…`) gains "Da un'immagine" next to the camera flow, with the class's pictures (thumbnail, date, frames found / saved) and "Carica immagine" (file or camera, the cover capture's full-screen `CameraCapture` at the highest resolution); `/census/sheets/[id]`: processing with the OpenCV loading progress of the cover capture, then the picture with numbered frames (corner handles, delete, draw; above the picture the frame buttons and the choice "Foto" / "Scansione", kept on the picture: on a photo each corner moves on its own to follow the perspective, on a scan every frame is a rectangle that a corner resizes and the handle above it turns, the photos looked for again the way of the new kind while no frame is given to anyone, ignored or saved, afterwards the open frames squared when the picture becomes a scan; the handles are rings with the picture visible inside; "Elimina immagine" below the picture on the right) and the **list of crops with a drop-down each** (`PatronPicker` in a compact mode limited to the members of the class or list; disabled entries with the frame that holds them; "Nessuno", "Ignora"); draft saving on every change; "Salva le foto" opens the summary of §3.22 and saves; afterwards the progress of the class and the list of patrons still without a photo (with the shortcut to the camera census). The area tab labels of the survey above are aligned with their pages ("Censimento foto", "Libri in prestito", "Lista desideri", "Template di stampa"), in both languages. Desktop: picture and list side by side, "Correggi riquadri" beside "Foto" / "Scansione" on the picture's right edge; phone: list first, the picture behind "Correggi riquadri". Both languages, `docs/navigation.md` updated (trees, route index, user paths), `/dev/ui` shows the frame list. Demo: on an installation with demo data the census of a class or list with a photo missing offers two samples, "Esempio da scanner" (`demo/census/class-cards.jpg`, opened as "Scansione") and "Esempio da foto" (`demo/census/class-cards-photo.jpg`, the same sheet photographed at an angle, opened as "Foto"), with one line on the difference (Q109, Q126, 9.26).
  - Acceptance: e2e on both viewports with `class-cards.jpg`: the census lists only classes and lists with a patron missing a photo; a list of three patrons without photos appears and is photographed from a picture too; upload to the demo class, 10 frames listed, delete one and draw it again, assign eight pupils (one chosen twice → refused with the other frame named), reload (drafts kept), save (summary, one replacement confirmed), the pupils have the photos at the configured size, the class counter moved; the "Censimento foto" tab opens the page of the same name; axe clean; visual snapshot of the frame list.
  - Depends on: 13.1, 13.2, 2.4

- [x] **13.4 Closure** (the operator guide section waits for the 9.5 sweep, like every guide: owner) — §3.10, §3.13, §3.20 and §4 describe the class pictures; ADR in `docs/DECISIONS.md` (detection in the browser, drafts, pictures deleted at the upgrade and with an anonymized patron); operator guide section (it/en) "Foto da un'immagine della classe" illustrated as §3.23 prescribes, from the demo data, written with the 9.5 sweep; the demo data and the demo picture used for those illustrations documented in `docs/reference/demo/README.md`.
  - Acceptance: `bun run ci` green; the coverage map has no pending entry; the backup and export round trips include the class pictures.
  - Depends on: 13.1–13.3

### Phase 14 — Right-to-left languages (owner request; not required for 0.9.0)

**Owner request:** Arabic and Hebrew wait until the interface can be laid out right to left (Q136). The study
`docs/studies/rtl.md` ("rtl study" below) audits the code and proposes these steps; its questions are Q160–Q169, and
until the owner answers them their defaults apply. **The phase waits until the SVAR data grid supports right to left**
(Q167, Q169); the two defects of non-Latin names that already touch Italian schools are step 9.69, so 14.9 keeps
only what is left of it. Estimates are agent-days, tests and docs included (about 26 in all).

- [ ] **14.1 Logical layout everywhere and a lint guard** (useful now; ≈ 1½ days)
  - Context: 61 physical tokens in 39 files and 4 declarations (rtl study §3). Converting them changes nothing in LTR and removes
    the largest source of mirrored-layout bugs; the guard keeps it so.
  - Tasks: convert the ≈ 50 mechanical tokens and the `app.css` / `Table.svelte` declarations; decide the 5 judgement cases (rtl study §3.1);
    replace the `ChoiceButtons` `scrollLeft` maths; replace the `←` of `DetailLayout` by the `back` icon; write
    `scripts/check-logical-css.ts` with an allow list (the designer canvas, centring pairs, print sheet geometry, a
    comment per entry) and add it to `lint` and `lint:ci`; add the rule to CLAUDE.md (UX rules) and
    `docs/design-system.md`.
  - Acceptance: `bun run lint` fails on a sample `ml-2` and passes on the repository; the print baselines and all
    e2e specs are unchanged in Chromium (LTR); `bun run ci` green.
  - Depends on: —
- [ ] **14.2 Direction plumbing and the forced-direction test mode** (useful now; ≈ 2 days)
  - Context: rtl study §3.4, rtl study §14.1.
  - Tasks: `#lib/shared/direction.ts` (`directionOf(locale)` from `sveltekit-i18n/utils` + the pack's optional `dir`);
    `dir` in `app.html`, `transformPageChunk`, `printDocument` / `previewDocument` (about a dozen call sites), the refusal page, the
    web manifest, the language switch items; the root layout effect (`lang`, `dir`) and `<LocaleProvider>`; `?dir=rtl` and
    `BV_FORCE_DIR` (gated like `?lang=`, never in production); Playwright projects `desktop-rtl` / `mobile-rtl` running a first
    list of specs; the `.font-mono` island rule; the select chevron and note-corner rules.
  - Acceptance: an Italian page with `?dir=rtl` has `<html dir="rtl" lang="it">`; tabs answer to the arrow keys in the
    mirrored order; a menu's submenu opens to the left; a toast appears bottom-left; the forced mode is refused in production;
    unit tests of `directionOf` (ar, he, fa, ur, prs with `dir`, it, en); `bun run ci` green.
  - Depends on: 14.1
- [ ] **14.3 Mirrored icons and directional glyphs** (≈ 1 day)
  - Tasks: the CSS rule of rtl study §4 for `back`, `forward`, `undo`, `logout` (and `lists` if the owner wants it); the list kept
    in `icons.ts` as a documented set with a unit test that every listed class exists in Lucide; the rule of the
    `→` separators in messages (rtl study §3.3) in `docs/writing-guide.md`.
  - Acceptance: browser test: computed `scale` is `-1 1` in `dir="rtl"` and `1` in `ltr` for the four icons, `1` for
    the clock and the check; the grid pager's previous and next point the right way.
  - Depends on: 14.2
- [ ] **14.4 Bidirectional text: user data, placeholders, inputs, codes** (≈ 2½ days; the data parts are useful now)
  - Tasks: `Input` / `Textarea` / `Select` wrappers: `dir="auto"` by default, `dir="ltr"` for `mono`, e-mail, URL, number,
    date, password and the barcode fields; `<bdi>` in the shared list and detail components that show titles, authors and
    names (`DetailLayout`, `MediaCard`, `PatronStatusCell`, desk messages, badges, `NoteTile`); `t()` wraps string parameters
    in FSI…PDI when the locale is RTL; the barcode containers `dir="ltr"`; `FormErrors` with `<bdi>`.
  - Acceptance: component tests: an Arabic title in an Italian screen and a Latin title in an RTL screen both show
    their punctuation right; the desk message of a loan with `«{{title}}»` for «Who am I?» and «كليلة ودمنة» in both
    directions; unit tests of the wrapper (strings wrapped, numbers and codes not, none in LTR); axe clean.
  - Depends on: 14.2
- [ ] **14.5 The data grid in right-to-left** (≈ 3 days, risk up to 6)
  - Context: rtl study §5.1.
  - Tasks: `DataGrid.svelte` keeps the grid in an LTR island when the page is RTL, reverses the columns, scrolls to the end
    after mount and on data replacement, gives cells `unicode-bidi: plaintext; text-align: start`, mirrors the pinned
    (`fixed`) columns and the footer; `GridPager` and `GridFooter` follow the page's direction; report the fault to SVAR with
    the probe.
  - Acceptance: Playwright in `desktop-rtl` on the catalogue, patrons and loans grids: the first column of the reading order
    is at the right edge, horizontal scrolling reaches every column, header and body stay in step, sorting by a header,
    selecting by arrows and clicking a row opens it, resize works; a Latin author reads `Rowling, J. K.`; an LTR page is
    byte-identical in behaviour (the existing grid specs).
  - Depends on: 14.2, 14.4
- [ ] **14.6 Numbers, dates and calendars for any pack** (≈ 1½ days; useful for the `fa` and `ar-*` packs only)
  - Tasks: `formatLocale(code)` (`-u-nu-latn-ca-gregory` by default; `ui.digits: "native"` lifts the digits pin, Q162)
    used by `#lib/ui/format.ts`, `#lib/shared/dates.ts`, `decorate.ts` and `{{count:number}}` in messages; the `ui.digits`
    setting in Amministrazione → Aspetto e lingua and the configuration archive (Phase 11 completeness rule); weekdays,
    `weekStart` presets for the countries of 14.13.
  - Acceptance: unit tests for `ar`, `ar-EG`, `fa`, `he`, `ur` with both settings (Latin digits and Gregorian by default
    in all of them; `native` gives Arabic-Indic or Persian digits and never changes a barcode or a card number); the
    ISO day shown for `fa` equals the stored day.
  - Depends on: —
- [ ] **14.7 Fonts for Arabic, Hebrew, Persian and Urdu** (≈ 1 day)
  - Tasks: the chosen families (Q165) as `@fontsource-variable/*` 5.3.0 exact versions, only the Arabic and Hebrew subset
    files imported with their `unicode-range`; the stacks of `--font-sans` and the Skeleton typography variable extended;
    `Chart.defaults.font.family`; ADR in `docs/DECISIONS.md` (supersedes nothing: it extends ADR-044) and the size added to
    `docs/performance.md`; the fontconfig of the e2e baselines gains an Arabic and Hebrew face; `deps:generate`.
  - Acceptance: a Latin page requests no new font file (network assertion); an Arabic and a Hebrew page request exactly the
    subset files they use; a browser test that every letter of the Arabic, Persian and Urdu alphabets and of the Hebrew
    alphabet has a glyph in the chosen faces; build output grows by less than 200 KB.
  - Depends on: 14.2
- [ ] **14.8 Charts, print templates, slips, designer and exports** (≈ 3 days)
  - Tasks: `ReportChart` (`rtl`, `textDirection`, `x.reverse`, `y.position`, fonts awaited); `dir` and `dir="auto"` in the
    shipped faces and their variants without photo, the slips and the labels (`barcode` containers `dir="ltr"`), an
    optional `…-rtl` card template if the owner wants it (Q163); the designer's canvas LTR island, the text-direction field of
    the text style panel (`direction`, `unicode-bidi` in the element's `style`, round trip kept); ODS `writing-mode`;
    `docs/templates-authoring.md`.
  - Acceptance: visual baselines of a card, a label pair and the overdue slip with an Arabic and a Latin name in
    `desktop-rtl`; the designer saves and reloads an element with `direction: rtl` and changes no other byte; ODS opens
    right-to-left in LibreOffice `[VERIFY]`; chart legend and tooltip align with the page.
  - Depends on: 14.2, 14.4, 14.7
- [ ] **14.9 Searching and filing non-Latin names and titles** (useful now; ≈ 3 days)
  - Context: rtl study §10.
  - Tasks: `foldForSearch` and its use in `patron.search_name`, the wishlist and the typo-tolerant search (words, not
    fragments); mirror columns for the catalogue's FTS (fold on write in the services, same fold on query, a stamp of the
    tokenizer in `applyFtsMigration`, `rebuildFts` after the schema's regeneration), the Latin results unchanged; `author3`
    and `title3` Unicode-aware with the Arabic and Hebrew articles and `،`; configurable articles per pack language if the
    owner wants (Q164); the single migration regenerated (Q82), `docs/database.md`, `docs/navigation.md` untouched.
  - Acceptance: unit tests (rtl study §14.6); searching `احمد` finds `أحمد` and `كِتَابُ` finds `كتاب` in patrons and in the
    catalogue; `jose` still finds `José`; the call number of a record by `محفوظ، نجيب` is `… محف` (or the chosen rule), of
    `Достоевский` is `… ДОС`; e2e: add, search and print a label for an Arabic-named author in the Italian interface.
  - Depends on: —
- [ ] **14.10 USB scanners on Arabic, Hebrew and Persian keyboards** (useful for the Cyrillic and Greek layouts too; ≈ 2½ days)
  - Context: rtl study §9.
  - Tasks: record `event.code` + modifiers in the scan field (`BarcodeInput`, the desk field) and give `repairCandidates` the
    string rebuilt from the physical keys as one more candidate; Arabic-Indic and Persian digits mapped to Latin in
    `normalizeScan`; the setup wizard's layout hint for RTL languages; `docs` (setup guide: «set the scanner to US keyboard
    mode, or leave it, both work»).
  - Acceptance: unit tests on recorded sequences of `2026-C0042` on simulated Arabic, Hebrew, Persian, Russian layouts
    (`code` set, `key` the local letter); an e2e that types such a sequence into the desk field and checks out the copy; the six
    existing layouts' tests unchanged.
  - Depends on: —
- [ ] **14.11 Language-pack tooling for right-to-left** (≈ 1½ days)
  - Tasks: `OWN_SCRIPTS` for `ar fa ur ps sd ckb he yi`; the checks of rtl study §13 (`→`, bidi controls, placeholders next to Latin
    letters); `pack.json` optional `dir`; the plural tests for Arabic and Hebrew; the glossary template with the keys of
    rtl study §13; the grid words travel in the pack (`gridWords()` reads a pack's `grid` block); `docs/writing-guide.md` and
    `i18n-packs/README.md`.
  - Acceptance: `bun run i18n:check` accepts a sample `ar` pack and refuses one with `→`; a pack with `zero one two few many other`
    renders 0, 1, 2, 3, 11, 100 correctly; one with a missing `few` is refused.
  - Depends on: 14.6 (for the digits policy)
- [ ] **14.12 The Arabic and Hebrew packs, then Persian and Urdu** (≈ 3 days of agent work + the owner's reviewers' time)
  - Tasks: glossaries (Sonnet) and the machine translation of `ar` and `he` (Haiku, chunks of 200, ADR-051's pipeline),
    `translation: "machine"` until a native speaker has read them; the release workflow lists them; Q136 and step 9.39 text
    updated; the RTL project runs with `?lang=ar` and `?lang=he` on the main pages (axe + screenshots for the owner's
    review); `fa` and `ur` follow when a reviewer exists.
  - Acceptance: `bun run i18n:status` green for `ar` and `he`; the e2e RTL run, axe and the visual baselines green; the
    reviewers' remarks recorded; the packs appear in Aspetto e lingua and switch the direction, the font and the digits.
  - Depends on: 14.1 – 14.11, 9.39
- [ ] **14.13 Presets, documentation notes and the About page** (≈ 1 day)
  - Tasks: school presets for the RTL countries (rtl study §15.3: Israel, Saudi Arabia, Egypt, UAE, Morocco, Iran, Jordan) with
    their weeks (`weekStart`), `[VERIFY]` marks and the labels in their script; a line in `docs/accessibility.md`, the
    manual page of languages, `docs/templates-authoring.md` and the README of the packs; PLAN.md rtl study §3.16 and the CLAUDE.md
    rules updated (the direction rule, the logical-properties rule).
  - Acceptance: presets validate (`presets.test.ts`); the docs pages build; the documentation site is published again (the
    owner's step, ADR-050).
  - Depends on: 14.12

---

## 6. Koha features worth considering (suggestions)

Marked **v1** = already in this plan, **later** = Phase 10 candidate, **skip** = not recommended for a school library.

| Koha feature | Recommendation | Where |
|---|---|---|
| Biblio/item split, item statuses (lost, damaged, withdrawn, not for loan) | v1 | §4, 4.8 |
| Collection codes / shelving locations (Koha `ccode`, `location`) | v1 as the school scheme, no separate physical locations: fiction genres (+ associated class), 2-level non-fiction taxonomy, pictograms | §3.17 |
| Circulation rules matrix (patron category × item type) | v1, simplified (patron type + item-type overrides) | 4.2 |
| Calendar (closed days), `useDaysMode`, hard due date | v1 | 4.1, 4.2 |
| Renewals with limits, override by admin with reason | v1 | 4.5 |
| Patron "messages"/notes shown at checkout | v1 (`circulation_note`) | 2.7 |
| Manual restrictions (debarment, "blocked" patrons) | **not in v1** (owner decision Q79: the loan limit and the overdue policy are the only restrictions) | — |
| Fast add / cataloguing by ISBN via Z39.50, duplicate detection | v1 | 3.6 |
| Cover images | v1 | 3.7 |
| Spine/barcode label printing, patron card printing | v1 | 3.8, 2.5 |
| Batch item modification | v1 (minimal) | 3.10 |
| Overdue notices | v1 as printable per-class lists; email later | 4.6, 10.2 |
| Reports module with saved SQL (Koha "guided reports") | v1 as JSON definitions | 6 |
| Audit/action logs | v1 | 1.7 |
| Anonymise patron history / GDPR tools | v1 | 2.9, 7.3 |
| Holds / reservations (with priority queue) | skip (Q16) | — |
| Inventory / stocktaking | v1 (campaigns over several days, phone scanning, lost only at close) | 9.8 |
| Lists (virtual shelves), purchase suggestions | later | 10.4 |
| Self-checkout kiosk | skip (staff-only product) | — |
| Public OPAC | skip (staff-only product, Q18) | — |
| Patron self-service (own account) | skip (staff-only product) | — |
| Fines and fees, accounts | skip (Q15) | — |
| Authorities, serials, acquisitions/budgets, course reserves, multi-branch, ILL | skip | — |
| Notices templates in HTML | v1 (slips) | 3.12 |
| Check-in "transfers", floating collections | skip (single site, Q41) | — |
| Item-level "checkout history" and statistics per item | v1 | 4.7 |
| Class/course as patron attribute ("sort1/sort2") | v1: the class as a group with its years (Phase 12) | §4.3, §4.3a |

---

## 7. Testing strategy

Everything is tested. **Playwright** is the backbone for anything a user can see; **Vitest** covers the logic underneath. One CI job gates every step (§0 rule 3).

| Layer | Tool | Scope | Gate |
|---|---|---|---|
| Unit | Vitest 5, `server` project | pure modules (`#lib/shared/*`, `#lib/server/**`): ISBN, Luhn, calendar, rules engine, UNIMARC mapping, CSV mapping, report safety, anonymization, config schema, card rendering; services against an in-memory migrated SQLite | coverage via `@vitest/coverage-v8`: **95 % lines** (CI gate, Q49) on `#lib/server/services`, `#lib/shared`, `#lib/server/{auth,barcodes,marc,z3950,config,covers}`; every rules-engine reason and calendar mode has a test |
| Component | Vitest 5 browser mode (`@vitest/browser`, Playwright provider, Chromium) | `BarcodeInput`, `CameraCapture` error states, `FormErrors`, `DataGrid` wrapper, `PhotoCapture` crop math | real Chromium, no jsdom |
| End-to-end | Playwright Test 1.64 | every user-facing flow named in the §5 acceptance criteria: login/logout/roles, patron CRUD, census with fake camera, print lists (build, scan-to-add, print, mark printed), card preview and print, cataloging with the mocked metadata provider, cover capture with a fixture image, checkout/check-in/renew with calendar cases, overdues and slips, reports and CSV export, class upgrade, anonymization, imports, first-run wizard, setup checklist, labels, admin pages | projects `desktop-chromium` (1280 × 800) and `mobile-chromium` (viewport 412 × 915 CSS px, `deviceScaleFactor` 2, touch); Chromium in every everyday run (`BV_BROWSER=firefox|webkit` and `bun run test:browsers` for the other engines, Q110), mobile is tested by viewport size only, no device emulation and no real devices (Q77); trace and video on first retry; `webServer` boots the app on a temporary seeded `DATA_DIR` |
| Visual regression | Playwright `toHaveScreenshot` | card front/back/sheet, labels, slips, dashboard, checkout desk (light theme) | baselines in `tests/snapshots/`, generated on Linux Chromium inside the CI container image to avoid font drift |
| Accessibility | `@axe-core/playwright` inside the e2e suite | login, dashboard, checkout, check-in, patrons, catalog, reports, census | no `serious` or `critical` violations |
| Print output | Playwright with `page.emulateMedia({ media: 'print' })` | card sheet: unit size, fold-line position, units per page, page size read from computed styles (mm → px at 96 dpi); `page.pdf()` saved as a CI artifact for manual inspection | assertions on computed geometry |
| Integration (opt-in) | Vitest with `Z3950_LIVE=1` | live SBN lookup, Open Library lookup | not in CI by default (network, courtesy to SBN) |
| Documentation screenshots | `bun run docs:shots` (Italian in `bun run ci`, every language in the site build), `bun run site:check` and `bun run site:build` | every picture of the shot list taken (a failed step or a missing element fails the run); figure markers, bold UI labels against the dictionaries, anchors and step numbers matching between the languages, the anchors of the help links (9.5b) | build or check fails |
| Container | shell script in CI | image builds for both platforms; `/healthz` OK; `yaz-client -V`; runs as uid 1000; read-only root FS | on `main` and tags |

Conventions:
- Unit and component tests sit next to the code (`foo.test.ts`); e2e specs live in `tests/e2e/<area>/<flow>.spec.ts`, one flow per file, using page objects in `tests/e2e/pages/`.
- Fixtures in `tests/fixtures/{marc/*.mrc, csv/*.csv, images/*.jpg, video/*.y4m}`, captured once, committed, no personal data. The seed script (1.2) uses a fixed faker seed so specs can rely on known names and barcodes.
- Camera flows run on Chromium with `--use-fake-device-for-media-stream --use-file-for-fake-video-capture=<fixture.y4m>` (fixture video showing a real EAN-13 and a Code 128).
- External providers (SBN, Open Library) are replaced in e2e by `METADATA_PROVIDER=mock`, which swaps the provider chain for fixture-backed responses.
- Playwright runs under Node (Q37); everything else under Bun. `bun run test` = unit + component; `bun run test:e2e` = Playwright chromium projects; `bun run ci` = lint + check + unit (with the 95 % coverage gate) + component + e2e + i18n key parity; visual snapshots and slow suites run nightly and on tags. Chromium is the browser of `bun run ci` (Q49). **`bun run test:browsers`** (Q110) runs the component tests and the whole Playwright suite on Chromium, Firefox and WebKit, one engine after the other, each on a fresh server and database (projects `desktop-<engine>`, `mobile-<engine>`; Firefox has no mobile mode (`isMobile`), so it runs the desktop project only and the phones are covered by Chromium and WebKit; no visual comparison outside Chromium, whose fonts the baselines are; WebKit through Playwright's container image when the host lacks Ubuntu's libraries). It is opt-in and required before 1.0 (9.10).
- Reports (ADR-021): every run writes HTML reports under `test-reports/` (gitignored) — Vitest as one self-contained file with the coverage in its Coverage tab (`vitest/index.html`, `vitest/coverage/`), Playwright's own report (`playwright/index.html`) — and `bun run ci` ends by writing `test-reports/index.html` (`scripts/test-report.ts`, also `bun run test:report`): counts per project, failures, the coverage and the files under the 95 % line target, with links. GitHub's CI uploads the folder as the `test-reports` artifact.
- A step that adds a screen without a Playwright spec, or a service without unit tests, is not done.
- A reported bug is fixed test first (simplified TDD): a test that reproduces it (unit or Playwright, whichever reaches the fault) is written and seen to fail, then the code is changed and the same test is seen to pass; the test stays in the suite.

## 8. Definition of done (per step and for v1)

Per step: acceptance criteria met → tests added → `bun run ci` green → docs touched if behaviour changed → checkbox ticked here → STATUS.md line → commit.

For v0.9.0: all Phase 0–9, 11, 12 and 13 steps ticked (except 9.17, the public demo, and 9.10, which follows the release); every §11 question either answered by the owner or resolved by its default with an ADR; device matrix executed; a fresh deployment performed from `docs/deploy.md` alone.

## 9. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Remote functions API changes (experimental in SvelteKit 3) | rework | Pin exact versions; upgrade only at phase boundaries; thin remote layer over services (§3.4) so churn stays local. |
| Skeleton 5 with SvelteKit 3 (documented minimum is SvelteKit 2) | build or runtime issues | Verified first thing in 0.3; Skeleton is plain Svelte 5 components plus CSS, so an incompatibility would be superficial; fallback shadcn-svelte. |
| `yaz-client` wrapping fragile (output parsing, process handling) | metadata lookups fail | Parse only the ISO 2709 dump file (never human-readable stdout except hit count); timeouts; fixtures; manual cataloguing always possible; opt-in Open Library provider. |
| SBN policy / availability changes | lookups fail | Provider chain + cache; user can always catalogue manually. |
| Bun under QEMU crashes in multi-arch CI | no arm64 image | Build stage on `$BUILDPLATFORM`; native arm64 runners. |
| OpenCV.js payload on slow phones | poor UX | Lazy + immutable caching; PWA precache (9.9); manual-corner fallback (Q6). |
| HID scanner keyboard-layout mangling | wrong barcodes | Normalisation in `BarcodeInput` (§3.7); document scanner configuration. |
| Camera requires HTTPS | census/cataloging unusable on LAN | Tailscale Serve certificates; `localhost` for desktop dev; documented. |
| Personal data of minors | legal | §3.13 minimisation, protected media routes, anonymization, backups restricted. |
| Single SQLite file corruption (SD card on a Pi) | data loss | WAL + nightly `VACUUM INTO` + volume backups; recommend SSD. |
| sveltekit-i18n 3 is a young major version (runes core) | bugs, API churn | Exact version pin; thin wrapper in `#lib/i18n`; the JSON dictionaries are library-agnostic, so a 60-line custom `t()` is the fallback. |

## 10. Milestone summary

| Milestone | Phases | Outcome |
|---|---|---|
| M0 Skeleton | 0 | Running SvelteKit 3 on Bun with Tailwind, Skeleton v5, SVAR, sveltekit-i18n (it + en), design system and icons, test scaffolding, CI |
| M1 Platform | 1 | Config, DB, auth/roles, shell, audit, backups |
| M2 Patrons | 2 | Patron management, photos, census, cards, import, print lists, anonymization |
| M3 Catalog | 3 | Cataloging with ISBN scan + SBN lookup, classification, covers, barcode and spine labels, import |
| M4 Circulation | 4 | Checkout/check-in/renew with calendar, overdues, dashboard |
| M5 Search & reports | 5, 6 | FTS search, JSON reports, statistics |
| M6 Lifecycle | 7 | Class upgrade, exports |
| M7 Deploy | 8 | Multi-arch image, Tailscale HTTPS, three volumes, docs |
| M8 Config UI | 11 | Every setting editable from the admin UI, configuration archive export/import (required for 0.9.0) |
| M9 Codes and school | 12 | Configurable copy and card formats that can never be confused, school levels and groups (classes as objects, pluriclassi, istituti comprensivi, foreign presets), independent reading levels, wizard steps and demo data generated from them (required for 0.9.0) |
| M10 Class pictures | 13 | Photo census from pictures with many faces: upload per class, frames found in the browser, one drop-down per photo, saved like camera photos (required for 0.9.0) |
| Public beta | 9.36 | The public repository from a snapshot: the beta starts, the remaining steps of 0.9.0 developed in public |
| v0.9.0 | 9 | Hardened, tested, documented release: the complete version of this plan, the first tagged release of the public beta (9.6) |
| v1.0.0 | 9.10, 9.37 | After the field test of the school year 2026/27 and the fixes it brings; for the start of the school year 2027/28; updates with migrations from here on |
| M11 Right to left | 14 | Logical layout, direction, bidirectional text, the grid, fonts, search and scanners for non-Latin scripts; the Arabic and Hebrew packs (waits for the grid, Q167) |

---

## 11. Open questions and doubts (numbered — to be discussed with the owner)

Each item: **question — why it matters — default used until decided (and recommendation).** A ticked box `[x]` means the owner has decided; the decision is written in the item. Unticked items apply their default until discussed.

### Stack and tooling

- [x] **Q1 — UI kit (resolved, confirmed by the owner): Skeleton v5.** The owner likes Skeleton and daisyUI and asked for the more complete one. daisyUI 5 is CSS-only (no behaviour or accessibility logic beyond native elements); Skeleton 5 combines a Tailwind 4 design system (themes, presets, typography, forms) with functional Svelte 5 components built on **Zag.js** state machines (Dialog, Toast, Combobox, Listbox, Menu, Popover, Tooltip, Tabs, Pagination, Date picker, File upload, …), which is exactly what the circulation and patron screens need (autocomplete, dialogs, toasts) and is the more robust option. Flowbite Svelte and shadcn-svelte are dropped; daisyUI is not mixed in. Remaining doubt: only the SvelteKit 3 RC compatibility check in step 0.3 (Skeleton documents SvelteKit 2 as its minimum).
- [x] **Q2 — Chart library (resolved):** Chart.js 4.5.1 (simple, well known) vs LayerChart 2.5 (Svelte-native, d3). — *Decision: Chart.js, registering only the bar, line and doughnut controllers, lazy-loaded on report pages; it is the simplest option that still gives tooltips, legends and responsive resizing without custom code. No sophisticated charts are needed.*
- [x] **Q3 — SvelteKit 3 RC and TypeScript 6 (resolved):** keep the latest versions that work together without compatibility tricks: SvelteKit 3 with TypeScript 6.x; migrate to TypeScript 7 when 7.1 (with the programmatic API) lands and the Svelte tooling supports it. Exact pins, updated deliberately at phase boundaries.
- [x] **Q4 — Drizzle version (resolved):** Drizzle ORM and Kit **1.0.0-rc.4** (the `rc` tag the official docs default to), pinned exactly, moved to 1.0.0 when GA.
- [x] **Q5 — Camera scanning library (resolved):** `barcode-detector` (zxing-wasm).
- [x] **Q6 — OpenCV.js payload (resolved):** automatic detection with OpenCV.js lazy-loaded (about 10.5 MiB, cached after the first download) with a determinate progress indicator; corners adjustable after detection; no manual-only mode.
- [x] **Q7 — Item barcode format (resolved):** new items get `YYYY-NNNNC` (year, per-year counter, Luhn check digit over the eight digits); the rule applies only to barcodes generated for new books. Existing codes are mixed (plain counters from the past, `YYYY-NNNN` more recently) and must keep working unchanged (§3.7). `YYYY` is the **calendar year of cataloguing** (current date when the item is created, in the configured time zone), not the school year, which spans two calendar years (resolved).
- [x] **Q8 — Patron card number (resolved):** new cards are 10 digits, the last one a Luhn check digit (9-digit counter); legacy cards were plain counters and stay valid; new numbers are generated when new names are imported or created. Remaining detail: the counter's starting value (default: continues after the highest legacy number so the two ranges never overlap). Legacy detail seen on the current cards: numbers are zero-padded to 10 digits (`0000001240`), the same length as the new format, so `counterStart: afterLegacyMax` is what keeps the ranges apart and recognition never relies on the check digit alone (§3.7).
- [x] **Q9 — Dash and scanner input (resolved):** the dash stays; input is normalised (`'`, space or nothing accepted in place of `-`).
- [x] **Q10 — Roles (resolved):** a small fixed set of permissions (`loans`, `patrons`, `patrons.import`, `catalog`, `catalog.import`, `reports`, `anonymize`, `admin`) and roles defined in `config.json` as bundles of permissions (§3.5), with the sensible defaults of Appendix A; editable from the UI in Phase 11.

### Domain rules

- [x] **Q11 — Patron types (resolved):** only `student` and `teacher`; library operators are not patrons but staff accounts defined in `config.json` with roles and permissions (§3.5, Q20). Personal fields stay minimal: an optional email, no phone, no birth date (Q122).
- [x] **Q12 — School structure (resolved; superseded by Phase 12, Q94: configurable stages and years, classes as groups):** `library.maxClassYear` is configurable, at most 5 (primaria, secondaria II) and 3 for secondaria I; v1 targets primaria and secondaria I. Sections are single letters in Italy; the field accepts up to 8 uppercase letters/digits so other systems fit, validated against `library.sections`.
- [x] **Q13 — Loan rules (resolved):** students 15 days, 1 loan at a time, 5 renewals; teachers 15 days, 4 loans, 5 renewals (renewal length 15 days). Secondary details keep their defaults: renew from today, no block when overdue, no hard due date, `consultazione` not for loan; DVD rules are Q68.
- [x] **Q14 — Calendar maintenance (resolved):** national holidays computed automatically; school closures typed into JSON by the admin, checked on the read-only calendar page, reload without restart.
- [x] **Q15 — Fines (resolved):** none, ever; overdue days are shown only.
- [x] **Q16 — Holds/reservations (resolved):** not planned at all; the `hold` table and Phase 10 step are removed.
- [x] **Q17 — Overdue notifications (resolved):** print only in v1, reproducing the current "solleciti" (§3.12, Appendix H): blocks one after another, page break per class as an option, `minDays` 5 by default (a book is listed only when at least 5 days overdue, configurable). Sending the same notices by email is planned (Phase 10.2) and the slip rendering is designed to be reused as the email body.
- [x] **Q18 — Public interface (resolved): none.** The product is staff-only: no OPAC, no self-checkout, no patron self-service, no Funnel; every route except `/login` and `/healthz` requires a staff session. Class reading lists (10.4) are produced by staff as printouts or exports.
- [x] **Q19 — Localization (resolved): sveltekit-i18n 3.0.0**, with Italian and English both complete from the first screen (per-user switching dropped by Q52: one language per installation). Chosen over svelte-i18n because its documented per-request server instance makes per-user locales safe under SSR, it is Svelte-5-native (runes core) and freshly released, and it stays simple (`i18n.t('ns.key')`, JSON files, per-route lazy loading). Remaining doubt: the language of printed material and exports (Q52).
- [x] **Q20 — Authentication (resolved):** simple custom password sessions, no Tailscale identity login (step 8.6 dropped). Accounts are defined in `config.json` (`security.users`) and are normally shared per role rather than personal; the general case with personal accounts managed from the admin UI is foreseen as Phase 10.1 (`security.auth.mode = 'database'`). No operator-name tracking (Q69).

### Deployment and operations

- [x] **Q21 — Network topology (resolved, revised by Q89):** every client is on the tailnet and no other access exists (no plain-HTTP LAN mode — since Q89 a basic local-network mode exists as well, with limits). Deployment is the Tailscale **sidecar** only (a second container from the official image sharing the app's network namespace and running `tailscale serve`); no all-in-one image. Hostname `biblioviva`.
- [x] **Q22 — Target host (resolved):** four profiles in the `performance` section, each key overridable (§3.14, Appendix A): `micro` = one slow core and 512 MB (step 9.28); `small` (default) = Raspberry Pi 4 with 2 GB and an SD card, the only profile that assumes an SD card (64-bit OS required); `medium` = an old PC with a spinning hard disk; `large` = a PC with plenty of RAM and an SSD.
- [x] **Q23 — Code hosting and CI (resolved):** GitHub public repository, GitHub Actions with native arm64 runners, images on GHCR.
- [x] **Q24 — License (resolved):** `LICENSE` now contains the GPL-3.0 text and the project is **GPL-3.0-or-later** (`package.json` `"license": "GPL-3.0-or-later"`). Chosen over GPL-2 because Apache-2.0 dependencies (OpenCV.js and others) are compatible only with GPL-3, and over AGPL because the app is self-hosted by schools, where AGPL's network clause adds obligations without benefit. Same family as Koha (GPL-3). The agent adds SPDX headers in step 0.1. Remaining doubt: none, unless you prefer AGPL-3.0-or-later.
- [x] **Q25 — Z39.50 implementation (resolved):** the `yaz-client` wrapper is the permanent solution; a pure-TypeScript client will never be needed (Phase 10.7 dropped).
- [x] **Q26 — Metadata providers (resolved):** only the public OPAC SBN Z39.50 service by default (`metadata.providers: ["sbn"]`). Clarification: the Z39.50 access is public and documented (Appendix F); what is *not* public is the JSON gateway used by the SBN mobile app (`opacmobilegw`), which stays available as an opt-in provider without any guarantee. Open Library and Google Books remain opt-in metadata providers.
- [x] **Q27 — Covers (resolved, confirmed by the owner; Koha itself uses Amazon covers):** cover providers are configurable (`covers.providers`), default order Google Books (Italian market, `country=IT`) → Amazon (`amazon.it` catalogue through the undocumented image URL by ISBN-10; no API and no terms, so it may stop working and the chain falls through silently) → Open Library; on demand via a button, `autoFetch` optional; stored at 600 px (§3.9, step 3.7b).
- [x] **Q28 — Photo policy (resolved):** consent handled by the school; photos visible to every staff role with patron read access, printed on cards, deleted at anonymization.
- [x] **Q29 — Printing details (resolved):** cards on A4 as front/back units, 4 per sheet, 6 mm margins, thin red cut lines, no fold marks, colour printer. Labels are Q56.
- [x] **Q30 — Catalog codes (resolved):** the *segnatura* is the first three letters of the author's surname, used for alphabetical order; labels show `B 4 DEL` when reading classes are enabled, `B DEL` otherwise, and non-fiction always `NNN SSS` (`590 ROS`). Shelving in this library: with classes a shelf per class, grouped by genre, alphabetical within; without classes by genre or, for non-fiction, by subject; the patterns stay configurable for other libraries. Locations, item types, place and price: defaults of Appendix A (optional fields).
- [x] **Q31 — Import sources (resolved):** students come as a simple CSV `nome;cognome;classe;sezione` (2.6). The catalogue comes from the school's Koha: no direct export in the needed shape exists, so the repo ships SQL queries to run on the Koha database that produce the CSV files for books and items, patrons with their card numbers, and open loans (3.9). UNIMARC file import is future development (10.10).
- [x] **Q32 — Class upgrade and removal (resolved):** no date-driven rollover. An admin function "Avanza di classe" adds one to every student's class, lists for confirmation the students beyond the last class and anonymizes the confirmed ones immediately; exceptions (repeating pupils, section changes) are handled in the same wizard. A student removed at any time (manually or by the synchronisation) is anonymized immediately (2.9, 7.1).
- [x] **Q33 — Anonymization scope (resolved):** immediate; erases every personal datum (see Q71) and keeps class, section, type and the loan history for statistics.
- [x] **Q34 — Reports (resolved):** SQL in JSON is acceptable; built-in list as in 6.3; exports CSV and ODS only. **No proprietary format, ever** (no XLSX, no DOCX): open formats only, in both directions.
- [x] **Q35 — Backups (resolved, extended):** in-app daily backup with configurable retention (`backup.keepDays`, default 30); the owner asked that photos and covers be part of the backup and that an admin can download **one archive with everything** (database, images, configuration with templates and their images) — step 1.9b. A second copy of the backups with **rclone** is integrated as an optional third compose service (`offsite`, official `rclone/rclone` image, `./backups` mounted at `/backups`, runs `rclone sync` every hour and writes `offsite.json` that the backups page shows): by default into a folder of another disk (`OFFSITE_DIR` mounted at `/offsite`: a second disk, a USB drive, a folder of the school's server), or to any destination rclone supports, made once with `rclone config` (its `rclone.conf` in `./rclone/`), preferably with an account the school already has, never a particular provider (ADR-049); documented in `docs/deploy.md` with links to rclone's documentation. Running rclone on the host instead stays possible and is described too.
- [x] **Q36 — PWA (resolved, moved):** step 9.9, before the 0.9.0 release.
- [x] **Q37 — Playwright runtime (resolved):** Playwright runs under Node (installed for it only); Chromium is the sole target browser, desktop and mobile projects differ by viewport only.
- [x] **Q38 — Seed/demo data and first run (resolved):** synthetic Italian data for development and demos; the **first-run wizard** (1.11) shown at the first start of the container asks for the language, the theme colour, the library name and the admin password, and offers "Carica dati dimostrativi" (the seed, clearly marked as demo in the UI) so a demo installation is ready in a minute.
- [x] **Q39 — Audit log retention (resolved):** 24 months.
- [x] **Q40 — Circulation UX (resolved):** separate checkout and check-in pages; every inconsistency is detected and explained with a clear, unambiguous message that says what happened and what to do, with the suggested action as a button (catalogue in Appendix I, maintained as the single source for these texts). No sounds at the desk: the only sound of the application is the beep of a camera read (Q137, 9.40). Receipt printing stays optional.
- [x] **Q41 — Single site (resolved):** one library per installation, no branches.
- [x] **Q42 — Item statuses (resolved):** `available / lost / damaged / withdrawn / in_repair`; lost items are just marked, no charge.
- [x] **Q43 — Development host (partly resolved):** Bun 1.4.2 is installed; `yaz` still has to be installed locally (`sudo dnf install yaz`) in step 0.1. OK? — *Default: yes.*
- [x] **Q44 — Grids on phones (resolved):** SVAR grid for list pages (responsive, horizontal scrolling on phones); custom lists for the mobile-first flows (census, checkout).
- [x] **Q45 — Loan history retention (resolved):** keep the full history forever (statistics); anonymization is the only pruning.
- [x] **Q46 — Search behaviour (resolved):** accent-insensitive everywhere; SBN queries without diacritics.
- [x] **Q47 — School year boundary and time zone (resolved):** time zone `library.timezone` (default `Europe/Rome`); `library.schoolYearStart` kept at 1 September but used only to label loans and pre-fill report date ranges; nothing happens automatically on a date.
- [x] **Q48 — Card content (resolved):** the default reproduces the current cards (§3.12, Appendix C). The template engine must allow **completely different cards**: a template owns the whole HTML and CSS of both faces (layout, fonts as `.woff2` assets, background images, portrait or landscape content, with or without photo or barcode), and may override `cardMm`; the renderer only fixes the face size, the unit and the sheet. Logo and back illustration to be supplied into `CONFIG_DIR` (never into the repo).
- [x] **Q49 — Test depth (resolved):** Chromium only, everywhere (no cross-browser matrix); coverage gate raised to **95 %** lines on services and shared code; a Playwright spec per flow and visual snapshots for print layouts as in §7.
- [x] **Q50 — Text discipline for i18n (resolved):** all UI text in the `it/` and `en/` dictionaries from the first screen; the key-parity test is a hard CI **error** when the two key sets differ, not a warning.
- [x] **Q51 — Theme and colours (resolved):** a Skeleton preset with a saturated primary colour, light only; a custom theme with the school's colours can be swapped in later without code changes; dark mode never.
- [x] **Q52 — Language (resolved):** one language for the whole installation, `ui.locale`, chosen in the first-run wizard and editable in the configuration; it applies to the UI, printed material and exports. No per-user setting.

### Classification and labels

- [x] **Q53 — Fiction reading class (resolved; superseded by Q96: an independent scale of reading levels, step 12.6):** the recommended class, primary schools only, a single value 1…`maxClassYear`, enabled by `classification.fictionByClass`.
- [x] **Q54 — Taxonomies and images (resolved):** the structure of Appendix A is right; its labels and placeholder pictograms serve as test and demo data; the school's real pictograms and names go into `CONFIG_DIR` at installation (`classification:import-images`).
- [x] **Q55 — One genre per book (resolved):** one genre; free keywords stay in `subjects`.
- [x] **Q56 — Label stock (resolved):** default `a4-70x48` confirmed. Half-height labels (`a4-70x24`) and black-and-white printers must also work: the template adapts through variants chosen by the cell height and never relies on colour alone (§3.12). A visual designer for labels, spine bands and cards is step 11.10, part of Phase 11 and therefore of 0.9.0 (owner decision). Drawing and code edit the same files, in both directions (11.16).
- [x] **Q57 — Spine band content (resolved):** exactly as the current printout by default; anything else through the template.
- [x] **Q58 — Kinds and materials (resolved):** two classification kinds (fiction, non-fiction) apply to every material. DVDs exist and are classified like books: they are an item type (`dvd` in `library.itemTypes`, which is generic and extensible), identified by their EAN in `biblio.ean` (§4.1, step 3.6). Loan rules for DVDs are Q68.
- [x] **Q59 — Taxonomy editing (resolved):** JSON at first; the taxonomy editor is the first configuration screen to build (11.1); Phase 11 is required for the release (0.9.0) and starts with it.
- [x] **Q60 — XLSX import (resolved):** CSV only, also after v1; a spreadsheet file (XLSX) from the school register is saved as CSV by hand before importing. No spreadsheet reader will be added.
- [x] **Q61 — Print lists (resolved):** shared, kept until deleted, "svuota dopo la stampa" as an option, no size limit.
- [x] **Q62 — Icons (resolved):** Lucide through its official Svelte package `@lucide/svelte`; Iconify dropped.
- [x] **Q63 — Platforms (resolved):** only `linux/amd64` and `linux/arm64` images, on Linux hosts; native executables for Windows and Linux desk computers (Q149). No 32-bit support (Bun has no 32-bit builds, §3.21). The small runtime facade `#lib/server/runtime/` is kept as good hygiene, not as a commitment to a Node variant.
- [x] **Q64 — Configuration UI scope (resolved, revised):** Phase 11 as listed, required for the release (0.9.0), complete (every setting editable from the UI) and with a single-archive export and import of the configuration.
- [x] **Q65 — Barcode symbology (resolved):** **Code 128** for every new card and label (`barcodes.patron.symbology`, `barcodes.item.symbology`, template default); the existing Code 39 cards and labels keep working because scanning is symbology-agnostic (scanner and camera decode both).
- [x] **Q66 — Genre letters (resolved):** the full list comes from Koha's CCODE authorized values (`docs/reference/classification/koha-ccode.csv`): A Romanzi e Racconti, B Romanzi Storici - Educazione Civica, C Stampato Maiuscolo, D Avventura, E Fantasy, F Miti e Leggende, G Favole e Fiabe, H Fantascienza e Scienza, I Gialli e Horror, L Racconti Umoristici, M Fumetti, N Libri Game, P Lingua Straniera, R Poesia e Teatro; MMM Milano is a non-fiction node. The letters are not initials. The library's pictogram sheet was an example only and is not kept in the repository (step 11.14): BiblioViva ships generated pictograms.
- [x] **Q67 — Single labels (resolved):** all three kinds are needed: the pair (default) plus barcode-only and spine-only print jobs (replacement barcode, new spine band after a reclassification).
- [x] **Q68 — DVD loan rules (resolved):** 5 days and 1 renewal (`circulation.itemTypeOverrides.dvd`), configurable like everything else; the number of DVDs at once follows the patron's `maxLoans`; same label pair.
- [x] **Q69 — Shared accounts and the audit trail (resolved):** the audit log records the account only; no operator-name prompt, not even optional.
- [x] **Q70 — Tailscale account model (resolved):** one school Tailscale account logged in on every staff device (within the free Personal plan, limits to be checked when the guide is written); personal accounts only mentioned in a side note of the setup guide.
- [x] **Q71 — What is erased at anonymization (resolved):** all personal data: first and last name, photo, email, notes, circulation note, block reason, external id and card number. Everything that allows statistics stays: class, section, patron type, loan history with its snapshots.
- [x] **Q72 — Class per copy (resolved):** copies of the same title may sit in different class shelves (wrong in principle, practical for this library). `classification.classPerItem`, default `false`; when on, `item.reading_class` replaces `biblio.reading_class` (only one of the two is ever filled). The catalogue import detects the situation during validation and asks whether to enable the flag (§3.17, §3.22).
- [x] **Q73 — Data model trimmed to the Koha fast framework (resolved):** dropped `contributors`, `edition`, `language`, `summary`, `pages`, item `location`, item `price`, second item note; `subjects` kept; `physical_description` replaces pages/illustrations/size; `author` and `publisher` mandatory with configurable special values (`Anonimo`, `AA. VV.`, `s.n.`, `s.l.`); Dewey numeric part only; `in_repair` stays as an item status.
- [x] **Q74 — Imports validate first (resolved):** every import validates the whole file, asks its questions, and commits in one transaction only when there are zero errors and the operator confirms (§3.22). No partial imports.
- [x] **Q75 — Periodicals (resolved):** minimal support: `biblio.issn`, item type `rivista`, `item.enumeration` for the issue; no subscription management.
- [x] **Q76 — Review follow-ups (resolved):** removing students during the synchronisation needs `anonymize`, which only `admin` holds by default (fine as is); `cards.validityMonths`, `cards.showPhoto` and the `valid_until` field stay for other schools; the external id is not needed by this library but stays supported through a second CSV format with `matricola` as first column, detected automatically or chosen by the operator (2.6).
- [x] **Q77 — What "mobile" means for tests (resolved):** Chromium with a phone-sized window is enough; no Android device or emulator. The mobile viewport is 412 × 915 CSS pixels with device scale factor 2, the size a recent high-resolution phone reports to the browser, so pages are not designed for tiny screens.
- [x] **Q78 — One configuration file or several (resolved):** several. The owner wants templates for cards and labels (and similar bulky, repetitive sections) as separate files that can be copied and edited to make new ones. `config.json` keeps the core; `<section>.json` fragments, `labels/stocks/*.json` and one folder per template are merged or discovered at load time (§3.6, step 2.4a). Appendix A stays a single document for readability.
- [x] **Q79 — Manual blocking of patrons (resolved):** none. The owner does not need a "blocca utente" feature: the block/unblock action, the `blocked` status, the `block_reason` column and the `patron_blocked` desk message are removed. Circulation restrictions come only from the rules (loan limit, overdue policy, `blockIfOverdue`); the circulation note remains the way to leave a message for the desk.
- [x] **Q80 — Importing patron photos from Koha (resolved):** yes, in the Koha migration chapter. Koha keeps the pictures in the `patronimage` table (`borrowernumber`, `mimetype`, `imagefile` BLOB) [VERIFY on the school's Koha version]; the repo ships a documented `mysql` export that writes one file per patron **named after `borrowers.cardnumber`** (`<cardnumber>.jpg`, they are expected to be JPEG) into a folder, and BiblioViva imports that folder with a simple procedure (step 3.9b): match by card number, run each file through the census photo pipeline (WebP 480 × 640, EXIF dropped), report the unmatched ones. Photos and covers are always **files** under `DATA_DIR/uploads` (§3.10); the database stores only their paths — no binary blobs in SQLite.
- [x] **Q81 — Language packs from the configuration folder (resolved):** yes. English stays built in as the base; the Italian dictionaries **stay in the repository** (`src/lib/i18n/it/`, tested with the parity rule) and are copied into `CONFIG_DIR/i18n/it/` at first run as the example to clone; any other language is a folder in `CONFIG_DIR/i18n/<code>/` validated before loading (same files, keys and placeholders as English, a `pack.json` with name and target version), rejected with a readable warning when invalid and merged over English key by key when valid (gaps logged, never a crash). The build-time "missing key fails the build" rule keeps applying to the built-in languages; for packs it becomes a runtime validation with fallback. Step 1.14.
- [x] **Q82 — Database migrations until 1.0 (resolved):** no incremental migrations before the real 1.0, field tests included. The single migration of ADR-011 is regenerated from the schema at every change through 0.9.x as well; a database in use at the school during the field tests is carried across a schema change by exporting the data ("Esporta tutto" or the granular export of 11.12) and restoring it into a fresh database, never by a migration. Incremental migrations start at 1.0.0 (9.37: a backup before them, an upgrade test from every release).
- [x] **Q83 — What the catalogue grid loads (resolved):** nothing until a filter is set, or until **Mostra tutti i libri** is pressed (Q156: the whole catalogue, to see and export it). The grid loads when any filter is chosen or when the text search has at least 3 characters (a scanned barcode or ISBN still opens its record at once); the page shows a short hint in place of the grid otherwise. Implemented in 9.2.
- [x] **Q84 — Series (resolved):** the owner wants the series and the number in the series (Harry Potter, 3), reversing that part of Q73. SBN records carry the publisher's *collana* in UNIMARC 225/410, not the narrative series (no Salani Harry Potter record has one), so the series is typed by hand with suggestions from the catalogue, and a lookup fills it only from a real series (MARC 21 490/800/830); the collana is ignored. Step 9.14.
- [x] **Q85 — Which record a lookup uses (resolved):** up to 20 records (one ISBN can have one per reprint); an ISBN lookup opens the form with the most complete record, with "Altre schede" to see and pick the others; a title/author search, where the candidates are different editions, shows the list ordered by completeness. This revises the "never pick for the operator" rule of 3.5–3.6 for ISBN lookups only. Step 9.14.
- [x] **Q86 — Where the imports live (resolved):** the four imports (catalogue, patrons, open loans, patron photos) are gathered in Administration → Importazioni (`/admin/imports/…`), used when moving from Koha and, for the class lists, once a year by whoever runs the class upgrade; the Catalogo and Utenti pages no longer show an import button, and the default `cataloging` and `membership` roles lose `catalog.import` and `patrons.import`. Also settled with it, the layout rule of the page headers: the header holds the actions on the page (create, edit, print; one primary at most), the other pages of an area go in a row of choice buttons under the title (`AreaTabs`), as the circulation desk already did. 9.13 round 13.
- [x] **Q87 — Automatic submit of scanned codes (resolved):** none. The code field sends on Enter only; a handheld scanner is configured to send Enter after the code (its usual factory setting), and a person typing can check the code before sending. The field opens the phone keyboard with letters, since codes carry letters (no numeric keyboard, no keyboard button). 9.13 round 16 and 33.
- [x] **Q88 — Wishlist (resolved):** a list of desired books for the desk and the cataloguers (`loans` or `catalog`), fields title, author, series, number (at least one of title, author, series), plus a free note, the patron who asked (optional, only visible with patron access, erased with the patron) and a request counter (the same book asked again adds a request); "Cataloga" opens "Nuovo libro" prefilled and removes the wish once the record is saved; while typing, the catalogue and the list are checked for the same book (a warning, saving stays possible). Step 9.15.
- [x] **Q89 — Running without Tailscale (resolved):** a basic mode on the local network over plain HTTP is offered next to the Tailscale deployment, with limited features (no camera, no app installation, no remote access); to be documented in the installation guide. Step 8.8.
- [x] **Q90 — Configurable barcodes (resolved):** the formats of copy barcodes and card numbers become configuration, for other schools and for this library too, which will move its new books to a new format; legacy codes keep working, only new copies and cards change. Presets by default, plus a pattern editor for full configurability (fixed-width tokens, no free regex). Binding rule: the formats chosen for copies and cards must never be confusable — structurally disjoint (after the scanner repairs and against the other kind's legacy formats too) and visibly different by at least one sign: a length difference of 2 or more, a letter (check or literal) in a different position, or a different separator pattern. Phase 12, study `docs/studies/barcodes-and-school-classes.md`.
- [x] **Q91 — New formats and check characters (resolved):** copies `YYYY-CNNNN` (year, check character, zero-padded counter), cards `CNNNNNN`; the check character is a choice among Luhn, Damm and a check **letter** (mod 23 on the 23 letters without `I O Q`; the study lists the algorithms considered).
- [x] **Q92 — Default check character (resolved):** the mod-23 letter for both copies and cards — it is the strongest of the three, makes a new code impossible to confuse with a legacy all-digit code or an ISBN even structurally, and makes the card visibly different at a glance; Luhn and Damm stay available.*
- [x] **Q93 — Library code and keyboard layouts (resolved):** the `{lib}` library-code token is supported but not used by this library; scanner repair tables for the Italian, Spanish, German, French, UK and US layouts are included.
- [x] **Q94 — School structure (resolved):** class and section are no longer attributes of the patron: the **group** becomes its own object in the database (`class_group`), with the level or levels it hosts (pluriclassi are groups with several levels), and each student has their own level. Levels are an ordered configurable list with stages; infanzia is managed like the other schools; the istituto comprensivo (infanzia + primaria + secondaria I, promotion across stages) is one of the choices. Italian presets by default and ready presets for other countries. Class label `3 B` by default, configurable; the section is kept at promotion by default.
- [x] **Q95 — History and live data (resolved):** the loan history is a photo of the situation at the time and never changes (snapshots are not rewritten by renames); reports on live data follow the current names. No compatibility with the old columns while the project is in development (before 1.0).
- [x] **Q96 — Reading levels (resolved):** an independent scale (`classification.readingLevels`), not the school levels; the default proposes one level per class for primaria and none for infanzia and secondaria, editable.
- [x] **Q97 — Class in the student import (resolved, see Q115):** the class is given in one column `class` (matched against the labels of the existing classes) or in two columns `level` + `section` (resolved to a level and a group), as the operator chooses in the template (9.19).
- [x] **Q98 — When Phase 12 runs (resolved):** required for 0.9.0, carried out after Phase 11 and before the remaining steps of Phase 9 (a new phase because it is a new part of the project, not a refinement).
- [x] **Q99 — Who manages the groups (resolved):** `admin` only: creating, renaming, re-levelling and archiving groups (Amministrazione → Classi); whoever holds `patrons` only assigns patrons to existing groups. The class upgrade stays `admin`.
- [x] **Q100 — Groups as cohorts (resolved):** permanent groups: a group advances with its pupils at the class upgrade (`3 B` becomes `4 B`, the same object, which also suits the per-class notices to teachers of 10.2) and is archived when its pupils leave. Teachers need a kind of class configured in a special way: the **teacher group** (no level, never promoted, untouched by the synchronisation; details in Q102).
- [x] **Q101 — Wizard and demo data (resolved):** the school and code choices are steps of the first-run wizard, before the demo-data question; the demo data are generated from those choices (classes, reading levels, barcode formats), not copied.
- [x] **Q102 — Teacher groups in detail (resolved, the default accepted):** a group kind `teachers`; the wizard creates one named `Docenti` (from the installation's language), which new teachers get automatically; `admin` may add others (e.g. one per stage in a comprensivo, with an optional stage for the filters); every teacher belongs to exactly one teacher group; the default card keeps printing `Docente` for teachers, and the overdue notices group teachers by their teacher group after the classes.
- [x] **Q103 — When Phase 13 runs (resolved):** required for 0.9.0, after Phase 12 (it needs the class as an object) and before the remaining steps of Phase 9, so the operator guide and its illustrations cover it.
- [x] **Q104 — Where the photos come from (resolved):** four ways: single photos imported one file per patron, taken with the camera or uploaded from the patron's page, the camera census, and the bulk import for a class or list from a scanned or photographed picture with portrait frames (the photographer's sheet, cards on a table, a page of ID photos). No face detection: group photos without frames are out of scope. Owner note: the "Censimento" tab must say "Censimento foto" like its page; the survey of similar mismatches is in Phase 13 and fixed with 13.3.
- [x] **Q105 — Limits (resolved):** the defaults stand (frames with height/width between 1.1 and 1.6; pictures up to 32 MB, stored with the longest side at most 4 000 px; up to 60 frames) but every value is configurable (`photos.sheet`, editable from the photos editor). Note from 13.1: the minimum default went to 1.0, because the photos of the demo cards measure 1.10–1.18 and 1.1 lost some of them.
- [x] **Q106 — How long a class picture is kept (resolved, revised):** until the class upgrade, which deletes every class picture (or earlier, by hand; a list's pictures also go with the list); anonymizing a patron during the year paints over their frame in the picture (irreversible) and erases its photo, and the picture stays with the class (owner decision).
- [x] **Q107 — Face detection and name reading (resolved):** not now; listed among the possible future improvements (10.11).
- [x] **Q108 — Which patrons the drop-down offers (resolved):** only the patrons of the chosen class. Factored with the patron lists: the census chooses among classes **and** patron print lists, showing only those with at least one patron without a photo; the drop-down offers the members of the chosen class or list.
- [x] **Q109 — The demo picture (resolved):** `docs/reference/demo/class-cards.jpg` is shipped as `demo/census/class-cards.jpg` (the sample of a scan, with a sample of a photo made from it, Q126) and offered by "Esempio da scanner" (the photo by "Esempio da foto") only when demo data are loaded, on a class or list with a photo missing (the seeded class 2 C has none); it is also the e2e fixture and the source of the guide's illustrations.
- [x] **Q110 — Testing on several browsers (resolved):** besides the everyday Chromium runs, an opt-in mode runs the tests on Chromium, Firefox and WebKit (`bun run test:browsers`); the default stays Chromium only, and the three-engine run is required before 1.0 (9.10). Q49's "Chromium only" now describes the everyday runs.
- [x] **Q111 — Cloudflare Tunnel for the school's installation (resolved, the default accepted):** could the school reach BiblioViva through a Cloudflare Tunnel instead of Tailscale? It matters because a public tunnel turns "only devices on the tailnet see the login page" (Q18, Q21) into "anyone on the internet sees it", with shared role accounts as the only defence, and because Cloudflare ends TLS and sees in clear the names, classes and photos of minors (one more data processor for the school under the GDPR; Tailscale encrypts end to end and keeps the certificate on the library's machine). Cloudflare Access (an e-mail code in front of the site, free for a few dozen users) would close the first gap but not the second. — *Decision: not offered for the school's installation; Tailscale stays the way in and the local-network mode (Q89) the way without it. Recommendation: keep the default; if a school ever needs it, document it as an alternative with Access required, never a bare public tunnel.*
- [x] **Q112 — The public demo (resolved, the defaults accepted; step 9.17, ADR-028):** a public instance with the synthetic demo data behind a Cloudflare Tunnel, reset every day. To decide: (1) when it resets; (2) what is blocked so that one visitor cannot spoil it for the others; (3) whether the metadata and cover lookups are real; (4) where it runs; (5) whether it is required for 0.9.0. — *Decision: (1) every day at 04:00 in `library.timezone`, from a golden copy of both volumes, said on the login page; (2) blocked: staff passwords and accounts, configuration import, backup restore, picture uploads (patron photos, covers, class pictures; the shipped demo picture stays) and import files over a size cap; (3) mock provider, no outbound calls; (4) an Oracle Cloud Always Free virtual machine with the `small` profile (Q119), on a domain managed by Cloudflare (`demo.biblioviva.org` when 9.7 has its domain); (5) not required for 0.9.0, done when the presentation site (9.7) can link it.*
- [x] **Q113 — Segnalazioni (resolved; step 9.18, ADR-029):** the owner asked for staff notes like post-its: anyone writes them, only the administrator archives them, and the administrator can put some at the top of the dashboard, in a section before the reports shown as tiles. To decide: (1) who may change a note once written; (2) how long a note stays on the dashboard; (3) the colour of the post-its; (4) the details left to the defaults. — *Decision (owner): (1) nobody, not even the administrator: a note is written once, a wrong one is archived and written again; (2) until the administrator takes it off the dashboard or archives it, no expiry date; (3) chosen by whoever writes it among five post-it colours (yellow by default, pink, green, blue, orange), decoration only. Defaults: every account writes and reads notes, no new permission; the archive is readable by everyone, the administrator restores and deletes archived notes; at most 500 characters, a hint against writing pupils' personal data; the pinned notes also open the checkout desk of the accounts that never see the dashboard; an administrator's dashboard has a tile with the open notes; the area has its own top-bar colour (petrol blue, 9.16).*
- [x] **Q114 — Screenshots of the app in the documentation; a static documentation site (resolved, owner; §3.23):** how the manual, the guides and the presentation site show BiblioViva's screens, and where the documentation is published. — *Decision (owner): screenshots generated from the running app with the demo data by a Playwright run (`bun run docs:shots`), never taken by hand, in lossless WebP, in every language of the site, not committed; the documentation site is static and never served by BiblioViva. Defaults applied: (1) a shot list in `docs/shots.ts` (page, window, steps, crop); (2) the three windows of Q132 (computer, tablet, phone); (3) the documentation is built by a Bun script into `site/dist/` (ADR-043), published on GitHub Pages as `docs.biblioviva.org` (Q131) (the owner: the site has a presentation and a technical part besides the user manual; the app's help icons link to it); (4) the pages of other programs as mocks drawn in the repository, never screenshots taken by hand (ADR-046); (5) the Markdown stays the source of the prose, the PDF is printed from the site; (6) one documentation, the current release's, without versions or selector (owner, ADR-042).*
- [x] **Q115 — Import columns (resolved, owner request; step 9.19):** the columns of every import file have English names, the only ones accepted (no Italian or Koha aliases; the Koha queries output the English names); the operator generates the template with the columns they choose, the required ones always included; a key left out is allowed and the wizard says what happens (cards and copy barcodes generated, copies grouped by ISBN, students matched by name and class). Students and teachers have two separate imports. Required: students `first_name`, `last_name` and the class (`class`, or `level` + `section`); teachers `first_name`, `last_name`; catalogue `title`, `author`, `publisher` (the classification may come later, Q117); loans `card_number`, `barcode` (dates optional: today and the due date of the loan rules). The template carries the header only.
- [x] **Q116 — Report editor (resolved, owner request; step 9.20):** reports are edited in the application with a guided editor (source, filters fixed or asked, rows, optional columns, measure, chart; no SQL) and an SQL view for advanced reports over the same file; a guided report can be turned into an SQL report, never the other way. The engine shows pivot tables with dynamic columns and totals (the owner's example: loans of a period by class year and section, teachers as one row counted in the total only; the empty cells of the Koha example come from wrong data in Koha and cannot happen here). Built-ins are customised (same `id`, back to the original) or duplicated like the print templates, and new ones are added. The review of the built-ins is accepted as proposed: five removed (`active-loans`, `pending-labels`, `patrons-without-card-or-photo`, `audit-summary`, `renewals-stats`), three reshaped (class × section pivots, loans by classification), four added (reading index by class, loans by school year, classification by class year, age of the collection).
- [x] **Q117 — Classification later (resolved, owner request; step 9.21):** a book may be saved without classification everywhere (import, record form, fast add) and waits in the tab "Da classificare" of the Catalogo area, with a flow that proposes the books one after another and a dashboard tile; its copies are not lent until it is classified (the desk refuses them, not forceable); the barcode label prints, the spine band and the call number wait for the classification.
- [x] **Q118 — What a visitor of the public demo may change (resolved, owner review; step 9.17, ADR-028):** the demo must show every feature without letting one visitor spoil it for the others or freeze the host. — *Decision: (1) the administration is visible and can be tried, but every write of the configuration is refused ("Salva" says why); (2) the library's data (patrons, books, loans, classes, lists, inventory) are shared by every visitor and changed freely until the nightly reset — no copy per visitor; (3) the staff notes stay writable with a daily limit per address and the length cap — what a visitor writes is replaced by an example (Q121); (4) reports written in SQL are off (no way to stop a statement that never ends), the guided reports work.*
- [x] **Q119 — Where the public demo runs (resolved, owner request; step 9.17, ADR-028):** a free host that keeps the demo online. Checked: Hugging Face Spaces (Docker Spaces need a paid plan), Fly.io (no free tier), Koyeb (free tier only for Postgres), Railway (trial credit), Google Cloud Run (card, US regions, scale to zero), Render (free, but 512 MB, 0.1 CPU, asleep after 15 minutes with a one-minute wake), Northflank (sandbox with unstated compute). — *Decision: an Oracle Cloud Always Free Arm virtual machine (2 OCPU, 12 GB), or the 1 GB AMD `VM.Standard.E2.1.Micro` with a 2 GB swap file when no Arm capacity is available, with an ephemeral public IPv4 address (free; a NAT gateway is not) and the container limited to 512 MB and 1 CPU so it fits either shape, the account on pay-as-you-go inside the free resources so the idle demo is not reclaimed, behind the Cloudflare Tunnel; the daily reset moves inside the container (the demo built afresh at every start, exit at the reset time, Docker restarts it), so the same image works on any host.*
- [x] **Q120 — The language chosen by the browser (resolved, owner decision; steps 9.17, §3.16):** the language of a request taken from a cookie (`bv_lang`, a technical cookie, no consent needed), then from the browser's preferred language (`Accept-Language`) among the available ones, then from `ui.locale`; a switch "Italiano · English" writes the cookie. The server already resolves the language per request (`resolveLocale` in `#lib/i18n/server.ts`, the `?lang=` override of the tests); the messages built on the server (the demo's refusals, exports, slips) would take the request's language instead of the installation's. Only the interface changes: the data (classes and stages, item types, titles, notes, the school preset) keep the language they were written in. In the public demo it would show the interface in the visitor's language; in a school's installation it would be a language per device, against the rule of one language per installation. — *Decision: in a school's installation the language stays the one configured in the settings, one per installation, chosen in the wizard and in Amministrazione → Aspetto e lingua, with no switch, no cookie and no browser language. The **public demo only** (`DEMO_PUBLIC=1`) follows its visitor: the cookie `bv_lang`, then the browser's preferred language among the available ones, then `ui.locale`; a switch with a globe and the codes (IT · EN, the same as on the home page and the documentation; a drop-down once there are more languages) sits on the login page and in the top bar and writes the cookie, shared on `biblioviva.org` so that the home page, the documentation and the demo keep one choice (ADR-047).*
- [x] **Q121 — What the public demo keeps of what a visitor sends (resolved, owner decision; step 9.17, ADR-035):** text and pictures written by one visitor are read by every other visitor until the nightly reset, the patrons and the photos look like a school's, and no word filter can guarantee that nothing offensive or malicious is shown; a private copy of the data per visitor would keep it away from the others. — *Decision: no private copy per visitor. Every flow can be tried to the end, but the server never keeps the content a visitor sends: it is replaced by an example, in one place in the services (`#lib/server/demo/content.ts`), so it holds for direct calls of the remote functions too. Pictures (patron photos, covers, the photos of the ZIP import, pictograms): the bytes are dropped and the demo's placeholder with the date and time drawn on it is stored. Staff notes: "DEMO – segnalazione del <data e ora>", colour and "In evidenza" as chosen. Patrons: names from the fake-name generator, email and external id emptied, notes "Nota demo del …". Records: "Libro demo del …" by "AA. VV.", the mock provider's values kept. Classes, print lists, inventories, wishes and reasons: "… demo del <data e ora>". CSV imports: only the example file of the demo, recognised by its fingerprint. Free: codes from closed lists, dates, numbers, barcodes and card numbers validated by the format table, ISBN; the call number generated from the configured format. The visitor is told in the login box and by a notification after a save that replaced something. Any visitor may archive and delete the notes of the others (they share the administrator's account), and the demo stores no visitor's address.*
- [x] **Q122 — The patron's contacts (resolved, owner decision; step 9.22):** the email of a student or teacher is the address the school gives them, for internal mail with no access from outside; it carries the notices of 10.2 and may later serve as an internal user name. — *Decision: the email is shown on the patron's page and edited in the patron form; the phone goes (database, form, exports, demo).*
- [x] **Q123 — Original title (resolved, owner decision; step 9.23, reversing that part of Q73):** the same book translated in different editions often has different titles. — *Decision: `biblio.original_title`, filled only when the book is not in its original language: from SBN 500$a when 101$c differs from 101$a, by hand otherwise; shown, edited, imported, exported and searched everywhere a title is used to find a book.*
- [x] **Q124 — Search with typing mistakes (resolved, owner decision; step 9.24):** a mistyped title or name must still find the book or the patron. — *Decision: books are searched by title, original title, author's surname, barcode and ISBN (the other fields as today), patrons by first name, last name and card number; mistakes are forgiven on titles, original titles, surnames and names, never on codes. Every word counts: when the exact search finds fewer than 3 results, the approximate ones follow, those with every word first, marked "Simile". The existing JavaScript components are surveyed first; without a clearly better one, our own code over the FTS vocabulary; no SQLite extension.*
- [x] **Q125 — Notable dates (resolved, owner decision; step 9.25):** the staff want to mark dates such as the readings in a class or the deadlines of the bookmark contest. — *Decision: a table of the database, not configuration; a title and a note in free text, one day or a period; no link to classes and no types (configurable types are a possible later development, 10.12, not for 1.0); every account reads them, accounts with `loans` write them; a dashboard section "Prossime date"; examples in the demo data.*
- [x] **Q126 — Scan and photo in the census (resolved, owner decision; step 9.26):** on a scan the frames are rectangles that may be turned by any angle but are never skewed; on a photo they are quadrilaterals deformed by the perspective as well as turned. — *Decision: the scan detection finds rectangles turned by any angle, calibrated on about ten real scans; a scan sent as a photo gives the same frames as a scan (the photo detection falls back on the scan's rectangles when its quadrilaterals find few photos); the demo offers two samples, the current picture as a scan and a photo made from it with a perspective.*
- [x] **Q127 — Cards on both sides of the sheet (resolved, owner decision; step 9.27):** the template designer stays as it is (front and back are separate faces). — *Decision: at every print the operator chooses side by side (as today, for printers without two-sided printing) or both sides with the printer's two-sided printing; the backs go at the mirrored places, moved by an offset measured with a calibration (a 150 × 100 mm sample card: cut along the outline on side 1, read the two rulers on side 2, type the two values).*
- [x] **Q128 — Margins of the label stocks (resolved, owner decision):** the label sheets sold give the size of the labels exactly; between makers only the top margin changes (usually 3–4 mm). — *Decision: the stocks stay as they are, with the top and left margins; the bottom margin is what is left, no field for it.*
- [x] **Q129 — A computer switched off at night (resolved, owner decision; step 9.33):** BiblioViva may run on the desk computer itself, switched off at the end of the day, so the nightly backup would never run. — *Decision: at start BiblioViva makes one backup when the last scheduled one was missed (on by default, `backup.catchUp`).*
- [x] **Q130 — Windows (resolved, owner decision; superseded by Q149: a native installer, BiblioViva as a service, step 9.57, ADR-057):** must BiblioViva run on a Windows PC? — *Decision: yes, in Docker Desktop with the WSL 2 back end, the same image as on Linux, with named volumes; a PowerShell setup script beside `setup.sh`, and the Windows path in the setup guide.*
- [x] **Q131 — Where the home page and the documentation live (resolved, owner decision; §3.23, 9.7, ADR-039):** one site or two, and on which host? — *Decision: two. The home page on `biblioviva.org`, uploaded by hand to Cloudflare Pages from `home/` (not versioned, Italian and English, one short script for the scroll effects); the documentation on `docs.biblioviva.org`, published by GitHub Pages from `site/` (versioned, sections Manuale, Amministrazione, Installazione, Aiuto, Tecnica); the public demo stays on `demo.biblioviva.org` (9.17). GitHub Pages serves one domain per repository, so the home page goes to the host the demo already uses.*
- [x] **Q132 — Windows of the screenshots (resolved, owner decision; §3.23):** which sizes do the generated screenshots come in? — *Decision: three — computer 1280 × 800 at scale 1, tablet 834 × 1194 at scale 2 (an upright 11-inch tablet), phone 412 × 915 at scale 2; a figure with more than one has a Computer / Tablet / Telefono switch.*
- [x] **Q133 — The way to 1.0.0 (resolved, owner decision; 9.6, 9.10, 9.36, 9.37):** how is BiblioViva published and when does it become 1.0.0? — *Decision: BiblioViva is published from a new public repository that starts from one snapshot commit (the private repository with the history becomes `biblioviva-archivio`), and the **public beta** starts with that publication (ADR-048); 0.9.0, the complete version, is its first tagged release, for the school year 2026/27, until June 2027; 1.0.0 comes for the start of the school year 2027/28 (September 2027), when the school uses it for real; from 1.0.0 every update carries the data forward with migrations (9.37).*
- [x] **Q134 — Search in the documentation (resolved, owner decision; §3.23, 9.7):** a static site has no server to search. — *Decision: Pagefind, a static index built with the site, one per version and language, its script loaded only when the search opens, the A–Z index without JavaScript; an ADR when 9.7 adds the dependency.*
- [x] **Q135 — Photos and covers switched off (resolved, owner decision; 9.38):** may a school do without patron photos or book covers? — *Decision: yes, each with its own switch (`photos.enabled`, `covers.enabled`), on by default and asked in the wizard; off, everything about the feature disappears — pages, buttons, thumbnails, lookups — and the shipped card templates are the versions without the photo; the stored files are kept.*
- [x] **Q136 — Which language packs (resolved, owner decision; step 9.39):** which languages are published as packs? — *Decision: French, Spanish, Portuguese of Portugal (`pt-PT`) and of Brazil (`pt-BR`), German, Dutch, Catalan, Romanian, Hungarian, Czech, Slovak, Polish, Slovenian, Croatian, Greek, Swedish, Norwegian Bokmål (`nb`), Danish, Finnish, Turkish, Russian, Ukrainian, Simplified Chinese, Japanese, Korean (25 packs besides the built-in Italian and English); Arabic and Hebrew wait until the interface can be laid out right to left.*
- [x] **Q137 — A beep on a camera read (resolved, owner decision; step 9.40):** should the phone make a sound when its camera reads a code, against the silence of Q40? — *Decision: yes, a short beep generated in the browser (no audio file), only for the camera and only when a read is taken; four sounds to choose from in Amministrazione → Codici a barre (Cassa, Lettore, Conferma, Arpeggio) or none, Conferma by default. The desk itself stays silent.*
- [x] **Q138 — Class names for the countries of the language packs (resolved, owner decision; step 9.41):** can the school structure write the classes and school years of every country of the packs (Q136)? — *Decision: yes, with seven changes, all accepted: a label template per stage that may leave out the group; a `next` of a level that can be a list of choices (or leaving) for paths that split; the start and the name of the school year proposed by the preset; the card's class line as a template and the fixed Italian words of the shipped cards and slips from the dictionaries; the order of classes in the installation's language; register matching with NFKC, more ignored marks and aliases per level; preset names in every language, the language's countries first, and presets for the countries that lack one.*
- [x] **Q139 — The item type on the record (resolved, owner decision; step 9.45):** the item type and the segnatura moved from the copy to the record? — *Decision: only the item type — the **material** in the interface —, always the record's (one material per title: a book's copies are all books, a DVD's all DVDs; a reference copy is a copy "not for loan", a flag that stays on the copy, and "consultazione" is no longer a material, 9.49). The segnatura stays on the copy, because the level per copy changes it (Q143). A change of type for many titles is a batch action on the selected records of the catalogue, no longer in "Modifica le copie"; the catalogue import asks, when the copies of one record have different types, whether to give the record the type of most of its copies, and refusing turns those rows into errors (§3.22).*
- [x] **Q140 — Where the help button goes (resolved, owner decision; step 9.47):** five placements were drawn in a mock (as today; a "Guida" button with text in the top bar's corner; a round button beside the page title; a "Guida" entry in the sidebar; a floating button). — *Decision: on the computer the "Guida" button with text in the top bar's corner, on the phone the round button beside the page title, both filled with the primary colour like the floating button of the mock.*
- [x] **Q141 — The icon of the problem boxes (resolved, owner decision; step 9.46):** the warning triangle repeated on every box was ugly. — *Decision: one icon only, a life buoy in a tinted tile beside the heading "Possibili problemi"; the boxes carry their arrow only.*
- [x] **Q143 — The segnatura (resolved, owner decision; step 9.50):** the segnatura is a free string with the level in the middle; how is it kept coherent among the copies of a title? — *Decision: it is computed, never typed whole: a scheme chosen in the wizard and in Amministrazione (the order: genre and level, level and genre, genre only, free; the end: the author's initials computed, proposed and editable per title, or nothing; the patterns editable by hand) makes it from the classification, the copy's level, the author and title, a text of the title and a text of the copy where the scheme has them. Every copy stores the result, recomputed by the server after each change; the free scheme keeps a string per copy for a library that wants it. The default is the library's own: `B 4 DEL`, the initials computed.*
- [x] **Q142 — A language pack at the start (resolved, owner decision; step 9.48):** must a school whose language is a pack complete the wizard in Italian or English first? — *Decision: no; the wizard's first screen installs a pack of the release (or an uploaded zip), the wizard goes on in it and it becomes the installation's language. English and Italian stay the built-in choice for the wizard and the default.*
- [x] **Q144 — Personal accounts (resolved, owner decision; step 9.51):** the wizard makes shared accounts per role; must a school be able to give each person an account, and assign permissions person by person? — *Decision: personal accounts are made from Amministrazione → Account del personale with one or more **roles** (the profiles: bundles of permissions, edited on the same page), never with single permissions; the account menu changes one's own password, an administrator can ask for a change at the first login. The word stays "Ruoli".*
- [x] **Q145 — A loan right after a return (resolved, owner decision; step 9.52):** a pupil returns a book and borrows another at once; must the return stand for reading the card? — *Decision: yes on the Prestito desk (a copy on loan read with no patron chosen is returned and its borrower is chosen); the Restituzione desk offers "Presta a <nome>" after each return.*
- [x] **Q146 — Diagrams and libraries in the technical documentation (resolved, owner decision; step 9.53):** *Decision: the ER diagrams of `docs/database.md`, checked against the schema, become pictures on the site (rendered at build time); the libraries move to a generated technical page, linked from Informazioni in place of its tables.*
- [x] **Q147 — The accessibility target (resolved, owner decision; step 9.54):** WCAG 2.1 AA, the legal reference of
  the AgID guidelines today, or WCAG 2.2 AA, the reference of EN 301 549 v4.1.1? — *Decision: WCAG 2.2 AA, which
  includes 2.1 AA. Default taken for the required fields: an asterisk after the label, read as «obbligatorio», and one
  line above the form explaining it.*
- [x] **Q148 — `publiccode.yml` (resolved, owner decision; step 9.55):** describe BiblioViva for the Developers Italia
  catalogue? — *Decision: yes; the file now, the listing once the public repository exists.*
- [x] **Q149 — An installable BiblioViva (resolved, owner decision; steps 9.56–9.58, ADR-057):** can BiblioViva be
  installed on a desk computer like any other program, with the least use of its resources (the study
  `docs/studies/installable.md`)? — *Decision: yes, as one executable built by `adapter-bun`'s `compile` option; no
  Tauri (the window is the browser in app mode, Edge on Windows), no Electron, no Flatpak. On Windows an installer runs
  BiblioViva as a service from start-up and replaces Docker Desktop (Q130). On Linux an AppImage, the advised choice
  when the library has one computer; when several computers use BiblioViva, or it must answer while the desk computer
  is off, a dedicated computer that stays on, with Docker or with the Debian package of Q153, stays the advised choice
  (in a library with Windows PCs only, the installer on the PC that stays on).*
- [x] **Q150 — Signing the Windows installer (resolved, owner decision; step 9.61):** how does the installer avoid
  SmartScreen's warning? — *Decision: signed through the SignPath Foundation, free for open-source projects, applied
  for once the public repository and a first release of the installer exist; until then the guide explains the
  warning.*
- [x] **Q151 — Backups in the native packages (resolved, owner decision; step 9.59, ADR-058):** the `offsite` service
  (rclone) in a native package? — *Decision: no; the operator chooses the folder of the automatic backups
  (`backup.dir`: a second disk, a USB drive, a network folder), and the Amministrazione page shows a reminder while the
  backup is not configured.*
- [x] **Q152 — New versions (resolved, owner decision; step 9.60):** how does an installation learn of a new release?
  — *Decision: Informazioni says when a newer release exists and links to it and to the update guide; nothing is
  downloaded or installed automatically.*
- [x] **Q153 — A Debian package; macOS (resolved, owner decision; step 9.62, ADR-057):** a `.deb` beside the AppImage,
  and a Mac package? — *Decision: a `.deb` for amd64 and arm64 with a systemd service, the way to install BiblioViva
  on a dedicated Debian-family computer without Docker; no APT repository and no automatic update, only the notice of
  9.60. macOS is not supported: the executable cross-compiles for it, but a program macOS accepts needs Apple's
  signing and notarization (a yearly fee), a launchd service, its own `yaz-client` and a Mac to test on, for a platform
  few Italian school libraries use (§3.21).*
- [x] **Q154 — The rules in the documentation (resolved, owner decision; step 9.63, ADR-059):** a page for the head
  teacher and the DPO (the study's QA3)? — *Decision: a section of its own, **Normativa**, before Tecnica, with everything a
  school's offices need (data protection with ready texts, accessibility, open source and `publiccode.yml`, security),
  downloadable as a PDF; on the home page a section that sums it up, after the one on the data that stay at school.*
- [x] **Q155 — The school inventory (resolved, owner decision; step 9.64):** the inventory number, origin and value of
  the copies and the two lists for the office (QA4)? — *Decision: yes, before 0.9.0, optional and off by default; the
  value is the price that Q73 dropped, kept only with the inventory on.*
- [x] **Q156 — MARC (resolved, owner decision; step 9.65):** MARC export, and import (QA6)? — *Decision: both before
  0.9.0; the catalogue list gets a button that shows the whole catalogue (an exception to Q83), so that all of it can
  be exported, and the export menus of books and copies offer MARC.*
- [x] **Q157 — Accessible books (resolved, owner decision; step 9.66):** a preset for high-readability, CAA, audiobook,
  large-print and tactile books (QA7)? — *Decision: yes.* The conformance page `docs/accessibility.md` is kept and
  updated at each pass of 9.3 (QA2, yes).
- [x] **Q158 — The installation questions (resolved, owner decision; step 8.7, ADR-060):** a sequence of choices on
  the first page of Installazione instead of the table of the paths? — *Decision: yes, selects that open one after
  the other (computers, phones, the computer and its system, the network, the method for experts, the disk, the
  photo, the backups, the data), the result composed beside them; the flow drawn in Tecnica. On a dedicated Linux
  computer the guide advises **Docker with Tailscale** (the compose file is ready to copy, like many projects show
  it) and the **Debian package on the local network**; the question of the method stays, marked for experts. No
  other question for now; the times of the steps are estimates.*
- [x] **Q159 — Early renewals (resolved, owner request; step 9.68):** should the desk warn when a loan is renewed
  too soon? — *Decision: yes, when less than half of the days of the loan's current period have passed; the
  warning says so and asks to confirm, or to cancel the renewal.*

- [x] **Q170 — Visits of the classes (resolved, owner request; step 9.70, ADR-062):** some primary schools bring
  each class to the library on a weekly timetable; should BiblioViva know it, and when? a) before 0.9.0, as a
  feature that is off by default; b) after 0.9.0. — *Decision: a. A weekly timetable of its own, linked to the
  classes of the database, rather than recurring notable dates (Q125 stays: the notable dates have no classes and
  no types); with the switch off BiblioViva works as before.*
- [x] **Q171 — Who writes the timetable of the visits (resolved, owner decision; step 9.70):** a) the accounts with
  `loans`, like the notable dates; b) the administrator only. — *Decision: b; every account reads it.*
- [x] **Q172 — The timetable at the class upgrade (resolved, owner decision; step 9.70):** a) emptied, with a
  warning in the summary before the upgrade runs; b) kept, each class keeping its day. — *Decision: a: the
  timetable belongs to one school year.*
- [x] **Q173 — Loans due at the visit (resolved, owner decision; step 9.70):** a) a setting makes the loans of the
  classes with a timetable due at the class's next visit, the default staying the loan rule; b) the loan rule
  only. — *Decision: a (`circulation.classVisits.dueAt`, `visitsPerLoan`).*
- [x] **Q174 — Late loans of the classes with visits (resolved, owner decision; step 9.70):** a) a loan enters the
  overdue notices once the class has missed a visit: from its first visit after the due date; b) after
  `overdueNotice.minDays` days as for everybody. — *Decision: a; `minDays = 0` still lists every late loan.*
- [x] **Q175 — Open loans when the timetable changes (resolved, owner decision; step 9.70):** a) they keep their
  due dates; b) they keep them, and a button of the administrator brings the loans of a class into line with its
  visits. — *Decision: b ("Allinea le scadenze": the nearest visit, never before today, late loans untouched).*
- [x] **Q176 — A register of the visits made (resolved, owner decision; step 9.70):** a) yes, with the loans and
  returns of each visit; b) later. — *Decision: a (`class_visit`, written when the desk opens on a class).*

### Right-to-left languages (Phase 14, `docs/studies/rtl.md` §16)

- [ ] **Q160 — Which right-to-left languages first?** a) Arabic and Hebrew, b) Arabic only, c) Arabic and Hebrew, then
  Persian and Urdu when a reviewer exists, d) none for now, only the steps useful already (14.1, 14.2, 14.9, 14.10).
  *Default: c.*
- [ ] **Q161 — Who reads the Arabic and Hebrew translations?** a) a named reader, the packs ship as reviewed; b) nobody,
  the packs ship as `machine` with a visible warning and are not advertised; c) not published. *Default: b.*
- [ ] **Q162 — Digits and calendars for Arabic, Persian and Urdu?** a) Latin digits and the Gregorian calendar
  everywhere, with a setting `ui.digits` for the native digits; b) the language's own digits by default; c) a Solar
  Hijri display for Persian as a later step. *Default: a.*
- [ ] **Q163 — Print templates in a right-to-left school?** a) the shipped faces stay as drawn, the text elements follow
  the text's direction; b) also a mirrored card template; c) every shipped template mirrored with a switch.
  *Default: a.*
- [ ] **Q164 — The segnatura of Arabic and Hebrew authors?** a) the first three letters of the surname in the author's
  script, the article skipped; b) a Latin transliteration typed by hand; c) the title's initial. *Default: a.*
- [ ] **Q165 — Fonts?** a) Noto Sans Arabic and Noto Sans Hebrew; b) Vazirmatn and Noto Sans Hebrew; c) the system's
  fonts only. *Default: a.*
- [ ] **Q166 — The documentation in right-to-left languages?** a) Italian and English only, the English pages for every
  other language; b) the manual translated into Arabic once the packs exist. *Default: a.*
- [x] **Q167 — The data grid (SVAR has no right-to-left mode)?** (resolved, owner decision) a) the grid kept left to right with its columns
  reversed; b) wait for a fix upstream and hold the packs back; c) another grid. *Decision: b — Phase 14 waits until the SVAR grid supports right to left; until then nothing of it is planned.*
- [ ] **Q168 — Scanners on Arabic, Hebrew and Persian keyboards?** a) the physical keys read by the scan field, for
  every layout; b) tables for Arabic and Hebrew only; c) nothing, the school sets the scanner's layout. *Default: a.*
- [x] **Q169 — When?** (resolved, owner decision) a) the steps useful already (14.1, 14.2, 14.9, 14.10, the data parts of 14.4) before 0.9.0, the
  rest after; b) the whole phase before 0.9.0; c) the whole phase after 0.9.0. *Decision: the two defects that already touch Italian schools are fixed now as step 9.69 (the search of non-Latin names and titles, the segnatura of non-Latin authors); the rest of the phase later, once the grid supports right to left (Q167). The other questions wait with the phase.*

---

## Appendix A — `config.example.json`

> Shown as one document for readability. On disk the configuration is a folder (§3.6, Q78): the `classification` section lives in `classification.json`, each label stock in `labels/stocks/<name>.json`, templates in `{cards,labels,slips}/templates/<name>/`; `config.json` keeps the rest.

```json
{
  "library": {
    "name": "Biblioteca dell'Istituto",
    "contactEmail": "biblioteca@scuola.example",
    "schoolYearStart": "09-01",
    "schoolYearLabel": "span",
    "timezone": "Europe/Rome", "weekStart": "monday",
    "itemTypes": [
      { "code": "libro", "label": "Libro" },
      { "code": "dvd", "label": "DVD" },
      { "code": "testo", "label": "Testo scolastico" },
      { "code": "rivista", "label": "Rivista" }
    ]
  },
  "school": {
    "_comment": "Phase 12 (Q94): the levels of the school in order, grouped in stages, from the preset it-primaria (config/school-presets/). The classes themselves (1 A, 3 B, the teachers group) are data, created in Amministrazione → Classi.",
    "preset": "it-primaria",
    "stages": [{ "code": "primaria", "name": "Primaria" }],
    "levels": [
      { "code": "1", "label": "1", "name": "Prima primaria", "stage": "primaria" },
      { "code": "2", "label": "2", "name": "Seconda primaria", "stage": "primaria" },
      { "code": "3", "label": "3", "name": "Terza primaria", "stage": "primaria" },
      { "code": "4", "label": "4", "name": "Quarta primaria", "stage": "primaria" },
      { "code": "5", "label": "5", "name": "Quinta primaria", "stage": "primaria" }
    ],
    "classLabel": "{level} {group}",
    "groupWord": "Sezione",
    "cardClass": "{word} {group}",
    "promotionWithinStage": "keep",
    "promotionAcrossStages": "ask"
  },
  "catalog": {
    "_comment": "Q73: author and publisher are mandatory; these special values are offered as quick picks when there is no personal author or the publisher/place is unknown.",
    "specialAuthors": ["Anonimo", "AA. VV."],
    "unknownPublisher": "s.n.",
    "unknownPlace": "s.l.",
    "inventory": {
      "_comment": "9.64 (Q155): the school inventory, off by default. On, a copy has its inventory number (the next one proposed), its origin from this list and its value in euro; the reports list the copies entered and withdrawn in a period.",
      "enabled": false,
      "origins": ["Acquisto", "Dono", "Altro"]
    },
    "accessibleFormats": [
      "Alta leggibilità",
      "In simboli (CAA)",
      "Audiolibro",
      "Caratteri grandi",
      "Tattile"
    ]
  },
  "barcodes": {
    "_comment": "Phase 12 (Q90-Q93): new copies YYYY-CNNNN and new cards CNNNNNN with a mod-23 check letter (2026-E0267, U012345). The codes of the old system keep working: copies YYYY-NNNN, cards of 10 digits, plain numbers up to plainMaxLength digits [VERIFY at the Koha migration].",
    "keyboardLayout": "it",
    "cameraSound": "confirm",
    "plainMaxLength": 9,
    "item": {
      "format": { "pattern": "YYYY-CNNNN", "check": "mod23" },
      "legacy": [{ "pattern": "YYYY-NNNN", "check": "none" }],
      "symbology": "code128"
    },
    "patron": {
      "format": { "pattern": "CNNNNNN", "check": "mod23" },
      "legacy": [{ "pattern": "NNNNNNNNNN", "check": "none" }],
      "symbology": "code128",
      "counterStart": "afterLegacyMax"
    }
  },
  "circulation": {
    "_commentRules": "Q13 resolved: students 15 days / 1 loan / 5 renewals, teachers 15 days / 4 loans / 5 renewals. Q68: DVDs 5 days and 1 renewal, whoever borrows them.",
    "rules": {
      "student": { "loanDays": 15, "maxLoans": 1, "maxRenewals": 5, "renewalDays": 15 },
      "teacher": { "loanDays": 15, "maxLoans": 4, "maxRenewals": 5, "renewalDays": 15 }
    },
    "itemTypeOverrides": { "dvd": { "loanDays": 5, "maxRenewals": 1, "renewalDays": 5 } },
    "dueDateMode": "datedue",
    "renewFrom": "today",
    "allowRenewalWhenOverdue": true,
    "overdueNotice": { "template": "overdue-by-class", "pageBreakPerGroup": false, "minDays": 5 },
    "blockIfOverdue": false,
    "hardDueDate": null,
    "receipts": false,
    "classVisits": {
      "_comment": "9.70 (Q170-Q176): the visits of the classes to the library, off by default. dueAt: rule = the days of the loan rules, visit = due at a visit of the borrower's class (visitsPerLoan: the first, the second... after the day of the loan).",
      "enabled": false,
      "dueAt": "rule",
      "visitsPerLoan": 1
    }
  },
  "calendar": {
    "weeklyClosedDays": [0, 6],
    "autoItalianHolidays": true,
    "holidays": ["2026-11-02"],
    "closedRanges": [
      { "from": "2026-12-23", "to": "2027-01-06", "reason": "Vacanze di Natale" },
      { "from": "2027-06-10", "to": "2027-09-13", "reason": "Chiusura estiva" }
    ]
  },
  "z3950": {
    "defaultTarget": "sbn",
    "timeoutMs": 15000,
    "maxRecordsIsbn": 20,
    "maxRecordsSearch": 20,
    "targets": [
      {
        "id": "sbn",
        "name": "OPAC SBN",
        "host": "opac.sbn.it",
        "port": 2100,
        "database": "nopac",
        "syntax": "unimarc",
        "charset": "utf-8",
        "elements": "F"
      }
    ]
  },
  "metadata": {
    "_comment": "Q26 resolved: only the public OPAC SBN Z39.50 service by default. Optional providers: openlibrary, googlebooks, sbn-json (undocumented mobile gateway).",
    "providers": ["sbn"],
    "cacheDays": 30,
    "timeoutMs": 8000
  },
  "performance": {
    "_comment": "Q22, step 9.28: micro = one slow core and 512 MB; small = Raspberry Pi 4 with 2 GB and SD card (default); medium = old PC with a spinning hard disk; large = PC with plenty of RAM and SSD. Any key below overrides the profile default (the values of each profile: src/lib/shared/performance.ts).",
    "profile": "small",
    "sqliteCacheMb": null, "sqliteMmapMb": null, "walAutocheckpointPages": null,
    "imageConcurrency": null, "yazConcurrency": null, "heavyConcurrency": null, "argon2MemoryMb": null, "smol": null
  },
  "classification": {
    "_comment": "Scheme taken from the library's Koha CCODE list (docs/reference/classification): single-letter genres for fiction, Dewey-like codes grouped by hundred for non-fiction, one pictogram per genre and per hundred (children inherit). Colours follow the pictogram sheet; the hundred discs mapping is [VERIFY].",
    "fictionByClass": true,
    "readingLevels": [
      { "code": "1", "label": "1ª" },
      { "code": "2", "label": "2ª" },
      { "code": "3", "label": "3ª" },
      { "code": "4", "label": "4ª" },
      { "code": "5", "label": "5ª" }
    ],
    "classPerItem": false,
    "genres": [
      { "code": "A", "label": "Romanzi e Racconti", "image": "A.svg", "color": "#e8231b" },
      { "code": "B", "label": "Romanzi Storici - Educazione Civica", "image": "B.svg", "color": "#2e7d32" },
      { "code": "C", "label": "Stampato Maiuscolo", "image": "C.svg", "color": "#f6e300" },
      { "code": "D", "label": "Avventura", "image": "D.svg", "color": "#a0522d" },
      { "code": "E", "label": "Fantasy", "image": "E.svg", "color": "#5e35b1" },
      { "code": "F", "label": "Miti e Leggende", "image": "F.svg", "color": "#f58220" },
      { "code": "G", "label": "Favole e Fiabe", "image": "G.svg", "color": "#1a237e" },
      { "code": "H", "label": "Fantascienza e Scienza", "image": "H.svg", "color": "#0d47a1" },
      { "code": "I", "label": "Gialli e Horror", "image": "I.svg", "color": "#fdd835" },
      { "code": "L", "label": "Racconti Umoristici", "image": "L.svg", "color": "#1b5e20" },
      { "code": "M", "label": "Fumetti", "image": "M.svg", "color": "#212121" },
      { "code": "N", "label": "Libri Game", "image": "N.svg", "color": "#9e9e9e" },
      { "code": "P", "label": "Lingua Straniera", "image": "P.svg", "color": "#1565c0" },
      { "code": "R", "label": "Poesia e Teatro", "image": "R.svg", "color": "#6a1b9a" }
    ],
    "nonfiction": [
      { "code": "000", "label": "Generalità", "image": "000.svg", "color": "#f6c744", "children": [
        { "code": "001", "label": "Conoscenza" }, { "code": "004", "label": "Informatica" }, { "code": "030", "label": "Enciclopedie" }
      ] },
      { "code": "200", "label": "Religione", "image": "200.svg", "color": "#e8231b", "children": [
        { "code": "292", "label": "Mitologia" }
      ] },
      { "code": "300", "label": "Società", "image": "300.svg", "color": "#f7b6c8", "children": [
        { "code": "340", "label": "Diritto" }, { "code": "380", "label": "Economia" }, { "code": "390", "label": "Folclore" }
      ] },
      { "code": "400", "label": "Lingue", "image": "400.svg", "color": "#a0522d", "children": [
        { "code": "413", "label": "Dizionario straniero" }, { "code": "453", "label": "Dizionario italiano" }
      ] },
      { "code": "500", "label": "Scienze", "image": "500.svg", "color": "#35bfef", "children": [
        { "code": "503", "label": "Scienze" }, { "code": "505", "label": "Serie Scienze" }, { "code": "507", "label": "Esperimenti" },
        { "code": "510", "label": "Matematica" }, { "code": "520", "label": "Astronomia" }, { "code": "530", "label": "Fisica" },
        { "code": "540", "label": "Chimica" }, { "code": "550", "label": "Terra" }, { "code": "551", "label": "Meteorologia" },
        { "code": "560", "label": "Dinosauri" }, { "code": "570", "label": "Natura" }, { "code": "574", "label": "Ecologia" },
        { "code": "577", "label": "Ambienti" }, { "code": "580", "label": "Vegetali" }, { "code": "590", "label": "Animali" }
      ] },
      { "code": "600", "label": "Tecnologia", "image": "600.svg", "color": "#8dc21f", "children": [
        { "code": "608", "label": "Invenzioni" }, { "code": "610", "label": "Medicina" }, { "code": "620", "label": "Trasporti" },
        { "code": "630", "label": "Agricoltura" }, { "code": "641", "label": "Cibo" }
      ] },
      { "code": "700", "label": "Arte e tempo libero", "image": "700.svg", "color": "#f58220", "children": [
        { "code": "702", "label": "Arte" }, { "code": "708", "label": "Musei" }, { "code": "720", "label": "Architettura" },
        { "code": "730", "label": "Scultura" }, { "code": "740", "label": "Decorazione" }, { "code": "750", "label": "Pittura" },
        { "code": "760", "label": "Grafica" }, { "code": "770", "label": "Fotografia" }, { "code": "780", "label": "Musica" },
        { "code": "790", "label": "Giochi" }, { "code": "792", "label": "Teatro" }, { "code": "796", "label": "Sport" }
      ] },
      { "code": "900", "label": "Storia e geografia", "image": "900.svg", "color": "#6a2c91", "children": [
        { "code": "905", "label": "Serie Storia" }, { "code": "910", "label": "Geografia" }, { "code": "912", "label": "Atlanti" },
        { "code": "913", "label": "Esplorazioni" }, { "code": "914", "label": "Europa" }, { "code": "915", "label": "Asia" },
        { "code": "916", "label": "Africa" }, { "code": "917", "label": "America" }, { "code": "919", "label": "Italia" },
        { "code": "920", "label": "Biografie" }, { "code": "930", "label": "Civiltà antiche" }, { "code": "940", "label": "Storia europea" },
        { "code": "950", "label": "Storia asiatica" }, { "code": "960", "label": "Storia africana" }, { "code": "970", "label": "Storia americana" },
        { "code": "990", "label": "Storia delle esplorazioni" }
      ] },
      { "code": "MMM", "label": "Milano", "image": "MMM.svg", "color": "#d32f2f" }
    ],
    "deweyMap": [
      { "prefix": "004", "code": "004" }, { "prefix": "00", "code": "001" }, { "prefix": "03", "code": "030" }, { "prefix": "0", "code": "000" },
      { "prefix": "29", "code": "292" }, { "prefix": "2", "code": "200" },
      { "prefix": "34", "code": "340" }, { "prefix": "38", "code": "380" }, { "prefix": "39", "code": "390" }, { "prefix": "3", "code": "300" },
      { "prefix": "4", "code": "400" },
      { "prefix": "50", "code": "503" }, { "prefix": "51", "code": "510" }, { "prefix": "52", "code": "520" }, { "prefix": "53", "code": "530" },
      { "prefix": "54", "code": "540" }, { "prefix": "551", "code": "551" }, { "prefix": "55", "code": "550" }, { "prefix": "56", "code": "560" },
      { "prefix": "57", "code": "570" }, { "prefix": "58", "code": "580" }, { "prefix": "59", "code": "590" }, { "prefix": "5", "code": "500" },
      { "prefix": "61", "code": "610" }, { "prefix": "62", "code": "620" }, { "prefix": "63", "code": "630" }, { "prefix": "64", "code": "641" }, { "prefix": "6", "code": "600" },
      { "prefix": "70", "code": "702" }, { "prefix": "72", "code": "720" }, { "prefix": "73", "code": "730" }, { "prefix": "74", "code": "740" },
      { "prefix": "75", "code": "750" }, { "prefix": "76", "code": "760" }, { "prefix": "77", "code": "770" }, { "prefix": "78", "code": "780" },
      { "prefix": "792", "code": "792" }, { "prefix": "796", "code": "796" }, { "prefix": "79", "code": "790" }, { "prefix": "7", "code": "700" },
      { "prefix": "91", "code": "910" }, { "prefix": "92", "code": "920" }, { "prefix": "93", "code": "930" }, { "prefix": "94", "code": "940" },
      { "prefix": "95", "code": "950" }, { "prefix": "96", "code": "960" }, { "prefix": "97", "code": "970" }, { "prefix": "9", "code": "900" }
    ],
    "callNumber": {
      "fiction": "{{genre}} {{author3}}",
      "fictionWithClass": "{{genre}} {{class}} {{author3}}",
      "nonfiction": "{{code}} {{author3}}",
      "text": "author3"
    }
  },
  "cards": {
    "_comment": "Defaults reproduce the library's current cards (docs/reference/cards): four units per A4, red cut lines, no fold marks, one template for every patron type.",
    "defaultTemplate": "default",
    "templateByPatronType": {},
    "layout": "side-by-side",
    "duplex": { "flip": "long-edge", "backOffsetMm": { "x": 0, "y": 0 } },
    "cardMm": { "width": 85.6, "height": 53.98 },
    "bleedMm": 0,
    "sheet": { "paper": "A4", "rows": 4, "marginMm": 6, "gapMm": 3, "foldMarks": true, "cutMarks": true, "cutLines": null },
    "validityMonths": 12,
    "showPhoto": true
  },
  "labels": {
    "default": "pair",
    "titleMaxChars": 30,
    "stocks": [
      { "id": "a4-70x48", "name": "Etichette 70 × 48 mm (3 × 6, 18 per foglio)", "paper": "A4", "labelMm": { "width": 70, "height": 48 }, "columns": 3, "rows": 6, "marginMm": { "top": 4, "left": 0 }, "gapMm": { "x": 0, "y": 0 }, "cornerRadiusMm": 0 },
      { "id": "a4-70x24", "name": "Etichette 70 × 24 mm (3 × 12, mezza altezza)", "paper": "A4", "labelMm": { "width": 70, "height": 24 }, "columns": 3, "rows": 12, "marginMm": { "top": 4, "left": 0 }, "gapMm": { "x": 0, "y": 0 }, "cornerRadiusMm": 0 },
      { "id": "l7159", "name": "Etichette 63,5 × 33,9 mm (3 × 8)", "paper": "A4", "labelMm": { "width": 63.5, "height": 33.9 }, "columns": 3, "rows": 8, "marginMm": { "top": 13.0, "left": 7.2 }, "gapMm": { "x": 2.5, "y": 0 }, "cornerRadiusMm": 1.5 },
      { "id": "l7651", "name": "Etichette 38,1 × 21,2 mm (5 × 13)", "paper": "A4", "labelMm": { "width": 38.1, "height": 21.2 }, "columns": 5, "rows": 13, "marginMm": { "top": 10.7, "left": 4.75 }, "gapMm": { "x": 2.5, "y": 0 }, "cornerRadiusMm": 1.5 }
    ],
    "monochrome": false,
    "pair": { "template": "pair-default", "stock": "a4-70x48" },
    "barcode": { "template": "barcode-default", "stock": "a4-70x48" },
    "spine": { "template": "spine-default", "stock": "a4-70x48" }
  },
  "photos": {
    "_comment": "enabled: false switches patron photos off altogether (9.38). Step 3.11: every patron photo is stored at exactly width × height (cropped at the centre when the browser has not cropped it) in `format` (jpeg or webp) with `quality` 1–100. required: false hides every reminder that photos are missing (they can still be taken and printed).",
    "enabled": true, "required": true, "width": 480, "height": 640, "format": "webp", "quality": 80, "maxUploadBytes": 8000000,
    "sheet": {
      "_comment": "Phase 13 (Q105): pictures with many faces for the photo census — the largest file, the longest side kept, at most this many frames, the height / width of a photo frame.",
      "maxUploadBytes": 32000000, "maxPixels": 4000, "maxFrames": 60, "minAspect": 1, "maxAspect": 1.6
    }
  },
  "covers": {
    "_comment": "Q27: cover providers tried in this order, each with its own flag. Amazon has no API (may stop working); Google Books needs the GOOGLE_BOOKS_API_KEY environment variable, hence off by default.",
    "enabled": true, "width": 600, "maxHeight": null, "format": "webp", "quality": 80, "maxUploadBytes": 12000000,
    "providers": [{ "id": "amazon", "enabled": true }, { "id": "openlibrary", "enabled": true }, { "id": "googlebooks", "enabled": false }],
    "country": "IT", "minWidth": 300, "autoFetch": true, "timeoutMs": 6000
  },
  "privacy": {
    "_comment": "Removal of a patron anonymizes it immediately (Q32/Q33); there is no retention timer.",
    "auditRetentionMonths": 24
  },
  "backup": { "cron": "0 3 * * *", "catchUp": true, "keepDays": 30, "offsite": { "enabled": false, "remote": "/offsite/biblioviva-backups" } },
  "security": {
    "sessionDays": 14,
    "loginMaxAttempts": 5,
    "loginWindowMinutes": 15,
    "auth": { "mode": "config" },
    "_commentUsers": "Accounts are normally shared per role. passwordHash from `bun run auth:hash-password`; a plain `password` key is accepted with a warning. At least one active account must hold `admin`.",
    "users": [
      { "username": "admin", "displayName": "Amministratore", "roles": ["admin"], "passwordHash": "$argon2id$v=19$m=65536,t=2,p=1$REPLACE_ME", "active": true },
      { "username": "prestiti", "displayName": "Gestione prestiti", "roles": ["circulation"], "password": "cambiami", "active": true },
      { "username": "catalogo", "displayName": "Catalogazione", "roles": ["cataloging"], "password": "cambiami", "active": true },
      { "username": "tessere", "displayName": "Tessere e foto", "roles": ["membership"], "password": "cambiami", "active": true },
      { "username": "report", "displayName": "Report", "roles": ["reporting"], "password": "cambiami", "active": true }
    ],
    "roles": {
      "admin": ["*"],
      "circulation": ["loans"],
      "cataloging": ["catalog"],
      "membership": ["patrons"],
      "reporting": ["reports"]
    }
  },
  "ui": {
    "_comment": "locale: a built-in language (en, it) or the code of a language pack in CONFIG_DIR/i18n/<code>/ (validated at startup, English fills the gaps). theme: the colour set; dashboard: the sections of the start page (quick actions always first), each true or false. Both are chosen in Administration → Appearance and language.",
    "locale": "en", "theme": "ocean",
    "dashboard": { "quickActions": true, "tiles": true, "inventory": true, "installHint": true, "dueThisWeek": true, "todayActivity": true },
    "checkoutIdleSeconds": 120, "setupCompleted": true
  }
}
```

Env vars (`src/env.ts`): `CONFIG_DIR` (default `./local/config`, container `/config`), `DATA_DIR` (default `./local/data`, container `/data`), `DATABASE_PATH` (default `$DATA_DIR/db/biblioviva.db`), `PROTOCOL_HEADER`/`HOST_HEADER` (origin behind the proxy, ADR-007), `PORT`, `HOST`, `BODY_SIZE_LIMIT`, `LOG_LEVEL`, `TZ` (mirrors `library.timezone`).

## Appendix B — Report definition examples

A guided report (`config/reports/loans-by-class-section.json`, the pivot of class year × section with the totals, 9.20):

```json
{
  "id": "loans-by-class-section",
  "title": { "it": "Prestiti per classe e sezione", "en": "Loans by class and section" },
  "description": { "it": "Prestiti del periodo per anno di classe (righe) e sezione (colonne), con i totali…", "en": "…" },
  "category": "loans",
  "query": {
    "source": "loans",
    "filters": [{ "field": "period", "ask": true }],
    "rows": ["classYear"],
    "columns": "section",
    "measures": ["loans"],
    "totals": "both",
    "chart": "bar"
  }
}
```

An SQL report (the same idea written by hand, one row per class):

```json
{
  "id": "loans-by-class",
  "title": { "it": "Prestiti per classe", "en": "Loans by class" },
  "category": "loans",
  "restricted": false,
  "params": [
    { "name": "from", "label": { "it": "Dal", "en": "From" }, "type": "date", "required": true, "default": "schoolYearStart" },
    { "name": "to", "label": { "it": "Al", "en": "To" }, "type": "date", "required": true, "default": "today" },
    { "name": "patronType", "label": { "it": "Tipo utente", "en": "Patron type" }, "type": "patronType", "required": false }
  ],
  "sql": "SELECT l.class_label_snapshot AS class, COUNT(*) AS loans, COUNT(DISTINCT l.patron_id) AS readers FROM loan l WHERE date(l.issued_at) BETWEEN :from AND :to AND (:patronType IS NULL OR l.patron_type_snapshot = :patronType) AND l.class_label_snapshot IS NOT NULL GROUP BY l.class_label_snapshot ORDER BY MIN(l.level_position_snapshot), l.class_label_snapshot",
  "columns": [
    { "key": "class", "label": { "it": "Classe", "en": "Class" }, "type": "text" },
    { "key": "loans", "label": { "it": "Prestiti", "en": "Loans" }, "type": "int" },
    { "key": "readers", "label": { "it": "Lettori distinti", "en": "Distinct readers" }, "type": "int" }
  ],
  "chart": { "type": "bar", "x": "class", "y": "loans" },
  "rowLimit": 5000
}
```

Rules: a report has either `sql` or `query`; single `SELECT`/`WITH`; only `:name` parameters declared in `params`; executed on a read-only connection; `restricted: true` limits the report to admins; the full format is in `docs/reports-authoring.md`.

## Appendix C — Card template example (`cards/templates/default/`)

The built-in template is the folder `config/cards/templates/default/`; its files are the reference and are not repeated here.

`template.json`: name, description, the patron types it serves, bleed, fold and cut marks, cut lines and the barcode (size, text under it; the symbology follows `barcodes.patron.symbology` unless the template forces one).

`front.html`: the root `<div class="face front">` and one element per piece — logo, library name, photo (the `{{#patron.has_photo}}` section inside a grey frame), first and last name, class or "Docente", barcode, card number — each placed in mm and styled in its own `style` attribute, as the designer reads and writes them (11.16).

`back.html`: the root `<div class="face back">` with its background colour and the picture `retro.jpg` (cover, centred) in its own `style` attribute.

`style.css` (physical units; the renderer sizes each face to 85.6 × 53.98 mm, places front and back side by side and scopes these rules to this template): only the rules common to the front (position, white background, font, colour).

`assets/`: `logo.png` (school logo; placeholder in the repo), `retro.jpg` (the back illustration; the school's commissioned artwork is copied only into `CONFIG_DIR/cards/templates/default/assets/`, the repo ships a neutral placeholder pattern).

Fields (allowlist): `library.name`, `school_year`, `issued_on`, `valid_until`, `photo_url` (data URL), `barcode_svg` (raw, triple braces), `patron.first_name`, `patron.last_name`, `patron.card_number`, `patron.class_label` (as `school.classLabel` writes it, e.g. `3 A`), `patron.level_label`, `patron.level_name`, `patron.group` (the class's name, `A`), `school.group_word` (`Sezione`), `patron.patron_type`, `patron.is_student`, `patron.is_teacher`, `patron.has_photo`; lambda `{{#asset}}file{{/asset}}` (data URL of a file in `assets/`, also usable inside `style.css`). Every value is HTML-escaped except `barcode_svg`. The sheet wrapper (outside the template) adds `@page`, the unit grid (front | back, one unit per row), fold and cut marks.

## Appendix D — Z39.50 command file and UNIMARC mapping

`yaz-client` command file generated per request (`DATA_DIR/tmp/z3950-<uuid>.cmd`):

```
open tcp:opac.sbn.it:2100/nopac
charset - utf-8 utf-8
format unimarc
elements F
find @attr 1=7 9788804668237
show 1+1
show 2+1
show 3+1
show 4+1
show 5+1
quit
```

Run: `yaz-client -f <cmd> -m <out.mrc> < /dev/null` (stdin must be closed or yaz-client waits for input). Parse `Number of hits: N` from stdout; `out.mrc` contains the ISO 2709 records actually shown (extra `show` lines beyond N are harmless). Title/author queries: `find @attr 1=4 @attr 5=1 "cosmicomiche"`, `find @attr 1=1003 calvino`, `find @attr 1=1016 <words>`. Strip diacritics before sending.

UNIMARC → `BiblioDraft` mapping (`#lib/server/marc/unimarc-map.ts`):

| UNIMARC | Field | Rule |
|---|---|---|
| `001` | `sourceId` | SBN BID as-is |
| `010$a` | `isbn` | first valid, normalised to ISBN-13 |
| `011$a` | `issn` | periodicals |
| `200$a` | `title` | join repeated `$a` with " ; " |
| `200$e` | `subtitle` | join with " : " |
| `200$f` (+`$g`) | `responsibility` | display string |
| `500$a` | `original_title` | only for a translation: the original language `101$c` differs from the language of the text `101$a` (Q123); SBN gives a 500 to works in their own language too, which is ignored |
| `210$a` / `214$a` | `publication_place` | prefer 214 when present |
| `210$c` / `214$c` | `publisher` | |
| `210$d` / `214$d` | `publication_year` | first 4-digit number |
| `215$a` (+`$c`, `$d`) | `physical_description` | the whole string, e.g. `120 p. : ill. ; 24 cm` |
| `606$a` (+`$x`) | `subjects[]` | join subfields with " - " |
| `676$a` | `dewey` | numeric part only, reference; local `class_code` suggested through `classification.deweyMap` |
| `700$a,$b` | `author` | `"$a, $b"`; if absent use first `701`, else `710$a`, else the special value `catalog.specialAuthors[0]` (`Anonimo`); `AA. VV.` when 200$f names three or more authors |
| `701`, `702`, `710`… | — | not stored (Q73); the statement of responsibility already carries the names |

## Appendix E — Container and deployment files

The files named below are the reference; this appendix says what each one holds.

`docker/Dockerfile` (8.1, runtime stage made distroless by ADR-020; build it with `podman build --format docker`, since the OCI format drops `HEALTHCHECK`): a build stage on `$BUILDPLATFORM` (`oven/bun:<version>-slim`, `bun install --frozen-lockfile --ignore-scripts`, `vite build`, the CLI scripts bundled), a `debian:trixie-slim` stage that installs `yaz` and `busybox-static` and keeps only `yaz-client`, busybox and their libraries, and the runtime stage on `oven/bun:<version>-distroless` with the build, the shipped defaults, the demo portraits and the migrations, the environment defaults of 8.1, `USER bun`, the three volumes (`/config`, `/data`, `/backups`, owned by uid 1000), the health check on `/healthz` and `ENTRYPOINT ["bun", "./build"]`.

`docker/compose.yml` (works with `docker compose` and `podman compose`): the `tailscale` sidecar (pinned tag, `TS_AUTHKEY` from `.env`, `tag:biblioviva`, `TS_SERVE_CONFIG`, its health check), the `app` service in the sidecar's network namespace (no ports; the forwarded headers of ADR-007; `./config`, the `app-data` volume for `/data` and the folder `./backups` for `/backups`; `mem_limit` from the hardware profile; read-only root, no new privileges, no capabilities) and the optional `offsite` service (profile `offsite`, rclone, Q35, syncing `./backups`). `docker/compose.lan.yml` is the local-network variant of 8.8 and `docker/compose.demo.yml` the public demo of 9.17.

`docker/tailscale/serve.json`: HTTPS on 443 of the node's name proxied to the app on `127.0.0.1:3000`, Funnel off.

Tailnet prerequisites: MagicDNS and HTTPS certificates enabled in the admin console (DNS page); `tag:biblioviva` declared in `tagOwners`; an OAuth client with the `auth_keys` scope (or a reusable, pre-authorised, tagged auth key). tailscaled obtains and renews the Let's Encrypt certificate itself and caches it in the state volume. The identity headers tailscaled injects (`Tailscale-User-Login`, …) are ignored by the app (Q20).

The publish workflow is `.github/workflows/publish.yml` (8.2, started by hand): one job per platform on native runners, then the multi-arch manifest on `ghcr.io`, with provenance attestations.

## Appendix F — OPAC SBN Z39.50 parameters

- Host `opac.sbn.it`, ports `2100` and `3950`; database `nopac`; anonymous.
- Record syntaxes: UNIMARC (OID 1.2.840.10003.5.1), MARC21 (5.10), SUTRS (5.101). Charset UTF-8.
- Records are returned one at a time ("i record in formato UNIMARC e MARC21 sono mostrati uno alla volta").
- Bib-1 use attributes (subset): 1 personal name, 4 title, 5 series title, 7 ISBN, 8 ISSN, 13 Dewey, 21 subject heading, 31 publication date, 53 local call number, 54 language code, 59 place of publication, 1003 author, 1016 any, 1018 publisher name, 1031 material type; relation `2=3` (equal); structure `4=1` phrase, `4=2` word, `4=4` year, `4=6` word list; truncation `5=1` right, `5=100` none; completeness `6=1`.
- Usage note from ICCU: avoid diacritics in search terms. Contact: `ic-cu.opacsbn@cultura.gov.it`. Source: https://opac.sbn.it/accesso-z39.50-a-opac-sbn and the linked "Attributi di Bib1 ed estensioni del profilo SBN" PDF.
- No SRU/SRW endpoint exists. Undocumented JSON gateway (mobile app backend, no terms published): `https://opac.sbn.it/opacmobilegw/search.json?isbn=<isbn13>` and `full.json?bid=<BID>` — see Q26.

---

## Appendix G — Label stock and label template examples

Label geometry comes from the stock, not from the template. The `a4-70x48` stock is measured from the library's current printout (`docs/reference/labels/koha-etichette.html`, generated by a Koha label plugin): body `210mm`, page `padding-top: 4mm`, `margin-left: 0`, floated cells `70mm × 96mm` each made of two `70mm × 45mm` halves with `padding-top: 3mm` (so a 48 mm pitch), nine books per sheet. The Avery-like stocks are examples and **all values must be checked on the real sheet with the calibration page** [VERIFY].

### G.1 `pair-default` (default kind)

The built-in label templates are the folders of `config/labels/templates/`; their files are the reference.

`template.json`: kind `pair`, the unit of two stacked cells (`top.html`, `bottom.html`), the stocks it prints on (`a4-70x48`, `a4-70x24`), the variants by cell height (`full`; `compact` with files of its own) and the barcode size.

`top.html` (spine band): the copy's barcode, the short title, the pictogram, the head of the call number and, below it, the rest of the call number (fiction) or the classification label (non-fiction).

`bottom.html` (barcode label): the call number, the short title, the barcode and its number.

`style.css` (the renderer sizes each cell to the stock's `labelMm` and scopes these rules): the type, sizes and spacing of both labels, bold sans-serif, centred.

Rendered for the sample data of the reference printout this gives, per unit: top `2026-0267` / `La casa segreta` / pictogram `B` / `B 4` / `DEL`; bottom `B 4 DEL` / *La casa segreta* / barcode / `2026-0267` (the original printout used Code 39; new labels render Code 128, Q65). With the new barcode format the same book prints `2026-0267X` (`X` = Luhn digit, §3.7).

### G.2 Single-label templates

`barcode-default` (kind `barcode`, stocks `a4-70x48`, `l7159`, `a4-70x24`): `label.html` is the barcode label of G.1; on cells lower than 30 mm the variant `compact` uses `label-compact.html`.

`spine-default` (kind `spine`, stocks `a4-70x48`, `l7651`, `a4-70x24`): `label.html` is the spine band of G.1; on cells lower than 40 mm (e.g. `l7651`) the variant `compact` uses `label-compact.html`, a horizontal layout: a stripe in the classification's colour (hatched with `labels.monochrome`), the pictogram, the call number (head and rest) and the reading level in a circle.

### G.3 Print flow and reference files

Print flow: choose label kind (pair by default) and stock → choose items (selection, list, pending, acquisition date range) → choose the start position on the sheet (in units) → preview → print. The renderer lays units on the stock grid from the start position, draws outlines only on the calibration page, and marks items as printed on confirmation.

`docs/reference/labels/` holds `koha-etichette.html` (the page produced by the Koha plugin, with its CSS and per-label script, kept verbatim as the functional reference), `koha-etichette.png` (how it prints) and `README.md` (the measurements above and the mapping from the plugin's fields to BiblioViva's: `titolo` → `biblio.title_short`, `segnatura` → `item.call_number`, the *class or `S`* field → `classification.is_fiction` / `reading_class`, `codice` → `classification.code` with the hundreds rule replaced by parent inheritance, `categorieSaggistica` → `classification.nonfiction`).

## Appendix H — Overdue notice slip example (`slips/templates/overdue-by-class/`)

Reproduces the current "solleciti" printout (`docs/reference/overdues/README.md`): one block per group, in class order, each with a heading and a bordered three-column table. The files of `config/slips/templates/overdue-by-class/` are the reference.

`template.json`: name, description, kind `overdue`, page `A4 portrait` and its margin.

`slip.html` (rendered once per group; the sheet wrapper concatenates the blocks and adds `@page`): the heading "<class> - Solleciti biblioteca del <date>" and the table Nome / Titolo / Giorni ritardo, one row per overdue loan.

`style.css`: the block's font and spacing, the bordered table, the narrow last column.

The page size and margins come from `template.json` (`page`, `marginMm`); the sheet wrapper adds `@page` and, with `pageBreakPerGroup`, a page break after every block, so the template does not handle it.

Groups: students grouped by their current class (Phase 12) and labelled with its class label (`1 D`); teachers by their teachers group (`Docenti`); order: classes in the order of the years, then by name, then the teachers groups. Rows sorted by surname, then first name, then due date. `patron.full_name` is `first_name last_name`. The same data feeds `overdue-patron` (single block, no grouping) and the `overdue-loans` report.

## Appendix I — Circulation message catalogue (Q40)

Single source for the messages of the checkout and check-in desks. Every case has a service reason code, an i18n key (`circulation.msg.<code>`), the Italian text (English mirrored in `en/`), and the action offered as a button. Messages say what happened, why, and what to do; they never use jargon or ambiguous words. No sounds.

| Reason code | Where | Italian message | Action button |
|---|---|---|---|
| `no_patron_selected` | checkout, the barcode of a copy not on loan is scanned before a card | "Il libro *{title}* non è in prestito: per prestarlo leggere prima la tessera dell'utente." | — |
| `returned_now_lending` | checkout, the barcode of a copy on loan is scanned before a card: returned there, its borrower chosen (9.52) | "Restituito: *{title}*. Ora i libri letti si prestano a {name}." (with `returned_overdue` and `was_lost_now_found` when they apply) | — |
| `card_on_checkin` | check-in, a card is scanned | "Questa è una tessera ({name}), non un libro. Qui si registrano solo le restituzioni: per un prestito aprire Prestiti." | "Vai a Prestiti con questo utente" |
| `unknown_barcode` | both | "Codice {code} non trovato. Verificare la lettura dello scanner o digitare il codice: i codici dei libri hanno la forma {item}, i numeri delle tessere {card}." (examples of the configured formats, Phase 12) | "Riprova", "Cerca per titolo" |
| `bad_check_digit` | both | "Il codice {code} non è valido: il carattere di controllo non corrisponde. Rileggere il codice o digitarlo." | "Riprova" |
| `ambiguous_legacy` | both | "Il codice {code} corrisponde sia a una tessera ({name}) sia a un libro ({title}). Scegliere quale dei due." | "Tessera", "Libro" |
| `patron_anonymized` | checkout | "Questa tessera appartiene a un utente rimosso e non è più valida." | — |
| `loan_limit_reached` | checkout, **blocking** | "{name} ha già {n} libro/libri in prestito ({titles}); il limite è {max}. Per un nuovo prestito registrare prima una restituzione nella pagina Restituzioni." | "Vai a Restituzioni" (link only: no shortcut, no override; the return always requires scanning the returned item's barcode) |
| `item_on_loan_same_patron` | checkout | "*{title}* è già in prestito a {name} dal {date}. Rinnovare il prestito?" | "Rinnova", "Annulla" |
| `item_on_loan_other_patron` | checkout, blocking | "*{title}* risulta in prestito a {other} dal {date}. Registrare prima la restituzione nella pagina Restituzioni, poi tornare a Prestiti." | "Vai a Restituzioni" (the scanned barcode is carried over; the return is confirmed there, never done implicitly from the checkout page) |
| `item_not_for_loan` | checkout | "*{title}* è una copia da consultazione e non si presta." | "Annulla", "Forza (solo admin)" |
| `item_status_unavailable` | checkout | "*{title}* risulta {status} e non può essere prestato. Se il libro è tornato disponibile, aggiornarne lo stato dalla scheda." | "Apri scheda copia", "Forza (solo admin)" (never for a withdrawn copy) |
| `item_unclassified` | checkout, blocking (9.21) | "*{title}* non è ancora classificato e non si presta. Va classificato prima: genere o classe." | "Classifica" (with `catalog`) |
| `renewal_limit_reached` | renew | "*{title}* è già stato rinnovato {n} volte, il massimo. Deve essere restituito." | "Restituisci", "Forza (solo admin)" |
| `renewal_overdue_blocked` | renew | "*{title}* è in ritardo di {days} giorni e le regole non consentono il rinnovo." | "Restituisci", "Forza (solo admin)" |
| `renewal_hard_due_date` | renew | "*{title}* non si può rinnovare: la scadenza è già il {due}, l'ultimo giorno di prestito di quest'anno." | "Restituisci" |
| `renewal_early` | renew (desk, patron page, loans list, "Rinnova invece" at check-in): less than half of the loan's current period has passed (9.68); a warning any account with `loans` confirms, in a dialog titled "Rinnovo anticipato" | "*{title}* è in prestito da {elapsed} giorni su {period}: non è ancora passata metà del periodo del prestito (scadenza {due}). Rinnovando, la nuova scadenza sarà il {newDue}." | "Rinnova comunque", "Annulla" (the focus starts on it; nothing changes, the focus goes back to the field) |
| `duplicate_scan` | checkout session | "*{title}* è già nell'elenco di questo prestito." | — |
| `not_on_loan` | check-in | "*{title}* non risulta in prestito: nessuna restituzione da registrare. Se era prestato senza registrazione, il libro è comunque disponibile." | — |
| `already_returned_today` | check-in | "*{title}* è già stato restituito oggi alle {time}." | — |
| `returned_overdue` | check-in | "Restituito. *{title}* era in ritardo di {days} giorni (scadenza {due})." | "Presta a {name}" (the Loans page with that patron, 9.52), "Segna danneggiato" |
| `was_lost_now_found` | check-in | "*{title}* era segnato come smarrito: ora torna disponibile." | "Conferma" |
| `patron_has_overdues` | checkout (info, not blocking unless `blockIfOverdue`) | "{name} ha {n} libro/libri in ritardo: {titles}." | "Stampa promemoria" |
| `calendar_closed_due_date` | checkout (info) | "La scadenza cade in un giorno di chiusura ed è stata spostata a {due}." | — |
| `hard_due_date_applied` | checkout (info) | "La scadenza è stata limitata al {due}, fine del prestito per quest'anno." | — |
| `session_idle_reset` | checkout | "Nessuna operazione da {n} minuti: il prestito di {name} è stato chiuso. Per continuare, leggere di nuovo la tessera." | — |
| `undo_done` | checkout | "Annullato: *{title}* non è più in prestito a {name}." | — |

Confirmations, which are not anomalies, use keys under `circulation.checkout.*` and `circulation.checkin.*` with their own codes in the page: `lent`, `renewed`, `returned`, `renewed_instead`, `marked_damaged`, and `checkin_pending` (a barcode carried over from the checkout desk waits in the field until the operator presses Enter). The `returned` confirmation carries "Presta a {name}", the Loans page with its borrower (9.52).

Rules: the loan limit and the "item on loan to someone else" cases are hard blocks with no override, because pupils often forget the book they already have and the return must always be registered explicitly by scanning the book (Q13, Q40); placeholders come from the DTO, HTML-escaped; titles are shortened to 40 characters; every message has a Playwright assertion on its exact text; adding a case means adding a row here first.

*End of plan.*
