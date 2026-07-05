import { Card } from "@/components/ui/card";
import { Zap, TrendingUp, Flame, Trophy } from "lucide-react";
import { MODULES } from "@/lib/api";

// Concrete real-world framings for otherwise-abstract metrics.
function reactionFraming(deltaMs) {
    if (deltaMs === null || deltaMs === undefined) return null;
    if (deltaMs === 0) return null;
    const faster = deltaMs > 0;
    const abs = Math.abs(deltaMs);
    // Braking distance at 100 km/h: ~28 m/s → deltaMs * 0.028 = meters
    const meters = (abs * 0.028).toFixed(2);
    return {
        headline: `You reacted ${abs}ms ${faster ? "faster" : "slower"} this week`,
        subline: `That's ${faster ? "≈" : "+"} ${meters}m ${faster ? "shorter" : "longer"} braking distance at highway speed.`,
        positive: faster,
    };
}

function streakFraming(days) {
    if (days <= 0) return null;
    if (days === 1) return { headline: "Day 1 on the ladder", subline: "Neuroplasticity is dose-dependent — consistency beats intensity." };
    if (days < 7) return { headline: `${days}-day streak`, subline: "Reinforcement is working. Habit loops fire faster after 5 consecutive days." };
    return { headline: `${days}-day streak`, subline: "You're past the habituation curve — retention should climb sharply from here." };
}

function scoreFraming(score) {
    if (!score) return null;
    if (score >= 85) return { headline: "Elite range", subline: "Composite ≥85 puts you in the top decile among users training this consistently." };
    if (score >= 70) return { headline: "Strong performer", subline: "Above the ~65 threshold associated with sustained working-memory gains." };
    if (score >= 50) return { headline: "Building momentum", subline: "Focus on your weakest module — that's where growth compounds fastest." };
    return { headline: "Foundation phase", subline: "Two more sessions per module in the next 3 days should push you above 50." };
}

const Item = ({ icon: Icon, tone, headline, subline, testId }) => (
    <div
        data-testid={testId}
        className="flex items-start gap-4 p-4 rounded-md bg-background border border-border"
    >
        <div
            className={`w-10 h-10 shrink-0 rounded-md grid place-items-center ${
                tone === "positive"
                    ? "bg-accent/40 text-accent-foreground"
                    : tone === "primary"
                      ? "bg-primary/15 text-primary"
                      : "bg-muted text-muted-foreground"
            }`}
        >
            <Icon className="w-4 h-4" aria-hidden="true" />
        </div>
        <div>
            <div className="font-display text-base font-medium">{headline}</div>
            <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                {subline}
            </p>
        </div>
    </div>
);

export default function ImpactPanel({ stats }) {
    if (!stats) return null;
    const impact = stats.impact || {};
    const rxn = reactionFraming(impact.reaction_delta_ms);
    const streak = streakFraming(stats.streak_days);
    const score = scoreFraming(stats.cognitive_score);
    const bestMod = impact.best_improving_module
        ? {
              headline: `${MODULES[impact.best_improving_module]?.label || impact.best_improving_module} is your fastest-growing module`,
              subline: `+${impact.best_improving_delta_pct}% accuracy vs last week. Double down here for compounding gains.`,
          }
        : null;

    const items = [
        rxn && { ...rxn, icon: Zap, tone: rxn.positive ? "positive" : "primary", testId: "impact-reaction" },
        bestMod && { ...bestMod, icon: TrendingUp, tone: "positive", testId: "impact-best-module" },
        streak && { ...streak, icon: Flame, tone: "primary", testId: "impact-streak" },
        score && { ...score, icon: Trophy, tone: "primary", testId: "impact-score" },
    ].filter(Boolean);

    if (items.length === 0) return null;

    return (
        <Card
            data-testid="impact-panel"
            className="p-6 border-border"
        >
            <div className="label-caps mb-1">real-world impact</div>
            <h3 className="font-display text-xl font-medium mb-4">
                What your progress actually means
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {items.map((it) => (
                    <Item
                        key={it.testId}
                        icon={it.icon}
                        tone={it.tone}
                        headline={it.headline}
                        subline={it.subline}
                        testId={it.testId}
                    />
                ))}
            </div>
        </Card>
    );
}
