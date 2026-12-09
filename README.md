# MediStock AI — Healthcare Medicine Supply Intelligence Platform 

MediStock AI is a full-stack healthcare supply intelligence platform designed to predict medicine stockouts, monitor batch expirations, coordinate hospital-to-hospital redistribution, automate procurement sizing, and provide AI-assisted decision support.
🚀 Live Demo

Explore the application:

https://medistock-ai-omega.vercel.app/

⚙️ Installation & Setup

Clone the repository:

git clone https://github.com/arahulroshan/medistock-ai.git

## Features

- **Command Dashboard**: Real-time KPIs, 30-day historical demand + 14-day ML forecast, stockout horizon comparisons, expiry distribution, facility comparison, and audited activity timeline.
- **Inventory Management**: Full batch CRUD, search, multi-filter (facility, category, stock status), safety stock progress bars, and low-stock/expiry alerts.
- **AI Stockout Prediction**: Side-by-side comparison of **ML Model Predictions** (Ridge Linear Trend + 7-Day Seasonal Decomposition + Gaussian lead-time shortage probability) against **Rule-Based Estimates** (`Usable Stock / Daily Avg Consumption`).
- **Expiry Intelligence**: Expired quarantine, 30/60/90-day shelf-life buckets, financial wastage exposure, and strict non-transfer guardrails for expired or short-shelf-life stock.
- **Smart Redistribution Engine**: Automated donor-to-receiver hospital matching protecting donor safety floors (≥125%), validating batch expiry (≥45 days), and checking cold-chain & transit constraints with authorized approval workflows.
- **Intelligent Procurement**: Demand-led order quantity calculation factoring 30-day ML demand, safety stock, supplier lead time, usable inventory, and pending purchase orders.
- **AI Decision Assistant**: Quantitative priority briefings plus live Gemini AI operational analysis (`@google/genai` server-side).
- **Reports & Analytics**: Live previews plus CSV and PDF (`jspdf-autotable`) downloads for Inventory, Stockout Prediction, Expiry, Redistribution, and Procurement.
- **Role-Based Access Control**: `Administrator`, `Hospital Manager`, and `Inventory Officer` roles with `scrypt` password hashing and HMAC-SHA256 Bearer authentication.

## Demo Login Credentials

All seeded demo accounts use password **`MediStock@2026`** (one-click sign-in is also available on the login screen):

| Role | Name | Email |
| :--- | :--- | :--- |
| Administrator | Dr. Elena Vance | `admin@medistock.ai` |
| Hospital Manager | Marcus Thorne | `manager@medistock.ai` |
| Inventory Officer | Priya Nair | `officer@medistock.ai` |

## Project Structure

```
├── database/
│   └── schema.sql            # Relational SQL schema (SQLite / PostgreSQL compatible)
├── server/
│   ├── db.ts                 # SQLite connection, scrypt hashing, 5-facility / 32-medicine / 270d demo seed
│   ├── ml/
│   │   ├── forecasting.ts    # Ridge linear trend + 7-day seasonal ML forecasting engine
│   │   └── intelligence.ts   # Expiry, Smart Redistribution, and Procurement engines
│   └── routes/
│       └── api.ts            # REST API, RBAC middleware, and Gemini Decision Assistant route
├── src/
│   ├── components/           # Full Neon UI views, Chart.js graphs, AuthScreen, StatusBadge
│   ├── lib/api.ts            # In-memory Bearer API client + CSV/PDF export utilities
│   ├── types.ts              # Shared TypeScript interfaces
│   ├── App.tsx               # Application shell and navigation
│   └── index.css             # Full Neon Emerald/Teal/Gold design system
├── server.ts                 # Express + Vite full-stack server (Port 3000)
└── package.json
```

## Setup & Running Locally

```bash
npm install
npm run dev
```

For production builds:

```bash
npm run build
npm start
```
