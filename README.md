# DAVANGERE ONE

> **Know the city. Improve the journey. Prove the impact.**

Interactive 3D civic platform for **Davangere, Karnataka, India** — combining a 3D Davangere City Map, honest Bus Radar (Mode A Authorised Live / Mode B Demo Simulation), walkability-aware Street-to-Seat routing with Data-Confidence labels, CityPulse explainable priority scoring, a database/file-backed Community platform, verified Emergency Connect, and full English / Kannada / Hindi support.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Scripts

- `npm run dev` — Start local development server on port 3000
- `npm run build` — Production Next.js build
- `npm run typecheck` — Strict TypeScript check (`tsc --noEmit`)
- `npm run lint` — ESLint check
- `npm test` — Run Vitest unit tests for pure domain logic (`src/domain/`)

## Architecture

- `src/domain/` — Pure TypeScript domain logic (no React/Next/DB imports):
  - `priorityScore.ts` — 5-factor explainable priority formula with mandatory-reason admin override
  - `routing.ts` — Deterministic Dijkstra walkability router (Shortest / Easier Walking / Shaded)
  - `confidence.ts` — Exact route Data-Confidence & freshness calculator
  - `busProvider.ts` — `BusPositionProvider` interface with `NullLiveBusProvider` (Mode A) & `DemoBusSimulationProvider` (Mode B)
- `src/data/davangereGeo.ts` — Davangere pilot corridor WGS84 geometry, Bus Stop Passports, routes, landmarks, and emergency contacts
- `src/lib/communityStore.ts` + `src/app/api/reports/` — Zod-validated persistent server API for community reports, confirmations, comments, and review updates
- `supabase/migrations/0001_init.sql` — Ready-to-deploy Supabase Postgres + PostGIS (SRID 4326, GiST, RLS) schema
- `src/i18n/` + `i18n/review-status.json` — Complete English, Kannada (`kn`), and Hindi (`hi`) UI dictionaries

## Honesty & Limitations

See [docs/what-we-dont-claim.md](docs/what-we-dont-claim.md).
