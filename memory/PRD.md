# DDR Review System - Product Requirements Document

## Original Problem Statement
Build a DDR (Daily Deviation Report) Review System that:
- Reviews DDR entries by Week + Region
- Identifies missing fields, KPI misalignment, evidence gaps, status hygiene issues
- Generates ROM-facing email in user's tone: human, probing, polite, structured
- Special KPI validation rules (Late→EDD, Labor→SPLH, etc.)

## User Personas
- **Primary User**: Operations Manager (Aman) reviewing weekly DDR reports from 3 regions (SP, NP, BC)
- **Recipients**: Regional Operations Managers (ROMs) and Leadership

## What's Been Implemented

### Review DDR Module
- [x] Upload Excel (.xlsx) or paste tab-separated data
- [x] Multi-week selection - select multiple weeks at once
- [x] Dynamic station filter - dropdown populated from parsed data
- [x] Row-by-row review table - see each entry with its observations
- [x] Approve/Reject per observation - click to toggle, only approved go to email
- [x] Approve All / Reject All bulk actions
- [x] KPI validation (Late→EDD, Scanner→Miss-Sorts, etc.)
- [x] Evidence gap detection, status hygiene checks
- [x] AI-powered email generation via OpenAI GPT-5.2
- [x] Email matches user's writing style (warm, probing, station-by-station)

### Insights Module
- [x] KPI Deviation Analysis dashboard
- [x] KPI dropdown to select specific KPI (EDD, Sort Cost, SPLH, FDA, etc.)
- [x] Overview cards: Total Entries, Stations, KPIs Tracked, Date Range
- [x] KPI Distribution chart with progress bars and percentages
- [x] Top Contributors - issue categories causing most impact with rankings
- [x] Station Breakdown - which stations are most impacted
- [x] Trend by Week - visual breakdown by week
- [x] Root Causes - most common reasons cited

### Weekly DDR Management Report (NEW - Dec 2025)
- [x] Leadership-ready operational report generator
- [x] Date range selection and filters (Station, Category, Status, Shift)
- [x] **10 Structured Report Sections**:
  1. Executive Summary (auto-generated leadership narrative)
  2. What Went Well (stations with no issues, high closure rates)
  3. Stations with Operational Trouble (Severity Score ranking)
  4. Root Cause Analysis (RCA) with Top 3 causes
  5. Deviation Analysis (high-impact issues)
  6. Corrective Actions Implemented (grouped by station)
  7. Open Issues Tracker
  8. Operational Risk Watchlist (recurring patterns detected)
  9. Weekly Performance Score (Health Score 0-100)
  10. Leadership Closing Summary
- [x] **5 Visualizations**:
  - Issues by Station bar chart
  - Root Cause Distribution chart
  - Issues by Day of Week
  - Issue Category Breakdown
  - Open vs Closed Issues split
- [x] **Calculated Metrics**:
  - Severity Score = (Issue Count × 2) + Impact Units + (Open Issues × 5)
  - Health Score = 100 - (Total Issues × 2) - (Open Issues × 5) - (Impact Units ÷ 10)
- [x] Copy Report as formatted text
- [x] Export to Excel with 6 sheets (Summary, Station Analysis, RCA, Open Issues, Risk Watchlist, All Data)
- [x] Collapsible/expandable sections

### Sunrise/Sunset Report Module
- [x] Upload Daily Tracker file for sunrise/sunset analysis
- [x] Backend endpoint for insights generation

### AM/PM Operations Dashboard
- [x] Western Canada Operations Dashboard for AM/PM reports
- [x] Overview + 4 dashboards (Volume & Forecast, Productivity, Service Quality, Linehaul Reliability)
- [x] Service Quality Dashboard with EDD/FDA/RDP metrics, returns/failures charts, root-cause notes panel
- [x] Linehaul Reliability Dashboard with wave timing, delay classification (Weather/Ferry/Truck/Staffing), risk summary
- [x] Settings panel for KPI threshold configuration
- [x] File upload with schema mapping interface

### History Module
- [x] Save all reviews to MongoDB
- [x] View past reviews and generated emails
- [x] Delete old reviews

## Tech Stack
- Frontend: React, Tailwind CSS, Shadcn/UI, lucide-react, xlsx, recharts
- Backend: FastAPI, Motor (async MongoDB), pandas, openpyxl
- AI: OpenAI GPT-5.2 via Emergent Integrations
- Fonts: Chivo (headings), IBM Plex Sans (body), JetBrains Mono (code)

## Known Issues
- [ ] Email copy-paste formatting issues when pasting to Word
- [ ] Insights module broken for NP region (column name mismatch: 'KPI' vs 'KPI Impacted')
- [ ] Date format in generated email shows Excel serial numbers
- [ ] No data persistence across page reloads

## Prioritized Backlog

### P0 (Done)
- DDR parsing, analysis, email generation
- Row-by-row review with approve/reject
- Multi-week selection, station filter
- Insights module with KPI analysis
- Weekly DDR Management Report Generator

### P1 (High Priority)
- Fix NP region Insights module (column name normalization)
- Fix date format in generated emails
- Add data persistence using localStorage
- Export insights to PDF/PowerPoint

### P2 (Nice to Have)
- Email scheduling/auto-send integration
- Compare regions side-by-side
- Predictive analytics (predict next week's issues)
- Refactor large components (App.js, AMPMDashboard.jsx, WeeklyDDRReport.jsx)

## File Architecture
```
/app/
├── backend/
│   ├── server.py        # FastAPI endpoints
│   └── requirements.txt
├── frontend/
│   └── src/
│       ├── App.js       # Main component (DDR, Insights, History)
│       └── components/
│           ├── AMPMDashboard.jsx      # AM/PM Operations Dashboard
│           ├── WeeklyDDRReport.jsx    # Weekly DDR Report Generator (NEW)
│           └── ui/                    # Shadcn components
└── memory/
    └── PRD.md
```

## Next Tasks
1. Fix NP region column name issue in Insights module
2. Fix date formatting in email generation
3. Add localStorage persistence for uploaded data
4. Consider adding PDF export for Weekly Report
