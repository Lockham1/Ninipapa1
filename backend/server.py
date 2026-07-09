from fastapi import FastAPI, APIRouter, HTTPException, Request, Depends, Response
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded
import os
import logging
import json
import httpx
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Literal
import uuid
from datetime import datetime, timezone, timedelta

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Rate limiter (per-IP, in-memory). Behind a trusted proxy (K8s ingress) we
# prefer X-Forwarded-For so limits are keyed on the real client IP.
def _rate_limit_key(request):
    xff = request.headers.get("x-forwarded-for")
    if xff:
        return xff.split(",")[0].strip()
    return get_remote_address(request)


limiter = Limiter(
    key_func=_rate_limit_key,
    # In multi-replica deployments set REDIS_URL (e.g. redis://host:6379/0) to
    # share rate-limit buckets across pods. Without it, slowapi falls back to
    # per-process in-memory storage, which is fine for single-replica preview.
    storage_uri=os.environ.get("REDIS_URL", "memory://"),
)

app = FastAPI(title="NeuroBoost API")
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

api_router = APIRouter(prefix="/api")

DEMO_USER = "demo-user"
MAX_LIST_LIMIT = 500
EMERGENT_AUTH_URL = "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data"
SESSION_TTL_DAYS = 7


# ============ Auth models & dependency ============

