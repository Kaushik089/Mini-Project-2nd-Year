# ResolveNow — AI/ML-Powered College Complaint Management System

Centralized college complaint portal with automated NLP **Category** and **Priority** classification.

## Tech Stack
- **Frontend:** React.js (Vite)
- **Backend:** Node.js, Express.js, JWT, Multer (local photo uploads)
- **ML Service:** Python (FastAPI / Flask), Scikit-learn (TF-IDF + Logistic Regression / Naive Bayes), Pandas, NumPy
- **Database:** MySQL

## Project Structure
```text
ResolveNow/
├── frontend/     # React student portal & admin dashboard
├── backend/      # Express API, JWT auth, photo uploads, MySQL integration
├── ml-service/   # Dataset, training script (Precision/Recall/F1), /predict API
└── database/     # MySQL schema & seed scripts
```

## Team & Module Ownership

- **Kaushik Katiyar** (`feat/backend-core`) — Repo setup, MySQL schema, Express + JWT auth, `multer` photo upload, ML service integration, Admin & Analytics APIs, and PR integration.
- **Surendra Singh** (`feat/ml-service`) — Sample dataset (`complaints.csv`), TF-IDF Category & Priority training script, Precision/Recall/F1 metrics, hazard-keyword override, and FastAPI `/predict` endpoint.
- **Aryan Yadav** (`feat/frontend-ui`) — Vite + React app setup, API client, Student Portal (Login/Register, Submit Complaint + Photo Upload, Status Tracker), and Admin Dashboard (priority sorting, department assignment, status updates, analytics charts).
- **Yogansh Singh** (`feat/qa-docs`) — UI info/guide sections (How-It-Works, category guide, priority/status legend), sample test inputs, demo seed data, E2E test checklist (`docs/TEST_CASES.md`), `README.md` setup guide, and demo screenshots.
