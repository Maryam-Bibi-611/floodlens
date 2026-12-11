# FloodLens — Urban Waterlogging Monitoring Platform

FloodLens is a full-stack community reporting, municipal triage, and hazard alert web application focused on urban waterlogging and stormwater drainage monitoring across cities in Pakistan (Lahore, Karachi, Islamabad, Rawalpindi, Multan, and Peshawar).

---

## Project Overview

Urban monsoon rain and clogged stormwater drains frequently cause localized flooding across major road corridors and underpasses. FloodLens connects **Citizen Reporters** and **Municipal Coordinators** in a single operational workspace:

- Citizens submit geotagged waterlogging incidents with estimated depth, severity, and street photos, and track municipal response progress from submission to resolution.
- Municipal Coordinators review incoming citizen submissions, verify or reject reports with remarks, dispatch field teams, manage active hazard alerts, and evaluate drainage threshold readings.
- Automated alert logic evaluates verified reports and drainage sensor readings against configurable thresholds to generate **Advisory**, **Warning**, and **Emergency** alerts without duplicating active incidents.

---

## Main Features

- **Supabase Authentication & Role-Based Access Control (RBAC)**
  - Email/password registration, sign-in, sign-out, password reset via email, persistent sessions, and editable user profiles backed by `public.profiles`.
  - Two distinct roles enforced by Supabase Row Level Security (RLS) and server-side JWT verification: `Citizen Reporter` and `Municipal Coordinator`.
- **Citizen Waterlogging Reporting & Tracking**
  - Geolocation/city coordinate picker, severity and estimated water depth inputs, image attachment support, and visual step-by-step progress timeline (`Submitted` → `Under Review` → `Verified` → `Dispatched` → `Resolved` / `Rejected`).
- **Municipal Coordinator Triage Directory**
  - Search and filter reports by city, status, or severity; verify, reject with required municipal remarks, assign response teams, record resolution notes, or delete records.
- **Interactive Flood Map (OpenStreetMap + Leaflet)**
  - Severity-coded citizen report pins, active hazard alert overlays, city quick-jump controls, and coordinator-only sensor node markers.
- **Hazard Alerts Center & Notifications**
  - Automatic alert generation and level escalation from verified reports and threshold breaches, alert deduplication, coordinator acknowledge/resolve/reopen actions, audit history log, in-app notification drawer, and optional server-side email dispatch.
- **AI Waterlogging Image Analyzer**
  - Server-side Gemini Vision analysis of uploaded street photographs returning structured severity, estimated water depth, drainage blockage risk, surface indicators, and recommended actions, with one-click prefill into the report submission form.
- **ESP32 Drainage Sensor Telemetry View (Coordinator-Only)**
  - Configurable Advisory/Warning/Critical water-level thresholds per node, live PostgreSQL reading entry for threshold testing, and local demonstration telemetry simulation when offline.

---

## Technologies Used

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Leaflet (`leaflet`), Lucide Icons (`lucide-react`)
- **Backend:** Node.js, Express (`server.ts`), `tsx`
- **Database, Auth & Realtime:** Supabase (`@supabase/supabase-js`, PostgreSQL, Supabase Auth, Realtime subscriptions, Row Level Security)
- **AI Vision:** Google GenAI SDK (`@google/genai`) using `gemini-4-hydrogen`

---

## Supabase Setup Requirements

1. **Create a Supabase Project** in the [Supabase Dashboard](https://supabase.com/dashboard).
2. **Deploy the Database Schema:**
   - Open the **SQL Editor** in your Supabase project and execute the full contents of [`supabase/schema.sql`](supabase/schema.sql).
   - This provisions all required tables (`profiles`, `flood_reports`, `ai_analyses`, `alerts`, `sensors`, `sensor_readings`, `notifications`), helper functions, triggers, and Row Level Security (RLS) policies.
3. **Configure Environment Variables:**
   - Provide your project URL and **public anon/publishable key** via either server environment variables (`SUPABASE_URL` and `SUPABASE_ANON_KEY`, served safely to the browser via `GET /api/public-config`) or Vite build variables (`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`).
   - **Security rule:** Never place `SUPABASE_SERVICE_ROLE_KEY` or any `sb_secret_*` key in `VITE_*` variables or client-side code. The server explicitly refuses to expose service-role or secret keys on `/api/public-config`.
4. **Configure Auth Redirect URLs:**
   - In **Authentication → URL Configuration**, add your local (`http://localhost:3000`) and deployed app URLs to **Redirect URLs** so email confirmation and password reset links resolve cleanly.
5. **Promote a Municipal Coordinator Account:**
   - Public registration always assigns `Citizen Reporter` by default. To test coordinator workflows, update an existing registered account in the Supabase SQL Editor:
     ```sql
     UPDATE public.profiles
     SET role = 'Municipal Coordinator'
     WHERE email = 'your-coordinator@example.com';
     ```

---

## Gemini API Configuration

AI waterlogging image analysis runs strictly server-side through `POST /api/analyze-waterlogging` in `server.ts`:

1. Set `GEMINI_API_KEY` in your server environment (see `.env.example`). Do **not** prefix it with `VITE_`.
2. In production (`NODE_ENV=production`), `POST /api/analyze-waterlogging` fails closed (`HTTP 503`) if Supabase Auth is not configured and requires a valid Supabase bearer JWT (`HTTP 401` otherwise).
3. In local development/preview (`NODE_ENV !== 'production'`), if Supabase Auth is not yet configured, `/api/analyze-waterlogging` remains usable for local testing as long as `GEMINI_API_KEY` is set.

### Optional Email Notifications

By default, email delivery is disabled and does not block startup, authentication, or in-app alerts/notifications. To enable optional email notifications for active alerts, configure server-side credentials in `.env`:

- **Resend:** `RESEND_API_KEY` and `ALERT_FROM_EMAIL`
- **Webhook:** `ALERT_EMAIL_WEBHOOK_URL`

---

## How to Run the Project

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Create `.env`** from `.env.example` and fill in `GEMINI_API_KEY` and your Supabase public configuration (`SUPABASE_URL` / `SUPABASE_ANON_KEY` or `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`).
3. **Start the development server** (Express API + Vite middleware on port `3000`):
   ```bash
   npm run dev
   ```
4. **Run TypeScript type-checking:**
   ```bash
   npm run lint
   ```
   (or directly: `npx tsc --noEmit`)
5. **Build and run for production:**
   ```bash
   npm run build
   NODE_ENV=production npm start
   ```

---

## ESP32 Telemetry Simulation Notice (Not Physical Hardware Integration)

The **ESP32 Sensor Telemetry** module in FloodLens is a **software simulation and database-backed threshold evaluation workflow**, **not** a live physical hardware integration:

- There is currently no hardware ingestion endpoint (such as MQTT, WebSocket serial bridge, or device-key HTTP webhook) receiving packets directly from physical ESP32/JSN-SR04T ultrasonic hardware.
- **In Offline Demonstration Mode:** Sensor nodes use sample Pakistani drain locations with a client-side simulated drift timer (`5s` interval) for demonstration purposes. Simulated sensor data never dispatches real external email notifications.
- **In Live Supabase Mode:** Municipal Coordinators can register sensor locations, adjust Advisory/Warning/Critical thresholds, and manually submit test water-level readings (`POST` via Supabase client to `sensor_readings`) to demonstrate real PostgreSQL persistence and automatic alert generation.
