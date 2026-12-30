# Dilli-Pulse

Hyper-local, ward-level air quality monitoring, officer directory, citizen reporting, and authority response platform for **all 250 MCD wards of Delhi**.

Built with **Next.js 14**, **Express**, **MongoDB**, **Leaflet**, and official **CPCB/DPCC (`data.gov.in`) + WAQI** monitoring feeds.

---

## Key Features

### Citizen Portal (`/citizen` — public, no login required)
- **Live Location AQI:** Real-time air quality matched to the nearest monitoring station via GPS + Haversine distance.
- **250 Ward Directory & MCD Officer Contacts:** Searchable, zone-filterable table and interactive Delhi heatmap showing real MCD nodal officers (name, designation, email, phone, office address).
- **Vayu Bot AI Assistant:** Floating chatbot powered by Lyzr (with optional Groq fallback) for AQI interpretation, health advice, and GRAP guidance.
- **Health & Alerts:** Risk calculator, smart AQI alerts, waterlogging reporter (powered by live Open-Meteo weather), pollution credits, and complaint submission.

### Authority Portal (`/authority` — protected by JWT + httpOnly cookie)
- **Protected Access:** Edge middleware and JWT verification prevent unauthenticated access to `/authority/*` while keeping `/citizen/*` publicly viewable.
- **Ward & Station Analytics:** Live citywide KPIs, critical ward triage, GRAP stage monitoring, and all deduplicated active monitoring stations (29 WAQI stations by default, up to **59 official CPCB/DPCC stations** with a free `data.gov.in` key).
- **Officer & Complaint Management:** Real MCD officer roster grouped by assigned wards, complaint status tracking, and credit approvals.

---

## Architecture & Data Pipeline

```text
data.gov.in CPCB/DPCC API (primary, up to 59 stations)
        │  (automatic fallback if key missing/down)
        ▼
WAQI / AQICN API (deduplicated 29 unique stations)
        │  15-min node-cron scheduler (bounded parallel fetch)
        ▼
MongoDB (AQIData, compound indexes) + disk JSON cache + 60s memory TTL
        │  merged with static MCD ward & officer CSVs (no scheduler needed)
        ▼
Express REST API (:5001)  ◄──►  Next.js 14 App Router (:3000)
```

- **Official CPCB National AQI** is computed using Indian piecewise linear breakpoints (`PM2.5`, `PM10`, `NO2`, `SO2`, `CO`, `O3`).
- **Source Attribution** (`inferenceEngine.js`) uses deterministic, normalized pollutant-ratio heuristics (clearly labeled as estimated shares).
- **Nearest-Station Lookup:** `GET /api/pollution/nearest?lat=<lat>&lon=<lon>` returns the closest live station in km.

---

## Tech Stack

- **Frontend:** Next.js 14 (App Router), TypeScript, Tailwind CSS, Framer Motion, Leaflet, Recharts, Clerk (citizen auth)
- **Backend:** Node.js, Express 4, Mongoose 7 (MongoDB Atlas), `node-cron`, JWT + bcryptjs, Cloudinary, Nodemailer
- **Data & AI:** Official `data.gov.in` CPCB/DPCC API, WAQI/AQICN API, Open-Meteo Weather API, Lyzr AI Agent (optional Groq fallback)

---

## Getting Started

### 1. Clone & install dependencies
```bash
git clone https://github.com/Mythicus22/Dilli-Pulse.git
cd Dilli-Pulse

cd backend && npm install
cd ../frontend && npm install
```

### 2. Configure environment variables
Copy the example templates and fill in your credentials:
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Key variables:
- **Backend (`backend/.env`):**
  - `PORT=5001`
  - `MONGO_URI` — MongoDB Atlas connection string (ensure your IP is whitelisted in Atlas Network Access)
  - `JWT_SECRET` — random 64-char hex secret for authority JWTs
  - `WAQI_TOKEN` — free token from [aqicn.org/data-platform/token](https://aqicn.org/data-platform/token/)
  - `DATA_GOV_IN_API_KEY` *(recommended)* — free official key from [data.gov.in](https://data.gov.in/) to unlock up to 59 CPCB/DPCC Delhi stations
  - `ENABLE_SCHEDULER=true`, `SCHEDULER_INTERVAL_MINUTES=15`
  - `LYZR_API_KEY`, `LYZR_AGENT_ID`, `LYZR_USER_ID` — for Vayu Bot
  - `CLOUDINARY_*` — optional, for report photo uploads
  - `EMAIL_*` — optional, Gmail App Password for OTP/alert emails
- **Frontend (`frontend/.env`):**
  - `NEXT_PUBLIC_BACKEND_URL=http://localhost:5001`
  - `BACKEND_URL=http://localhost:5001`
  - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`
  - `NEXT_PUBLIC_WAQI_TOKEN`
  - `GROK_API_KEY` *(optional Groq fallback for Vayu Bot & alert analysis)*

### 3. Run locally
```bash
# Terminal 1 — Backend
cd backend && npm run dev

# Terminal 2 — Frontend
cd frontend && npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Key Backend API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/health` | Health check |
| `GET` | `/api/pollution/wards` | All 250 wards with live AQI & real MCD officer details |
| `GET` | `/api/pollution/stations` | All unique active monitoring stations (CPCB/DPCC or WAQI) |
| `GET` | `/api/pollution/nearest?lat=&lon=` | Nearest live station AQI for GPS coordinates |
| `GET` | `/api/pollution/ward/:wardNumber/analysis` | Full ward breakdown, health advice & GRAP stage |
| `GET` | `/api/pollution/zones/summary` | Zone-wise AQI summary across all 12 MCD zones |
| `GET` | `/api/pollution/health` | Scheduler status, data freshness & API connectivity |
| `POST` | `/api/pollution/update` | Manually trigger a live station refresh |
| `POST` | `/api/auth/authority/signup` | Create authority account (`wardId: 0` for Central Officer) |
| `POST` | `/api/auth/authority/signin` | Sign in with Authority ID or email |
| `POST` | `/api/auth/authority/verify` | Verify authority JWT |
| `POST` | `/api/ai/chat` | Proxy chat to Lyzr agent |

---

## Project Structure

```text
Dilli-Pulse/
├── backend/
│   └── src/
│       ├── config/         # env & MongoDB connection
│       ├── controllers/    # auth, pollution, dashboard, AI, complaints
│       ├── middleware/     # security headers, rate limiter, upload
│       ├── models/         # AQIData, User, Complaint, Waterlogging, etc.
│       ├── routes/         # Express API routes
│       └── services/       # cpcbStationService, wardDataPipeline, scheduler, inferenceEngine
├── frontend/
│   ├── app/                # Next.js App Router (/citizen, /authority, /auth, /api)
│   ├── components/         # UI components, Leaflet maps, sidebars, Vayu Bot, Footer
│   ├── context/            # PollutionContext
│   ├── lib/                # api helper, utils, ward lists
│   └── middleware.ts       # Protects /authority/*, keeps /citizen/* public
├── data-pipeline/
│   ├── raw_data/           # Official MCD wards, zones & officer CSVs
│   └── ward_data/          # Static officer JSONs, cached station JSONs & CSV mapping
└── intelligence/           # CPCB thresholds, GRAP rules & health advisory configs
```

---

## License

Built for Hack4Delhi (NSUT). Official air quality data © CPCB / DPCC / Open Government Data Platform India (`data.gov.in`).
