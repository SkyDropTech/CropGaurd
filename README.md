# CropGuard

CropGuard is an agriculture technology solution designed to support farmers with crop health monitoring, disease diagnosis, and treatment guidance, while offering agriculture officers state-wide surveillance, outbreak tracking, and analytics dashboards.

---

## What We Have Done So Far

1. **Project Foundations & Architecture**
   - Established the workspace structure with separate frontend and backend directories.
   - Designed a React 19 + Vite + Tailwind CSS v4 client-side foundation with React Router v7.
   - Configured robust layout shells for both the **Farmer Portal** and the **Officer Portal**.

2. **Farmer Portal Implementation**
   - **Language Support**: Seamless Marathi (`मराठी`) and English toggle with translated keys.
   - **Camera & Gallery Photo Picker**: Interactive photo capture or gallery upload with MIME/size validation, client-side resize, and non-blocking image quality checks (resolution, brightness).
   - **Staged Analysis Screen (Demo)**: Animated progress simulation clearly labeled as a prototype demo (no ML inference yet).
   - **Demo Result & Safety Notice**: Shows a tomato early blight demo sample with explicit Marathi and English warnings that it is not a real diagnosis and no treatment/dosage advice is provided.
   - **Offline-First Storage & Sync Queue**: Persists reports and image blobs in IndexedDB (`idb`) with an idempotent pending-sync queue, online/offline indicators, and PWA offline shell caching (`vite-plugin-pwa`).

3. **Agriculture Officer Portal Implementation**
   - **Dashboard**: State-wide surveillance overview metrics (total reports, active outbreaks, monitored districts, talukas, and villages).
   - **Maharashtra District Intensity Map**: Interactive map rendering 2011 Census district boundaries using `react-leaflet` and GeoJSON with sample intensity scores and risk ratings.
   - **Analytics & Trends**: Report trend charts, crop distribution donut charts, top disease statistics, and active outbreak alerts.
   - **Recent Reports & Quick Actions**: Tabular view of recent field submissions with sample images, confidence scores, and a CSV export utility.
   - **Workspace Placeholders**: Navigation-ready sections for Surveillance Map, Reports, Outbreak Alerts, Review Queue, Advisories, Analytics, Master Data, Users & Roles, and Settings.

---

## Key Features

### 🌾 Farmer Portal Features
- **Bilingual Interface**: Fully supports Marathi and English.
- **Disease Diagnostics (Demo)**: Snap a photo or upload an image with quality validation and view the prototype result flow.
- **Offline-First & Bilingual**: Works offline as a PWA with IndexedDB storage, pending-sync tracking, and Marathi/English UI.
- **Report History**: Track previous scans, review submission dates, and check sync/review statuses.

### 🛡️ Officer Portal Features
- **State-Wide Surveillance Map**: Visualizes disease hot-spots across Maharashtra districts.
- **Outbreak Monitoring**: Alerts field teams to critical or high-risk disease surges.
- **Comprehensive Analytics**: Charts report volume trends, crop breakdowns, and disease prevalence.
- **Operational Tools**: Quick actions to upload field reports, send advisories, assign expert reviews, and export data as CSV.

---

## How It Works

1. **Portal Selection**: Users arrive at the landing page (`/`) and choose either the **Farmer Portal** (`/farmer`) or **Officer Portal** (`/officer`).
2. **Farmer Workflow**:
   - The grower selects a language and enters the capture screen (`/farmer/capture`).
   - They take a photo or pick one from the gallery.
   - The app runs a demo analysis screen (`/farmer/analyzing`) and displays a clearly labeled demo result (`/farmer/result`).
   - Saving the report records it in IndexedDB (`cropguard-db`) with a pending-sync queue item and adds it to report history (`/farmer/reports`).
3. **Officer Workflow**:
   - The agriculture officer opens the dashboard (`/officer`) for a high-level overview of regional health metrics.
   - They explore the interactive map, click districts to check risk scores, and review incoming reports or active outbreak warnings.

---

## Project Structure

```text
CropGaurd/
├── frontend/             # React + Vite client-side application
│   ├── public/           # Static assets, GeoJSON maps, icons
│   └── src/
│       ├── components/   # Reusable UI elements
│       ├── features/     # Feature modules (farmer & officer)
│       ├── layouts/      # Portal shells and navigation
│       └── pages/        # Landing and start pages
├── backend/              # Server-side API and services (planned/stubbed)
└── README.md


---

## Running Locally & Android ADB Testing

### 1. Start Backend & Frontend
```powershell
# Terminal 1: FastAPI backend (port 8000)
cd backend
uvicorn app.main:app --host 127.0.0.1 --port 8000

# Terminal 2: Production PWA preview (port 4173)
cd frontend
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

### 2. Android Physical Device (ADB Reverse)
```powershell
adb reverse tcp:4173 tcp:4173
adb reverse tcp:8000 tcp:8000
```
Open `http://localhost:4173/farmer` in Chrome for Android.
