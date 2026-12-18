# CropGuard frontend

The CropGuard web foundation is built with React, Vite, Tailwind CSS v4, and
React Router. It contains a portal-selection landing page and separate farmer
and agriculture-officer layout shells. Feature pages will be added in later
phases.

## Run locally

From `frontend/`:

```sh
npm install
npm run dev
```

Vite prints the development URL when the server starts.

## Available commands

- `npm run dev` — start the development server
- `npm run build` — create a production build in `dist/`
- `npm run preview` — preview the production build
- `npm run lint` — run Oxlint

## Structure

- `src/App.jsx` — route groups for `/farmer/*` and `/officer/*`
- `src/layouts/` — distinct responsive farmer and officer portal shells
- `src/components/ui/` — reusable shared interface components
- `src/pages/` — development landing page and portal placeholders
- `src/index.css` — Tailwind theme tokens, typography, and shared styles

Lucide React is used for icons. Recharts, React Leaflet, and Leaflet are
installed for later data visualizations and map screens; no dashboard or map
feature pages are part of this foundation.
