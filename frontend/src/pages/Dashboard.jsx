import { useCallback, useEffect, useState } from "react";
import { api, MODULES } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
    LineChart,
    Line,
    XAxis,
    YAxis,
    Tooltip,
    ResponsiveContainer,
    CartesianGrid,
    BarChart,
    Bar,
} from "recharts";
import { Flame, TrendingUp, Target, Activity, Sparkles, Loader2, ThumbsUp, AlertTriangle, Lightbulb, PlusCircle, Share2 } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import ImpactPanel from "@/components/ImpactPanel";
import ScoreCard from "@/components/ScoreCard";

const CHART_HEIGHT = 280;
const AXIS_TICK = { fontSize: 11 };
const ACCURACY_DOMAIN = [0, 100];
const TREND_DOT = { r: 3 };
const TREND_ACTIVE_DOT = { r: 5 };
const BAR_RADIUS = [6, 6, 0, 0];
const TOOLTIP_STYLE = {
    background: "hsl(var(--card))",
    border: "1px solid hsl(var(--border))",
    borderRadius: 8,
    fontSize: 12,
};
const IMPACT_STYLES = {
    high: "bg-primary text-primary-foreground",
    medium: "bg-accent text-accent-foreground",
    low: "bg-secondary text-secondary-foreground",
};

const AXIS_STROKE = "hsl(var(--muted-foreground))";
const GRID_STROKE = "hsl(var(--border))";

const StatCard = ({ label, value, sub, icon: Icon, tone = "primary", testId }) => (
    <div
        data-testid={testId}
        className="flat-card p-6 flex flex-col justify-between min-h-[140px]"
    >
        <div className="flex items-start justify-between">
            <span className="label-caps">{label}</span>
            <div
                className={`w-8 h-8 grid place-items-center rounded-md ${
                    tone === "primary"
                        ? "bg-primary/10 text-primary"
                        : "bg-accent/20 text-accent-foreground"
                }`}
            >
                <Icon className="w-4 h-4" aria-hidden="true" />
            </div>
        </div>
        <div>
            <div className="font-display text-4xl font-light tracking-tight">
                {value}
            </div>
            {sub && (
                <div className="text-xs text-muted-foreground mt-1">{sub}</div>
            )}
        </div>
    </div>
);

