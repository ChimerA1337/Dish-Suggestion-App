# Dish Suggestion App

A Sweden-only cooking app that suggests dishes based on what you actually have and can actually buy. It combines your taste preferences, your budget in SEK, your pantry items (with expiration dates), and real-time stock at nearby ICA, Hemköp, Coop, and Willys stores — weighing both cost and travel time/distance to the store.

## Repo layout

| Path | Owner | Contents |
|------|-------|----------|
| `app/` | Frontend | React Native (Expo) cross-platform client |
| `backend/` | Backend | FastAPI + PostgreSQL/PostGIS API |
| `matching/` | Matching | Pure-Python matching/scoring engine |
| `docs/sweden-data-sources.md` | Research | Swedish data sources (stores, geo, food data) |
| `docs/ux-flow.md` | UX | User flow |
| `docs/wireframes.md` | UX | Wireframes |
| `docs/architecture.md` | DevOps | Architecture overview and data flow |
| `.github/workflows/ci.yml` | DevOps | CI pipeline |

## Quickstart

### Backend

```bash
cd backend
cp .env.example .env          # fill in the database URL, see backend/README.md
alembic upgrade head          # run migrations
python -m seed.seed_sweden    # seed Swedish store/food data
uvicorn app.main:app --port 8000
```

API available at http://localhost:8000 (docs at `/docs`).

### Matching engine

```bash
cd matching
pip install -r requirements.txt
pytest                        # run tests
python demo.py                # run the demo
uvicorn engine:app --port 8100
```

Engine available at http://localhost:8100.

### App (Expo client)

From the **repo root**:

```bash
npm install          # also installs app/ dependencies (postinstall)
npm start            # expo start
npm run start:tunnel # expo start --tunnel (use if your phone is not on the same Wi-Fi)
```

Scan the QR code with **Expo Go** on your phone to test. Equivalent without the root scripts: `cd app && npm install && npx expo start`.

Other root scripts: `npm run android` / `npm run ios` / `npm run web` / `npm run typecheck` (all forward into `app/`).

## Documentation

- [Swedish data sources](docs/sweden-data-sources.md)
- [UX flow](docs/ux-flow.md)
- [Architecture](docs/architecture.md)
