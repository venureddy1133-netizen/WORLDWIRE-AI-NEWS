# WORLDWIRE AI V1 — Global News Aggregation & Intelligence Platform

WORLDWIRE AI is a local-first global news intelligence terminal combining a FastAPI + SQLAlchemy + Google Gemini Flash-Lite backend (Part 1) with a React + TypeScript + Three.js 3D Earth + Framer Motion + GSAP ScrollTrigger + Lenis + Recharts frontend (Part 2).

## Stack Overview
- **Backend (`backend/`)**: Python 3.11+, FastAPI, Pydantic v2, SQLAlchemy 2.0 (SQLite default / PostgreSQL-compatible), APScheduler, HTTPX, Feedparser, BeautifulSoup, optional Google Gemini Flash-Lite (`google-genai`).
- **Frontend (`frontend/`)**: React 18, TypeScript, Vite, Tailwind CSS, Three.js + React Three Fiber + Drei, Framer Motion, GSAP + ScrollTrigger, Lenis, Lucide Icons, Recharts, Vitest + React Testing Library.
- **No Docker, No Ollama, No Mandatory Paid Services.**

---

## Complete Local Setup — Apple Silicon Mac M1 (VS Code)

### Prerequisites
- Homebrew Python 3.11+ (`python3.11 --version`)
- Node.js 20+ LTS (`node -v`, `npm -v`)

### Terminal 1 — Backend Setup & Startup
```bash
cd WORLDWIRE-AI/backend
python3.11 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt

cp .env.example .env
# Edit backend/.env to set ADMIN_API_KEY and optionally GEMINI_API_KEY

uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
Verify backend health at `http://127.0.0.1:8000/api/health` and OpenAPI docs at `http://127.0.0.1:8000/docs`.

### Trigger Initial News Ingestion
Either run via curl or from the **Settings** page in the UI using your `ADMIN_API_KEY`:
```bash
curl -X POST http://127.0.0.1:8000/api/ingestion/run \
  -H "X-Admin-Key: change-me-local-admin-key"
```

### Terminal 2 — Frontend Setup & Startup
```bash
cd WORLDWIRE-AI/frontend
cp .env.example .env
npm install
npm run dev
```
Open the terminal UI at **`http://127.0.0.1:5173`**.

### Run Automated Tests (Both Suites)
```bash
# Backend pytest suite
cd WORLDWIRE-AI/backend
source .venv/bin/activate
pytest -v

# Frontend Vitest + React Testing Library suite
cd WORLDWIRE-AI/frontend
npm test

# Production build check
npm run build
```

---

## Key Safeguards & Honest Disclosures
- **No Fabricated Data**: Headlines, charts, event clusters, and 3D Earth country markers render exclusively from stored backend records. Empty databases display honest empty states.
- **Geographic Integrity**: Articles without country-level coordinates (e.g., `INTL` GDELT items) do not receive invented markers on the 3D Earth.
- **Mobile & Reduced-Motion Optimization**: Lenis disables on coarse-pointer touch screens (preserving native iOS Safari scrolling), GSAP respects `prefers-reduced-motion`, and the 3D Earth provides a one-tap lightweight 2D geographic index fallback.
## Screenshots
<img width="2048" height="1148" alt="worldwire_page_1" src="https://github.com/user-attachments/assets/b047fa61-74d1-4bd4-b5a7-548adc39eb5f" />
<img width="2048" height="1148" alt="worldwire_page_2" src="https://github.com/user-attachments/assets/4308ab37-6181-41e9-9ca8-7c3b39f608ed" />
<img width="2048" height="1148" alt="worldwire_page_3" src="https://github.com/user-attachments/assets/4fc0a0d0-1b26-4a6c-a522-f87798d60abc" />
<img width="2048" height="1148" alt="worldwire_page_4" src="https://github.com/user-attachments/assets/b33abcee-1807-4879-b6a2-d1cf9ce155c3" />

