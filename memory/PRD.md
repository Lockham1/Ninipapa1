# NeuroBoost — Neuro Cognitive Booster App

## Original Problem Statement
Build a neuro cognitive booster app that utilizes training modules, planning module, diet supplements, and tracking for improvements. Then test the app with visible dashboard representation to show the testing results and fix any errors, ask for any add-on functions needed.

## Architecture
- **Frontend**: React 19 + React Router v7, TailwindCSS + shadcn/ui, Recharts, Sonner for toasts.
- **Backend**: FastAPI + Motor (MongoDB) with `/api` prefix.
- **AI**: Claude Sonnet 4.5 (`claude-sonnet-4-5-20250929`) via `emergentintegrations` for diet & supplement recommendations.
- **Auth**: None (single-user demo — `DEMO_USER` id).
- **Design**: "Organic & Earthy" palette (bone-white bg, forest-green text, terracotta primary, sage accent) with Manrope/IBM Plex Sans typography.

## User Personas
- **Individual seeking cognitive optimization**: Wants to train memory/focus/reasoning, plan a routine, get science-informed diet advice, and see progress.

## Core Requirements (Static)
1. **Training Modules**: Memory (card matching), Attention (reaction time), Problem-solving (rapid arithmetic).
2. **Planning Module**: Daily tasks + long-form goals with milestones.
3. **Diet & Supplements**: AI-powered Claude recommendations + manual intake logging.
4. **Tracking Dashboard**: Cognitive score, streak, 14-day accuracy trend, module breakdown, session history, today's task completion.

## Implemented (2026-02-04)
- Dashboard with 4 stat cards, 14-day line chart, module breakdown bar chart, session history.
- Memory Match game (8 pairs, saves score + accuracy + duration to `/api/sessions`).
- Reaction Focus game (8 rounds, avg-ms accuracy).
- Number Puzzle game (arithmetic, correctness + speed).
- Planner: date-scoped task CRUD + goals with milestones + progress bars.
- Diet: profile form → Claude recommendation with foods, supplements, tips, warnings + intake log CRUD.
- Backend endpoints: `/api/sessions`, `/api/tasks`, `/api/goals`, `/api/diet/logs`, `/api/diet/recommend`, `/api/dashboard/stats`.

## Backlog / Next Actions
- **P1**: Multi-user auth (JWT or Emergent Google) for personal accounts.
- **P1**: Difficulty tiers per training module + adaptive difficulty.
- **P2**: Weekly summary email digest (Resend integration).
- **P2**: Export progress as CSV / share card.
- **P2**: Reminder notifications for scheduled tasks (in-app + push).
- **P3**: Additional games — n-back, Stroop, spatial rotation.

## Testing Notes
- No credentials required (single-user demo).
- Backend healthcheck: `GET /api/` → `{"service":"NeuroBoost","status":"ok"}`.
- AI recommendation is real (uses Emergent LLM key).
