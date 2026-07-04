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
import { Flame, TrendingUp, Target, Activity } from "lucide-react";
import { Link } from "react-router-dom";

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

    const load = useCallback(async () => {
        try {
            setLoadError(null);
            const [s, sess] = await Promise.all([
                api.get("/dashboard/stats").then((r) => r.data),
                api.get("/sessions?limit=10").then((r) => r.data),
            ]);
            setStats(s);
            setSessions(sess);
        } catch (e) {
            setLoadError(e?.message || "Failed to load dashboard");
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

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
                    <div className="flex items-center justify-between mb-4">
                        <div>
                            <div className="label-caps">accuracy trend</div>
                            <h3 className="font-display text-xl font-medium mt-1">
                                Last 14 days
                            </h3>
                        </div>
                        <Badge variant="outline" data-testid="badge-avg-accuracy">
                            {stats.avg_accuracy}% avg
                        </Badge>
                    </div>
                    <div style={{ width: "100%", height: CHART_HEIGHT }}>
                        <ResponsiveContainer>
                            <LineChart data={stats.trend_14d}>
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
        </div>
    );
}