export default function Dashboard() {
    const [stats, setStats] = useState(null);
    const [sessions, setSessions] = useState([]);
    const [loadError, setLoadError] = useState(null);
    const [range, setRange] = useState(14);
    const [evaluation, setEvaluation] = useState(null);
    const [evalLoading, setEvalLoading] = useState(false);
    const [typedText, setTypedText] = useState("");
    const [revealSections, setRevealSections] = useState(false);
    const [showScoreCard, setShowScoreCard] = useState(false);
    const navigate = useNavigate();

    const load = useCallback(async () => {
        try {
            setLoadError(null);
            const [s, sess, latestEval] = await Promise.all([
                api.get(`/dashboard/stats?days=${range}`).then((r) => r.data),
                api.get("/sessions?limit=10").then((r) => r.data),
                api
                    .get("/dashboard/evaluate/latest")
                    .then((r) => r.data)
                    .catch(() => null),
            ]);
            setStats(s);
            setSessions(sess);
            if (latestEval && latestEval.response) {
                setEvaluation(latestEval.response);
            }
        } catch (e) {
            setLoadError(e?.message || "Failed to load dashboard");
        }
    }, [range]);

    useEffect(() => {
        load();
    }, [load]);

    const streamText = useCallback((full) => {
        setTypedText("");
        setRevealSections(false);
        let i = 0;
        const totalLen = full.length;
        const chunk = Math.max(1, Math.floor(totalLen / 120));
        const interval = setInterval(() => {
            i = Math.min(totalLen, i + chunk);
            setTypedText(full.slice(0, i));
            if (i >= totalLen) {
                clearInterval(interval);
                setTimeout(() => setRevealSections(true), 200);
            }
        }, 24);
        return () => clearInterval(interval);
    }, []);

    const runEvaluation = async () => {
        setEvalLoading(true);
        try {
            const r = await api.post("/dashboard/evaluate");
            if (r.data?.empty) {
                toast.info(r.data.message);
                setEvaluation(null);
            } else {
                setEvaluation(r.data);
                streamText(r.data.overall_assessment || "");
                toast.success("Performance evaluation ready");
            }
        } catch (e) {
            if (e?.response?.status === 429) {
                toast.error("Rate limit reached. Try again in an hour.");
            } else {
                toast.error("Evaluation failed. Try again later.");
            }
        } finally {
            setEvalLoading(false);
        }
    };

    // If we hydrated from latest evaluation on mount, show it without typing animation
    useEffect(() => {
        if (evaluation && !evalLoading && typedText === "" && !revealSections) {
            setTypedText(evaluation.overall_assessment || "");
            setRevealSections(true);
        }
    }, [evaluation, evalLoading, typedText, revealSections]);

    const addSuggestedGoal = async (goal) => {
        try {
            await api.post("/goals", {
                title: goal.title,
                description: goal.why,
                milestones: goal.milestones,
            });
            toast.success(`Goal "${goal.title}" added to planner`);
        } catch (e) {
            toast.error("Could not add goal");
        }
    };

    if (loadError) {
        return (
            <div
                data-testid="dashboard-error"
                className="max-w-md space-y-3"
            >
                <div className="label-caps text-destructive">error</div>
                <p className="text-base">Could not load your dashboard.</p>
                <p className="text-sm text-muted-foreground">{loadError}</p>
                <button
                    data-testid="dashboard-retry"
                    onClick={load}
                    className="mt-2 inline-flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-md text-sm font-medium hover:bg-primary/90 transition-colors"
                >
                    Retry
                </button>
            </div>
        );
    }

    if (!stats) {
        return (
            <div data-testid="dashboard-loading" className="text-muted-foreground">
                Loading your cognitive lab…
            </div>
        );
    }

    return (
        <div data-testid="dashboard-page" className="space-y-10">
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
                <div>
                    <div className="label-caps mb-2">overview</div>
                    <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-light tracking-tight">
                        Your cognitive lab.
                    </h1>
                    <p className="text-muted-foreground mt-3 max-w-xl">
                        Track training, plan interventions, and see how your
                        brain responds day by day.
                    </p>
                </div>
                <Link
                    to="/training"
                    data-testid="cta-start-training"
                    className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-5 py-3 rounded-md text-sm font-medium hover:bg-primary/90 transition-colors self-start"
                >
                    Start a session
                    <Activity className="w-4 h-4" />
                </Link>
            </div>

            <div className="flex justify-end -mt-4">
                <Button
                    data-testid="open-scorecard"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowScoreCard(true)}
                >
                    <Share2 className="w-4 h-4 mr-2" />
                    Share score card
                </Button>
            </div>

            <div className="nb-grid">
                <StatCard
                    label="cognitive score"
                    value={stats.cognitive_score}
                    sub="composite / 100"
                    icon={TrendingUp}
                    testId="stat-cognitive-score"
                />
                <StatCard
                    label="current streak"
                    value={`${stats.streak_days}d`}
                    sub="consecutive training days"
                    icon={Flame}
                    tone="accent"
                    testId="stat-streak"
                />
                <StatCard
                    label="sessions"
                    value={stats.total_sessions}
                    sub={`avg accuracy ${stats.avg_accuracy}%`}
                    icon={Activity}
                    testId="stat-sessions"
                />
                <StatCard
                    label="today's plan"
                    value={`${stats.tasks_done_today}/${stats.tasks_today}`}
                    sub="tasks completed"
                    icon={Target}
                    tone="accent"
                    testId="stat-tasks-today"
                />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card
                    data-testid="chart-trend"
                    className="p-6 lg:col-span-2 border-border"
                >
                    <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
                        <div>
                            <div className="label-caps">accuracy trend</div>
                            <h3 className="font-display text-xl font-medium mt-1">
                                Last {range} days
                            </h3>
                        </div>
                        <div className="flex items-center gap-2">
                            <div
                                data-testid="range-selector"
                                className="inline-flex bg-muted rounded-md p-0.5"
                            >
                                {[7, 14, 30].map((d) => (
                                    <button
                                        key={d}
                                        data-testid={`range-${d}d`}
                                        onClick={() => setRange(d)}
                                        className={[
                                            "px-3 py-1 text-xs font-medium rounded transition-colors",
                                            range === d
                                                ? "bg-background text-foreground shadow-sm"
                                                : "text-muted-foreground hover:text-foreground",
                                        ].join(" ")}
                                    >
                                        {d}d
                                    </button>
                                ))}
                            </div>
                            <Badge variant="outline" data-testid="badge-avg-accuracy">
                                {stats.avg_accuracy}% avg
                            </Badge>
                        </div>
                    </div>
                    <div style={{ width: "100%", height: CHART_HEIGHT }}>
                        <ResponsiveContainer>
                            <LineChart data={stats.trend || stats.trend_14d}>
                                <CartesianGrid
                                    stroke={GRID_STROKE}
                                    strokeDasharray="3 3"
                                    vertical={false}
                                />
                                <XAxis
                                    dataKey="date"
                                    tickFormatter={(d) => d.slice(5)}
                                    tick={AXIS_TICK}
                                    stroke={AXIS_STROKE}
                                />
                                <YAxis
                                    domain={ACCURACY_DOMAIN}
                                    tick={AXIS_TICK}
                                    stroke={AXIS_STROKE}
                                />
                                <Tooltip contentStyle={TOOLTIP_STYLE} />
                                <Line
                                    type="monotone"
                                    dataKey="avg_accuracy"
                                    stroke="hsl(var(--chart-1))"
                                    strokeWidth={2.5}
                                    dot={TREND_DOT}
                                    activeDot={TREND_ACTIVE_DOT}
                                />
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                </Card>

                <Card data-testid="chart-modules" className="p-6 border-border">
                    <div className="label-caps">module breakdown</div>
                    <h3 className="font-display text-xl font-medium mt-1 mb-4">
                        Sessions by module
                    </h3>
                    <div style={{ width: "100%", height: CHART_HEIGHT }}>
                        <ResponsiveContainer>
                            <BarChart data={stats.module_breakdown}>
                                <CartesianGrid
                                    stroke={GRID_STROKE}
                                    strokeDasharray="3 3"
                                    vertical={false}
                                />
                                <XAxis
                                    dataKey="module"
                                    tickFormatter={(m) =>
                                        MODULES[m]?.label ?? m
                                    }
                                    tick={AXIS_TICK}
                                    stroke={AXIS_STROKE}
                                />
                                <YAxis
                                    tick={AXIS_TICK}
                                    stroke={AXIS_STROKE}
                                    allowDecimals={false}
                                />
                                <Tooltip contentStyle={TOOLTIP_STYLE} />
                                <Bar
                                    dataKey="sessions"
                                    fill="hsl(var(--chart-3))"
                                    radius={BAR_RADIUS}
                                />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </Card>
            </div>

            <ImpactPanel stats={stats} />

            <Card
                data-testid="ai-coach"
                className="p-6 border-border bg-gradient-to-br from-card to-accent/10"
            >
                <div className="flex items-start justify-between flex-wrap gap-4 mb-6">
                    <div className="flex items-start gap-4">
                        <div className="w-11 h-11 rounded-lg bg-primary text-primary-foreground grid place-items-center shrink-0">
                            <Sparkles className="w-5 h-5" aria-hidden="true" />
                        </div>
                        <div>
                            <div className="label-caps">ai performance coach</div>
                            <h3 className="font-display text-2xl font-medium mt-1">
                                Evaluate and optimize.
                            </h3>
                            <p className="text-sm text-muted-foreground mt-1 max-w-xl">
                                Claude analyzes your session history and returns a
                                grade, strengths, weaknesses, and personalized
                                goals to help you level up.
                            </p>
                        </div>
                    </div>
                    <Button
                        data-testid="ai-evaluate-btn"
                        onClick={runEvaluation}
                        disabled={evalLoading}
                        className="min-w-[180px]"
                    >
                        {evalLoading ? (
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        ) : (
                            <Sparkles className="w-4 h-4 mr-2" />
                        )}
                        {evalLoading
                            ? "Analyzing…"
                            : evaluation
                              ? "Re-evaluate"
                              : "Evaluate my performance"}
                    </Button>
                </div>

                {!evaluation ? (
                    <div
                        data-testid="ai-coach-empty"
                        className="text-sm text-muted-foreground border border-dashed border-border rounded-md p-6 text-center"
                    >
                        Complete at least 3 training sessions, then tap
                        Evaluate to generate a personalized report.
                    </div>
                ) : (
                    <div data-testid="ai-coach-result" className="space-y-6">
                        <div className="flex items-center gap-4 flex-wrap">
                            <div
                                data-testid="ai-grade"
                                className="w-20 h-20 rounded-lg bg-primary text-primary-foreground grid place-items-center font-display text-4xl font-light"
                            >
                                {evaluation.grade || "B"}
                            </div>
                            <div className="flex-1 min-w-[240px]">
                                <div className="label-caps">assessment</div>
                                <p
                                    data-testid="ai-assessment-text"
                                    className="mt-1 text-base leading-relaxed"
                                >
                                    {typedText}
                                    {typedText.length < (evaluation.overall_assessment || "").length && (
                                        <span className="inline-block w-1 h-4 bg-primary ml-0.5 animate-pulse align-middle" />
                                    )}
                                </p>
                            </div>
                        </div>

                        <div
                            className={`grid grid-cols-1 md:grid-cols-2 gap-6 transition-all duration-500 ${revealSections ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2 pointer-events-none"}`}
                        >
                            {evaluation.strengths?.length > 0 && (
                                <div data-testid="ai-strengths">
                                    <div className="flex items-center gap-2 mb-3">
                                        <ThumbsUp className="w-4 h-4 text-accent-foreground" />
                                        <div className="label-caps">strengths</div>
                                    </div>
                                    <ul className="space-y-2 text-sm">
                                        {evaluation.strengths.map((s) => (
                                            <li key={s.module + s.note} className="flex gap-2">
                                                <Badge variant="secondary" className="shrink-0">
                                                    {s.module}
                                                </Badge>
                                                <span>{s.note}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            {evaluation.weaknesses?.length > 0 && (
                                <div data-testid="ai-weaknesses">
                                    <div className="flex items-center gap-2 mb-3">
                                        <AlertTriangle className="w-4 h-4 text-primary" />
                                        <div className="label-caps">focus areas</div>
                                    </div>
                                    <ul className="space-y-2 text-sm">
                                        {evaluation.weaknesses.map((w) => (
                                            <li key={w.module + w.note} className="flex gap-2">
                                                <Badge variant="outline" className="shrink-0">
                                                    {w.module}
                                                </Badge>
                                                <span>{w.note}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>

                        {evaluation.optimizations?.length > 0 && (
                            <div
                                data-testid="ai-optimizations"
                                className={`transition-all duration-500 delay-200 ${revealSections ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2 pointer-events-none"}`}
                            >
                                <div className="flex items-center gap-2 mb-3">
                                    <Lightbulb className="w-4 h-4 text-primary" />
                                    <div className="label-caps">
                                        how to optimize
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                    {evaluation.optimizations.map((o) => (
                                        <div
                                            key={o.tip}
                                            className="flex items-start gap-3 p-3 rounded-md bg-background/50 border border-border"
                                        >
                                            <Badge
                                                className={
                                                    IMPACT_STYLES[o.impact] ??
                                                    IMPACT_STYLES.low
                                                }
                                            >
                                                {o.impact}
                                            </Badge>
                                            <span className="text-sm">
                                                {o.tip}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {evaluation.suggested_goals?.length > 0 && (
                            <div
                                data-testid="ai-suggested-goals"
                                className={`transition-all duration-500 delay-400 ${revealSections ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2 pointer-events-none"}`}
                            >
                                <div className="flex items-center gap-2 mb-3">
                                    <Target className="w-4 h-4 text-primary" />
                                    <div className="label-caps">
                                        suggested goals
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                    {evaluation.suggested_goals.map(
                                        (g, idx) => (
                                            <div
                                                key={g.title}
                                                data-testid={`suggested-goal-${idx}`}
                                                className="flex flex-col justify-between p-4 rounded-md bg-background border border-border hover:border-primary/40 transition-colors"
                                            >
                                                <div>
                                                    <h4 className="font-display text-base font-medium leading-tight">
                                                        {g.title}
                                                    </h4>
                                                    <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
                                                        {g.why}
                                                    </p>
                                                    <ul className="mt-3 space-y-1 text-xs">
                                                        {g.milestones?.map(
                                                            (m) => (
                                                                <li
                                                                    key={m}
                                                                    className="flex gap-1"
                                                                >
                                                                    <span className="text-primary">
                                                                        ·
                                                                    </span>
                                                                    <span>
                                                                        {m}
                                                                    </span>
                                                                </li>
                                                            ),
                                                        )}
                                                    </ul>
                                                </div>
                                                <div className="flex gap-2 mt-4">
                                                    <Button
                                                        data-testid={`add-goal-${idx}`}
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() =>
                                                            addSuggestedGoal(g)
                                                        }
                                                        className="flex-1"
                                                    >
                                                        <PlusCircle className="w-3 h-3 mr-1" />
                                                        Add
                                                    </Button>
                                                    <Button
                                                        data-testid={`view-planner-${idx}`}
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() =>
                                                            navigate("/planner")
                                                        }
                                                    >
                                                        Plan
                                                    </Button>
                                                </div>
                                            </div>
                                        ),
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </Card>

            <Card data-testid="session-history" className="p-6 border-border">
                <div className="flex items-center justify-between mb-4">
                    <div>
                        <div className="label-caps">history</div>
                        <h3 className="font-display text-xl font-medium mt-1">
                            Recent sessions
                        </h3>
                    </div>
                    <Link
                        to="/training"
                        data-testid="link-run-more"
                        className="text-sm text-primary hover:underline"
                    >
                        Run more →
                    </Link>
                </div>
                {sessions.length === 0 ? (
                    <p
                        data-testid="empty-sessions"
                        className="text-sm text-muted-foreground py-6"
                    >
                        No sessions yet. Start a training module to populate
                        your dashboard.
                    </p>
                ) : (
                    <div className="divide-y divide-border">
                        {sessions.map((s) => (
                            <div
                                key={s.id}
                                data-testid={`session-row-${s.id}`}
                                className="flex items-center justify-between py-3 text-sm"
                            >
                                <div className="flex items-center gap-3">
                                    <span
                                        className="w-2 h-2 rounded-full"
                                        style={{
                                            background:
                                                MODULES[s.module]?.color ??
                                                "hsl(var(--muted))",
                                        }}
                                    />
                                    <span className="font-medium">
                                        {MODULES[s.module]?.label ?? s.module}
                                    </span>
                                    <span className="text-muted-foreground">
                                        {new Date(
                                            s.created_at,
                                        ).toLocaleString()}
                                    </span>
                                </div>
                                <div className="flex items-center gap-6 text-muted-foreground">
                                    <span>
                                        score{" "}
                                        <span className="text-foreground font-medium">
                                            {s.score}
                                        </span>
                                    </span>
                                    <span>
                                        accuracy{" "}
                                        <span className="text-foreground font-medium">
                                            {s.accuracy}%
                                        </span>
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </Card>

            {showScoreCard && (
                <ScoreCard
                    stats={stats}
                    evaluation={evaluation}
                    onClose={() => setShowScoreCard(false)}
                />
            )}
        </div>
    );
}