class User(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


async def get_current_user_id(request: Request) -> str:
    """Resolve current user id from session cookie or Bearer token.
    Falls back to DEMO_USER when unauthenticated (guest mode)."""
    token = request.cookies.get("session_token")
    if not token:
        auth = request.headers.get("authorization", "")
        if auth.lower().startswith("bearer "):
            token = auth[7:].strip()
    if not token:
        return DEMO_USER

    sess = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if not sess:
        return DEMO_USER
    expires_at = sess.get("expires_at")
    if isinstance(expires_at, str):
        try:
            expires_at = datetime.fromisoformat(expires_at)
        except Exception:
            return DEMO_USER
    if expires_at and expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at and expires_at < datetime.now(timezone.utc):
        return DEMO_USER
    return sess["user_id"]


async def require_user_id(request: Request) -> str:
    """Same as get_current_user_id but 401s when no valid session."""
    uid = await get_current_user_id(request)
    if uid == DEMO_USER and not (
        request.cookies.get("session_token") or request.headers.get("authorization")
    ):
        raise HTTPException(401, "Not authenticated")
    if uid == DEMO_USER:
        # token was present but invalid/expired
        raise HTTPException(401, "Session expired")
    return uid


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# ============ Models ============

class Session(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str = DEMO_USER
    module: Literal["memory", "attention", "problem_solving", "n_back", "dual_n_back"]
    score: int
    accuracy: float = 0.0  # 0-100
    duration_seconds: int = 0
    meta: dict = Field(default_factory=dict)
    created_at: str = Field(default_factory=now_iso)


class SessionCreate(BaseModel):
    module: Literal["memory", "attention", "problem_solving", "n_back", "dual_n_back"]
    score: int
    accuracy: float = 0.0
    duration_seconds: int = 0
    meta: dict = Field(default_factory=dict)


class Task(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str = DEMO_USER
    title: str
    category: Literal["training", "diet", "supplement", "sleep", "meditation", "other"] = "other"
    scheduled_date: str  # YYYY-MM-DD
    completed: bool = False
    created_at: str = Field(default_factory=now_iso)


class TaskCreate(BaseModel):
    title: str
    category: Literal["training", "diet", "supplement", "sleep", "meditation", "other"] = "other"
    scheduled_date: str


class TaskUpdate(BaseModel):
    title: Optional[str] = None
    category: Optional[Literal["training", "diet", "supplement", "sleep", "meditation", "other"]] = None
    scheduled_date: Optional[str] = None
    completed: Optional[bool] = None


class Milestone(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    title: str
    completed: bool = False


class Goal(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str = DEMO_USER
    title: str
    description: str = ""
    target_date: Optional[str] = None
    milestones: List[Milestone] = Field(default_factory=list)
    created_at: str = Field(default_factory=now_iso)


class GoalCreate(BaseModel):
    title: str
    description: str = ""
    target_date: Optional[str] = None
    milestones: List[str] = Field(default_factory=list)


class GoalUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    target_date: Optional[str] = None
    milestones: Optional[List[Milestone]] = None


class DietLog(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str = DEMO_USER
    item: str
    type: Literal["food", "supplement"] = "supplement"
    dosage: str = ""
    logged_date: str  # YYYY-MM-DD
    notes: str = ""
    created_at: str = Field(default_factory=now_iso)


class DietLogCreate(BaseModel):
    item: str
    type: Literal["food", "supplement"] = "supplement"
    dosage: str = ""
    logged_date: str
    notes: str = ""


class RecommendationRequest(BaseModel):
    age: int = Field(..., ge=1, le=120)
    gender: str = Field("unspecified", max_length=40)
    goals: List[str] = Field(..., min_length=1, max_length=10)
    dietary_restrictions: List[str] = Field(default_factory=list, max_length=20)
    current_supplements: List[str] = Field(default_factory=list, max_length=20)
    sleep_hours: float = Field(7.0, ge=0, le=24)
    activity_level: Literal["low", "moderate", "high"] = "moderate"


# ============ Sessions (Training) ============

@api_router.post("/sessions", response_model=Session)
async def create_session(payload: SessionCreate, user_id: str = Depends(get_current_user_id)):
    s = Session(user_id=user_id, **payload.model_dump())
    await db.sessions.insert_one(s.model_dump())
    return s


@api_router.get("/sessions", response_model=List[Session])
async def list_sessions(limit: int = 100, module: Optional[str] = None, user_id: str = Depends(get_current_user_id)):
    limit = max(1, min(limit, MAX_LIST_LIMIT))
    q = {"user_id": user_id}
    if module:
        q["module"] = module
    docs = await db.sessions.find(q, {"_id": 0}).sort("created_at", -1).to_list(limit)
    return [Session(**d) for d in docs]


# ============ Tasks (Planner) ============

@api_router.post("/tasks", response_model=Task)
async def create_task(payload: TaskCreate, user_id: str = Depends(get_current_user_id)):
    t = Task(user_id=user_id, **payload.model_dump())
    await db.tasks.insert_one(t.model_dump())
    return t


@api_router.get("/tasks", response_model=List[Task])
async def list_tasks(date: Optional[str] = None, user_id: str = Depends(get_current_user_id)):
    q = {"user_id": user_id}
    if date:
        q["scheduled_date"] = date
    docs = await db.tasks.find(q, {"_id": 0}).sort("scheduled_date", 1).to_list(500)
    return [Task(**d) for d in docs]


@api_router.patch("/tasks/{task_id}", response_model=Task)
async def update_task(task_id: str, payload: TaskUpdate, user_id: str = Depends(get_current_user_id)):
    update = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not update:
        raise HTTPException(400, "No fields to update")
    res = await db.tasks.find_one_and_update(
        {"id": task_id, "user_id": user_id},
        {"$set": update},
        return_document=True,
        projection={"_id": 0},
    )
    if not res:
        raise HTTPException(404, "Task not found")
    return Task(**res)


@api_router.delete("/tasks/{task_id}")
async def delete_task(task_id: str, user_id: str = Depends(get_current_user_id)):
    r = await db.tasks.delete_one({"id": task_id, "user_id": user_id})
    if r.deleted_count == 0:
        raise HTTPException(404, "Task not found")
    return {"ok": True}


# ============ Goals ============

@api_router.post("/goals", response_model=Goal)
async def create_goal(payload: GoalCreate, user_id: str = Depends(get_current_user_id)):
    milestones = [Milestone(title=m) for m in payload.milestones]
    g = Goal(
        user_id=user_id,
        title=payload.title,
        description=payload.description,
        target_date=payload.target_date,
        milestones=milestones,
    )
    await db.goals.insert_one(g.model_dump())
    return g


@api_router.get("/goals", response_model=List[Goal])
async def list_goals(user_id: str = Depends(get_current_user_id)):
    docs = await db.goals.find({"user_id": user_id}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return [Goal(**d) for d in docs]


@api_router.patch("/goals/{goal_id}", response_model=Goal)
async def update_goal(goal_id: str, payload: GoalUpdate, user_id: str = Depends(get_current_user_id)):
    update = {}
    data = payload.model_dump()
    for k in ("title", "description", "target_date"):
        if data.get(k) is not None:
            update[k] = data[k]
    if data.get("milestones") is not None:
        update["milestones"] = [m if isinstance(m, dict) else m.model_dump() for m in data["milestones"]]
    if not update:
        raise HTTPException(400, "No fields to update")
    res = await db.goals.find_one_and_update(
        {"id": goal_id, "user_id": user_id},
        {"$set": update},
        return_document=True,
        projection={"_id": 0},
    )
    if not res:
        raise HTTPException(404, "Goal not found")
    return Goal(**res)


@api_router.delete("/goals/{goal_id}")
async def delete_goal(goal_id: str, user_id: str = Depends(get_current_user_id)):
    r = await db.goals.delete_one({"id": goal_id, "user_id": user_id})
    if r.deleted_count == 0:
        raise HTTPException(404, "Goal not found")
    return {"ok": True}


# ============ Diet & Supplements ============

@api_router.post("/diet/logs", response_model=DietLog)
async def create_diet_log(payload: DietLogCreate, user_id: str = Depends(get_current_user_id)):
    d = DietLog(user_id=user_id, **payload.model_dump())
    await db.diet_logs.insert_one(d.model_dump())
    return d


@api_router.get("/diet/logs", response_model=List[DietLog])
async def list_diet_logs(limit: int = 200, user_id: str = Depends(get_current_user_id)):
    limit = max(1, min(limit, MAX_LIST_LIMIT))
    docs = await db.diet_logs.find({"user_id": user_id}, {"_id": 0}).sort("created_at", -1).to_list(limit)
    return [DietLog(**d) for d in docs]


@api_router.delete("/diet/logs/{log_id}")
async def delete_diet_log(log_id: str, user_id: str = Depends(get_current_user_id)):
    r = await db.diet_logs.delete_one({"id": log_id, "user_id": user_id})
    if r.deleted_count == 0:
        raise HTTPException(404, "Log not found")
    return {"ok": True}


@api_router.post("/diet/recommend")
@limiter.limit("5/hour;30/day")
async def diet_recommend(request: Request, req: RecommendationRequest, user_id: str = Depends(get_current_user_id)):
    """Use Claude Sonnet 4.5 to generate personalized diet/supplement recommendations.

    Rate-limited per client IP to prevent LLM credit drain by abusive callers.
    """
    from emergentintegrations.llm.chat import LlmChat, UserMessage

    api_key = os.environ.get("EMERGENT_LLM_KEY")
    if not api_key:
        raise HTTPException(500, "LLM key not configured")

    # Enrich with actual log data — Claude should know what the user is already taking
    # so it can avoid duplicates and suggest complementary items.
    log_docs = await db.diet_logs.find(
        {"user_id": user_id}, {"_id": 0}
    ).sort("created_at", -1).to_list(30)
    logged_supplements = list({d["item"][:60] for d in log_docs if d.get("type") == "supplement"})
    logged_foods = list({d["item"][:60] for d in log_docs if d.get("type") == "food"})

    # Truncate every user-provided string to bound prompt tokens.
    def clip(items, cap=60):
        return [str(x)[:cap] for x in items]

    merged_supplements = list({*clip(req.current_supplements), *logged_supplements})[:25]

    safe = {
        "age": req.age,
        "gender": req.gender[:40],
        "goals": clip(req.goals),
        "dietary_restrictions": clip(req.dietary_restrictions),
        "current_supplements": merged_supplements,
        "recently_logged_foods": logged_foods[:15],
        "sleep_hours": req.sleep_hours,
        "activity_level": req.activity_level,
    }

    system = (
        "You are a licensed clinical nutritionist and cognitive-neuroscience researcher. "
        "Generate practical, evidence-informed brain-boosting recommendations. "
        "The user's `current_supplements` list contains BOTH what they typed and what "
        "they have logged in their intake tracker — do NOT re-recommend anything already "
        "in that list; instead suggest complementary items or improved dosages. "
        "The `recently_logged_foods` list shows dietary patterns — bias suggestions to "
        "fill gaps. "
        "Return STRICTLY valid JSON matching this schema (no markdown, no code fences): "
        '{"summary": str, "foods": [{"name": str, "reason": str, "serving": str}], '
        '"supplements": [{"name": str, "dosage": str, "reason": str, "timing": str}], '
        '"lifestyle_tips": [str], "warnings": [str]}. '
        "Include 5 foods, 4 supplements, 3-5 tips, and any warnings for stated restrictions."
    )
    prompt = json.dumps(safe)

    chat = LlmChat(
        api_key=api_key,
        session_id=f"diet-{uuid.uuid4()}",
        system_message=system,
    ).with_model("anthropic", "claude-sonnet-4-5-20250929")

    try:
        raw = await chat.send_message(UserMessage(text=prompt))
    except Exception:
        logger.exception("LLM failure on /diet/recommend")
        raise HTTPException(502, "Recommendation service temporarily unavailable")

    text = raw if isinstance(raw, str) else str(raw)
    # Strip potential code fences just in case
    text = text.strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:]
    text = text.strip()

    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        # As a fallback, wrap raw text
        data = {
            "summary": text[:400],
            "foods": [],
            "supplements": [],
            "lifestyle_tips": [],
            "warnings": ["Model returned non-JSON output; showing raw summary."],
        }

    # Persist last recommendation
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "request": req.model_dump(),
        "response": data,
        "created_at": now_iso(),
    }
    await db.diet_recs.insert_one(doc)
    return {"id": doc["id"], **data}


@api_router.get("/diet/recommend/latest")
async def latest_recommendation(user_id: str = Depends(get_current_user_id)):
    doc = await db.diet_recs.find_one(
        {"user_id": user_id}, {"_id": 0}, sort=[("created_at", -1)]
    )
    return doc or {}


# ============ Dashboard Stats ============

@api_router.get("/dashboard/stats")
async def dashboard_stats(days: int = 14, user_id: str = Depends(get_current_user_id)):
    days = max(7, min(days, 90))
    all_sessions = await db.sessions.find(
        {"user_id": user_id}, {"_id": 0}
    ).sort("created_at", 1).to_list(2000)

    total_sessions = len(all_sessions)
    total_score = sum(s.get("score", 0) for s in all_sessions)
    avg_accuracy = round(
        sum(s.get("accuracy", 0) for s in all_sessions) / total_sessions, 1
    ) if total_sessions else 0.0

    # Cognitive Score: weighted composite (0-100)
    by_module = {"memory": [], "attention": [], "problem_solving": [], "n_back": [], "dual_n_back": []}
    for s in all_sessions:
        if s["module"] in by_module:
            by_module[s["module"]].append(s.get("accuracy", 0))
    module_avgs = {k: (sum(v) / len(v) if v else 0) for k, v in by_module.items()}
    cognitive_score = round(sum(module_avgs.values()) / len(module_avgs), 1)

    # Streak (consecutive days with at least one session)
    session_days = sorted({s["created_at"][:10] for s in all_sessions}, reverse=True)
    streak = 0
    today = datetime.now(timezone.utc).date()
    for i, d in enumerate(session_days):
        expected = (today - timedelta(days=i)).isoformat()
        if d == expected:
            streak += 1
        else:
            break

    # Score trend last N days
    trend_map = {}
    for s in all_sessions:
        day = s["created_at"][:10]
        trend_map.setdefault(day, []).append(s.get("accuracy", 0))
    trend = []
    for i in range(days - 1, -1, -1):
        day = (today - timedelta(days=i)).isoformat()
        vals = trend_map.get(day, [])
        trend.append({
            "date": day,
            "avg_accuracy": round(sum(vals) / len(vals), 1) if vals else 0,
            "sessions": len(vals),
        })

    # Module completion (sessions per module)
    module_counts = [
        {"module": k, "sessions": len(v), "avg_accuracy": round(sum(v) / len(v), 1) if v else 0}
        for k, v in by_module.items()
    ]

    # Tasks completion today
    today_iso = today.isoformat()
    tasks_today = await db.tasks.count_documents({"user_id": user_id, "scheduled_date": today_iso})
    tasks_done_today = await db.tasks.count_documents({"user_id": user_id, "scheduled_date": today_iso, "completed": True})

    return {
        "cognitive_score": cognitive_score,
        "total_sessions": total_sessions,
        "total_score": total_score,
        "avg_accuracy": avg_accuracy,
        "streak_days": streak,
        "module_breakdown": module_counts,
        "trend": trend,
        "trend_14d": trend,  # backward-compat alias
        "trend_days": days,
        "tasks_today": tasks_today,
        "tasks_done_today": tasks_done_today,
        "impact": _calculate_impact(all_sessions, today),
    }


def _calculate_impact(all_sessions: list, today) -> dict:
    """Concrete real-world improvements for the Impact panel."""
    def week_slice(start_delta, end_delta):
        start = today - timedelta(days=start_delta)
        end = today - timedelta(days=end_delta)
        return [s for s in all_sessions if start.isoformat() <= s["created_at"][:10] < end.isoformat()]

    this_week = week_slice(7, 0)
    last_week = week_slice(14, 7)

    def avg_rt(sessions):
        rts = [s.get("meta", {}).get("avg_ms") for s in sessions if s.get("module") == "attention"]
        rts = [r for r in rts if isinstance(r, (int, float))]
        return sum(rts) / len(rts) if rts else None

    tw_rt = avg_rt(this_week)
    lw_rt = avg_rt(last_week)
    reaction_delta_ms = None
    if tw_rt is not None and lw_rt is not None:
        reaction_delta_ms = round(lw_rt - tw_rt, 1)  # positive = faster

    def avg_acc_by_module(sessions):
        buckets = {}
        for s in sessions:
            buckets.setdefault(s["module"], []).append(s.get("accuracy", 0))
        return {k: sum(v) / len(v) for k, v in buckets.items()}

    tw_by_mod = avg_acc_by_module(this_week)
    lw_by_mod = avg_acc_by_module(last_week)
    best_module = None
    best_delta = 0
    for mod, tw_avg in tw_by_mod.items():
        lw_avg = lw_by_mod.get(mod)
        if lw_avg is None:
            continue
        delta = tw_avg - lw_avg
        if delta > best_delta:
            best_delta = delta
            best_module = mod

    return {
        "reaction_delta_ms": reaction_delta_ms,
        "best_improving_module": best_module,
        "best_improving_delta_pct": round(best_delta, 1) if best_module else None,
        "this_week_sessions": len(this_week),
        "last_week_sessions": len(last_week),
    }


@api_router.get("/training/adaptive/{module}")
async def adaptive_difficulty(module: str, user_id: str = Depends(get_current_user_id)):
    """Suggest a next-difficulty `n` for n_back / dual_n_back based on recent accuracy."""
    if module not in ("n_back", "dual_n_back"):
        raise HTTPException(400, "Adaptive difficulty is only for n_back and dual_n_back")

    recent = await db.sessions.find(
        {"user_id": user_id, "module": module}, {"_id": 0}
    ).sort("created_at", -1).to_list(3)

    if len(recent) < 2:
        return {"suggested_n": 2, "reason": "Not enough sessions yet — starting at 2-back.", "based_on_sessions": len(recent)}

    accs = [s.get("accuracy", 0) for s in recent]
    avg = sum(accs) / len(accs)
    last_n = recent[0].get("meta", {}).get("n", 2)

    if avg >= 80:
        suggested = min(4, last_n + 1)
        reason = f"You're averaging {avg:.0f}% — level up to {suggested}-back."
    elif avg < 50:
        suggested = max(1, last_n - 1)
        reason = f"Recent accuracy {avg:.0f}% — dialing back to {suggested}-back to rebuild consistency."
    else:
        suggested = last_n
        reason = f"You're steady at {avg:.0f}% — hold at {suggested}-back."

    return {
        "suggested_n": suggested,
        "reason": reason,
        "based_on_sessions": len(recent),
        "recent_avg_accuracy": round(avg, 1),
    }


# ============ AI Performance Evaluation ============

@api_router.post("/dashboard/evaluate")
@limiter.limit("10/hour;40/day")
async def evaluate_performance(request: Request, user_id: str = Depends(get_current_user_id)):
    """Claude-powered performance evaluation with actionable optimization tips
    and suggested goals. Rate-limited to protect LLM credits.
    """
    from emergentintegrations.llm.chat import LlmChat, UserMessage

    api_key = os.environ.get("EMERGENT_LLM_KEY")
    if not api_key:
        raise HTTPException(500, "LLM key not configured")

    sessions = await db.sessions.find(
        {"user_id": user_id}, {"_id": 0}
    ).sort("created_at", -1).to_list(60)

    if len(sessions) < 3:
        return {
            "empty": True,
            "message": f"Log at least 3 training sessions to unlock personalized evaluation ({len(sessions)}/3 so far).",
            "sessions_logged": len(sessions),
        }

    # Aggregate compact stats to feed the LLM
    by_module = {"memory": [], "attention": [], "problem_solving": [], "n_back": [], "dual_n_back": []}
    for s in sessions:
        if s["module"] in by_module:
            by_module[s["module"]].append(s.get("accuracy", 0))
    module_summary = {
        k: {
            "sessions": len(v),
            "avg_accuracy": round(sum(v) / len(v), 1) if v else 0,
            "best": max(v) if v else 0,
            "worst": min(v) if v else 0,
        }
        for k, v in by_module.items()
    }
    payload = {
        "recent_sessions": [
            {
                "module": s["module"],
                "accuracy": s.get("accuracy", 0),
                "score": s.get("score", 0),
                "date": s.get("created_at", "")[:10],
            }
            for s in sessions[:30]
        ],
        "by_module": module_summary,
        "total_sessions": len(sessions),
    }

    system = (
        "You are a certified cognitive performance coach analyzing brain-training data. "
        "Assess the user's strengths, weaknesses, and give concrete, evidence-informed "
        "optimizations plus SMART goal suggestions. Modules: memory (card matching), "
        "attention (reaction time), problem_solving (arithmetic), n_back (working memory), "
        "dual_n_back (Jaeggi-style dual n-back — position + audio letter). "
        "Return STRICTLY valid JSON, no markdown, no code fences, matching this schema: "
        '{"grade": "A+"|"A"|"B"|"C"|"D", '
        '"overall_assessment": str, '
        '"strengths": [{"module": str, "note": str}], '
        '"weaknesses": [{"module": str, "note": str}], '
        '"optimizations": [{"tip": str, "impact": "high"|"medium"|"low"}], '
        '"suggested_goals": [{"title": str, "why": str, "milestones": [str]}]}. '
        "Include 2-3 strengths, 2-3 weaknesses, 4-6 optimizations, and 3 suggested goals "
        "each with 3 concrete milestones. Grade reflects composite performance."
    )

    chat = LlmChat(
        api_key=api_key,
        session_id=f"eval-{uuid.uuid4()}",
        system_message=system,
    ).with_model("anthropic", "claude-sonnet-4-5-20250929")

    try:
        raw = await chat.send_message(UserMessage(text=json.dumps(payload)))
    except Exception:
        logger.exception("LLM failure on /dashboard/evaluate")
        raise HTTPException(502, "Evaluation service temporarily unavailable")

    text = raw if isinstance(raw, str) else str(raw)
    text = text.strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:]
    text = text.strip()

    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        data = {
            "grade": "B",
            "overall_assessment": text[:400],
            "strengths": [],
            "weaknesses": [],
            "optimizations": [],
            "suggested_goals": [],
        }

    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "payload": payload,
        "response": data,
        "created_at": now_iso(),
    }
    await db.evaluations.insert_one(doc)
    return {"id": doc["id"], **data}


@api_router.get("/dashboard/evaluate/latest")
async def latest_evaluation(user_id: str = Depends(get_current_user_id)):
    doc = await db.evaluations.find_one(
        {"user_id": user_id}, {"_id": 0}, sort=[("created_at", -1)]
    )
    return doc or {}


@api_router.get("/")
async def root():
    return {"service": "NeuroBoost", "status": "ok"}


# ============ Auth ============

@api_router.post("/auth/session")
async def create_session_from_google(request: Request, response: Response):
    """Exchange an Emergent session_id (from OAuth redirect) for a durable session token."""
    session_id = request.headers.get("x-session-id")
    if not session_id:
        raise HTTPException(400, "Missing X-Session-ID header")

    async with httpx.AsyncClient(timeout=15) as client:
        try:
            r = await client.get(
                EMERGENT_AUTH_URL,
                headers={"X-Session-ID": session_id},
            )
            r.raise_for_status()
        except Exception:
            logger.exception("Emergent auth exchange failed")
            raise HTTPException(401, "Invalid or expired session_id")
        data = r.json()

    email = data.get("email")
    if not email:
        raise HTTPException(502, "Emergent auth returned no email")

    existing = await db.users.find_one({"email": email}, {"_id": 0})
    if existing:
        user_id = existing["user_id"]
        await db.users.update_one(
            {"user_id": user_id},
            {"$set": {"name": data.get("name", existing.get("name", "")),
                       "picture": data.get("picture", existing.get("picture"))}},
        )
    else:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        await db.users.insert_one({
            "user_id": user_id,
            "email": email,
            "name": data.get("name", ""),
            "picture": data.get("picture"),
            "created_at": datetime.now(timezone.utc).isoformat(),
        })

    session_token = data.get("session_token") or f"tok_{uuid.uuid4().hex}"
    expires_at = datetime.now(timezone.utc) + timedelta(days=SESSION_TTL_DAYS)
    await db.user_sessions.insert_one({
        "user_id": user_id,
        "session_token": session_token,
        "expires_at": expires_at,
        "created_at": datetime.now(timezone.utc),
    })

    response.set_cookie(
        key="session_token",
        value=session_token,
        httponly=True,
        secure=True,
        samesite="none",
        path="/",
        max_age=SESSION_TTL_DAYS * 24 * 60 * 60,
    )

    return {
        "user_id": user_id,
        "email": email,
        "name": data.get("name", ""),
        "picture": data.get("picture"),
        "session_token": session_token,
    }


@api_router.get("/auth/me")
async def whoami(user_id: str = Depends(require_user_id)):
    doc = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "User not found")
    return doc


@api_router.post("/auth/logout")
async def logout(request: Request, response: Response):
    token = request.cookies.get("session_token")
    if not token:
        auth = request.headers.get("authorization", "")
        if auth.lower().startswith("bearer "):
            token = auth[7:].strip()
    if token:
        await db.user_sessions.delete_one({"session_token": token})
    response.delete_cookie("session_token", path="/", samesite="none", secure=True)
    return {"ok": True}


@api_router.get("/health/rate-limit")
async def rate_limit_health():
    """Report which storage backend the rate-limiter is using.

    Useful post-deploy to confirm REDIS_URL wiring. Password is never leaked —
    only the storage-class name and a boolean 'redis_configured' flag.
    """
    storage = getattr(limiter, "_storage", None) or getattr(limiter, "storage", None)
    backend_class = type(storage).__name__ if storage is not None else "unknown"
    is_redis = "redis" in backend_class.lower()
    redis_configured = bool(os.environ.get("REDIS_URL"))

    reachable = None
    detail = None
    if is_redis:
        try:
            check = getattr(storage, "check", None)
            reachable = bool(check()) if callable(check) else True
        except Exception as e:
            reachable = False
            detail = str(e)[:120]

    return {
        "backend": "redis" if is_redis else "memory",
        "backend_class": backend_class,
        "redis_configured": redis_configured,
        "reachable": reachable,
        "detail": detail,
    }


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
