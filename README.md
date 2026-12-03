# EcoGuardian — AI-Powered Environmental Monitoring and Hazard Management System

> **Tagline:** *Detect Today, Protect Tomorrow.*

EcoGuardian is a full-stack environmental intelligence, citizen hazard reporting, multimodal AI triage, geospatial hotspot monitoring, and municipal response platform.

---

## 1. Key Platform Modules (All 12 Pages Preserved & Enhanced)

1. **Home (`/` or `/index.html`)**: Nature-inspired landing page, live database KPI strip, active environmental advisories, and module overview.
2. **About (`/about.html`)**: Platform architecture, scientific boundaries of visual AI triage, and data provenance transparency.
3. **Citizen Portal (`/portal.html`)**: Personal citizen report dashboard and Environmental Desk inquiry inbox.
4. **Login & Registration (`/login.html`)**: Bcrypt-hashed accounts, JWT authentication, and Citizen / Administrator role-based access control.
5. **AI-Assisted Complaint Reporting (`/report.html`)**: 3-step workflow with a real-time Live Keyword Detection Panel, GPS capture, photograph upload, Step 2 Gemini multimodal triage (with explicit rule-based fallback), and MongoDB registration.
6. **AI Environmental Image Analysis Lab (`/ai-detection.html`)**: Drag-and-drop image upload (validated ≤5 MB), 4 structured result tabs (*Classification*, *Environmental Indicators*, *Risk Assessment*, *Recommended Action Plan*), unclassifiable image alerts, and MongoDB detection history.
7. **Interactive Environmental Hazard Map (`/map.html`)**: Leaflet + OpenStreetMap geospatial map with category-specific markers, search/zone/category filters, density heatmap layer, 2.2 km Haversine spatial hotspot detection, and inline Administrator status controls.
8. **Environmental Intelligence Dashboard (`/dashboard.html`)**: 9 live summary counters, 6 Chart.js visualizations, location filter, plain-language database briefing, documented 0–100 Risk Score, and clearly labeled experimental linear trend estimates.
9. **Risk Analysis & Station Telemetry (`/risk-analysis.html`)**: Subscore decomposition table (`Complaint Severity [40] + Hotspot Recurrence [25] + Station Sensor Deviation [35]`) and station readings log.
10. **Environmental Alerts (`/alerts.html`)**: Public hazard warnings and recommended precautions filterable by severity.
11. **Complaint Resolution Tracking (`/track.html`)**: Search by unique Complaint ID, interactive 6-stage resolution stepper, timestamped MongoDB status history, privacy-safe nearby watershed reports, status update requests, and downloadable official **PDF Acknowledgement** (`jsPDF`).
12. **Administrator Console (`/admin.html`)**: Role-protected command center to verify/reject complaints, review AI classifications, dispatch departmental tasks, manage public alerts, reply to citizen queries, log station readings, and export CSV reports.

---

## 2. Environment Configuration

Copy `.env.example` to `.env` and configure credentials as needed:

```bash
GEMINI_API_KEY="your_google_gemini_api_key"
MONGODB_URI="mongodb+srv://<username>:<password>@cluster.mongodb.net/ecoguardian"
JWT_SECRET="replace_with_strong_secret"
CLOUDINARY_CLOUD_NAME=""
CLOUDINARY_API_KEY=""
CLOUDINARY_API_SECRET=""
SEED_DEMO_DATA="true"
```

- **Database Persistence**: Connects natively to **MongoDB Atlas** via Mongoose when `MONGODB_URI` is provided. If `MONGODB_URI` is omitted in local/preview environments, EcoGuardian enforces all 11 Mongoose schemas while persisting data to `/server/data/ecoguardian_store.json` on the server (never browser `localStorage`).
- **AI Analysis**: Uses `@google/genai` (`gemini-3.8-flash`) exclusively on the backend. When `GEMINI_API_KEY` is unavailable, the system automatically switches to an explicitly labeled **Rule-Based Heuristic Fallback**.
- **Image Storage**: Uploads to **Cloudinary** when credentials are set, or stores images on the server under `/uploads` and persists URL metadata in the `ComplaintImages` collection.

---

## 3. Installation & Execution

```bash
# Install dependencies
npm install

# Optional: Run standalone baseline seed script
npm run seed

# Run full-stack development server (Express + Vite on port 3000)
npm run dev

# Type-check & build production bundle
npm run lint
npm run build
npm start
```

### Seeded Verification Accounts (when `SEED_DEMO_DATA="true"`)
- **Citizen Account**: `citizen@ecoguardian.org` / `Citizen@123`
- **Administrator Account**: `admin@ecoguardian.org` / `Admin@123`
