import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Sparkles, ChevronRight } from "lucide-react";

const STORAGE_KEY = "neuroboost.baseline.v1";

// Micro-tests: 3 quick trials per module, ~90s total.
const STEPS = [
    { module: "memory", label: "Memory snapshot", description: "Match 4 pairs. Tap to reveal.", ui: "memory-mini" },
    { module: "attention", label: "Reaction pulse", description: "Tap the moment it turns green.", ui: "reaction-mini" },
    { module: "problem_solving", label: "Quick math", description: "3 problems. Type & submit.", ui: "puzzle-mini" },
    { module: "n_back", label: "Working memory", description: "6 trials of 1-back. Space to signal a match.", ui: "nback-mini" },
];

function shuffle(a) {
    const arr = [...a];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function MemoryMini({ onDone }) {
    const [deck, setDeck] = useState(() =>
        shuffle(["A", "B", "C", "D", "A", "B", "C", "D"]).map((v, i) => ({ id: i, v, matched: false })),
    );
    const [flipped, setFlipped] = useState([]);
    const [moves, setMoves] = useState(0);
    const [start] = useState(Date.now());

    useEffect(() => {
        if (flipped.length !== 2) return;
        const [a, b] = flipped;
        if (deck[a].v === deck[b].v) {
            setDeck((d) => d.map((c, i) => (i === a || i === b ? { ...c, matched: true } : c)));
            setFlipped([]);
        } else {
            const t = setTimeout(() => setFlipped([]), 500);
            return () => clearTimeout(t);
        }
    }, [flipped, deck]);

    useEffect(() => {
        if (deck.every((c) => c.matched)) {
            const dur = Math.round((Date.now() - start) / 1000);
            const acc = Math.min(100, Math.round((4 / Math.max(moves, 4)) * 100));
            onDone({ score: Math.max(0, 400 - dur * 5), accuracy: acc, duration: dur, moves });
        }
    }, [deck, moves, onDone, start]);

    return (
        <div className="grid grid-cols-4 gap-2 max-w-xs mx-auto">
            {deck.map((c, i) => {
                const open = flipped.includes(i) || c.matched;
                return (
                    <button
                        key={c.id}
                        data-testid={`baseline-memory-${i}`}
                        onClick={() => {
                            if (open || flipped.length === 2) return;
                            if (flipped.length === 0) setMoves((m) => m + 1);
                            setFlipped((f) => [...f, i]);
                        }}
                        className={`aspect-square rounded-md border-2 font-display text-xl ${open ? "bg-accent/40 border-accent" : "bg-secondary border-foreground/20 text-transparent"}`}
                    >
                        {c.v}
                    </button>
                );
            })}
        </div>
    );
}

function ReactionMini({ onDone }) {
    const [phase, setPhase] = useState("idle");
    const [round, setRound] = useState(0);
    const [times, setTimes] = useState([]);
    const [showAt, setShowAt] = useState(0);

    const startRound = useCallback(() => {
        setPhase("waiting");
        const t = setTimeout(() => {
            setShowAt(performance.now());
            setPhase("ready");
        }, 800 + Math.random() * 1400);
        return () => clearTimeout(t);
    }, []);

    const click = () => {
        if (phase === "idle") return startRound();
        if (phase === "waiting") {
            setPhase("early");
            return;
        }
        if (phase === "early") return startRound();
        if (phase === "ready") {
            const rt = Math.round(performance.now() - showAt);
            const next = [...times, rt];
            setTimes(next);
            if (round + 1 >= 3) {
                const avg = Math.round(next.reduce((s, t) => s + t, 0) / next.length);
                const acc = Math.max(0, Math.min(100, Math.round(((600 - avg) / 350) * 100)));
                onDone({ score: Math.max(0, 900 - avg * 2), accuracy: acc, duration: Math.round(next.reduce((s, t) => s + t, 0) / 1000), avg_ms: avg });
            } else {
                setRound((r) => r + 1);
                startRound();
            }
        }
    };

    const cls =
        phase === "ready"
            ? "bg-accent text-accent-foreground"
            : phase === "waiting"
              ? "bg-primary/90 text-primary-foreground"
              : phase === "early"
                ? "bg-destructive text-destructive-foreground"
                : "bg-muted";
    const label =
        phase === "idle"
            ? "Tap to begin"
            : phase === "waiting"
              ? "Wait for green…"
              : phase === "ready"
                ? "Tap now!"
                : "Too soon. Tap to retry.";

    return (
        <button
            data-testid="baseline-reaction-surface"
            onClick={click}
            className={`w-full min-h-[180px] rounded-lg border border-border font-display text-2xl ${cls}`}
        >
            {label} · {round + 1}/3
        </button>
    );
}

function PuzzleMini({ onDone }) {
    const [problems] = useState(() =>
        [1, 2, 3].map(() => {
            const a = 2 + Math.floor(Math.random() * 12);
            const b = 2 + Math.floor(Math.random() * 8);
            const op = ["+", "-", "×"][Math.floor(Math.random() * 3)];
            const ans = op === "+" ? a + b : op === "-" ? a - b : a * b;
            return { text: `${a} ${op} ${b}`, ans };
        }),
    );
    const [idx, setIdx] = useState(0);
    const [val, setVal] = useState("");
    const [correct, setCorrect] = useState(0);
    const [start] = useState(Date.now());

    const submit = (e) => {
        e.preventDefault();
        const ok = parseInt(val, 10) === problems[idx].ans;
        if (ok) setCorrect((c) => c + 1);
        setVal("");
        const next = idx + 1;
        if (next >= 3) {
            const dur = Math.round((Date.now() - start) / 1000);
            const acc = Math.round(((correct + (ok ? 1 : 0)) / 3) * 100);
            onDone({ score: Math.max(0, (correct + (ok ? 1 : 0)) * 60 - dur * 2), accuracy: acc, duration: dur });
        } else {
            setIdx(next);
        }
    };

    return (
        <form
            onSubmit={submit}
            data-testid="baseline-puzzle-form"
            className="flex flex-col items-center gap-4"
        >
            <div className="font-display text-5xl">{problems[idx].text} = ?</div>
            <input
                data-testid="baseline-puzzle-input"
                type="number"
                value={val}
                onChange={(e) => setVal(e.target.value)}
                autoFocus
                className="max-w-[140px] text-center text-xl h-12 border border-border rounded-md bg-transparent"
            />
            <Button data-testid="baseline-puzzle-submit" type="submit">
                Submit {idx + 1}/3
            </Button>
        </form>
    );
}

function NBackMini({ onDone }) {
    const N = 1;
    const TOTAL = 6;
    const [seq] = useState(() => Array.from({ length: TOTAL }, () => Math.floor(Math.random() * 9)));
    const [i, setI] = useState(-1);
    const [showing, setShowing] = useState(false);
    const [responses, setResponses] = useState([]);
    const [respondedThisTrial, setResponded] = useState(false);
    const [start] = useState(Date.now());

    useEffect(() => {
        if (i >= TOTAL) return;
        if (i === -1) {
            const t = setTimeout(() => setI(0), 400);
            return () => clearTimeout(t);
        }
        setShowing(true);
        setResponded(false);
        const t1 = setTimeout(() => setShowing(false), 600);
        const t2 = setTimeout(() => {
            setResponses((prev) => {
                if (i < N) return prev;
                if (prev.some((r) => r.index === i)) return prev;
                return [...prev, { index: i, match: seq[i] === seq[i - N], responded: false }];
            });
            setI((x) => x + 1);
        }, 1400);
        return () => {
            clearTimeout(t1);
            clearTimeout(t2);
        };
    }, [i, seq]);

    useEffect(() => {
        if (i < TOTAL) return;
        const scorable = responses.filter((r) => r.index >= N);
        const hits = scorable.filter((r) => r.match && r.responded).length;
        const misses = scorable.filter((r) => r.match && !r.responded).length;
        const fa = scorable.filter((r) => !r.match && r.responded).length;
        const cr = scorable.filter((r) => !r.match && !r.responded).length;
        const total = hits + misses + fa + cr;
        const acc = total ? Math.round(((hits + cr) / total) * 100) : 0;
        const dur = Math.round((Date.now() - start) / 1000);
        onDone({ score: Math.max(0, hits * 80 - fa * 30), accuracy: acc, duration: dur, hits, false_alarms: fa });
    }, [i, responses, start, onDone]);

    const match = useCallback(() => {
        if (i < N || respondedThisTrial || i >= TOTAL) return;
        setResponded(true);
        setResponses((prev) => {
            if (prev.some((r) => r.index === i)) return prev;
            return [...prev, { index: i, match: seq[i] === seq[i - N], responded: true }];
        });
    }, [i, respondedThisTrial, seq]);

    useEffect(() => {
        const on = (e) => {
            if (e.code === "Space") {
                e.preventDefault();
                match();
            }
        };
        window.addEventListener("keydown", on);
        return () => window.removeEventListener("keydown", on);
    }, [match]);

    return (
        <div className="max-w-xs mx-auto space-y-4">
            <div className="grid grid-cols-3 gap-2">
                {Array.from({ length: 9 }).map((_, cell) => {
                    const active = i >= 0 && i < TOTAL && showing && seq[i] === cell;
                    return (
                        <div
                            key={cell}
                            className={`aspect-square rounded-md border-2 ${active ? "bg-primary border-primary" : "bg-secondary border-foreground/20"}`}
                        />
                    );
                })}
            </div>
            <Button
                data-testid="baseline-nback-match"
                onClick={match}
                variant={respondedThisTrial ? "secondary" : "default"}
                className="w-full"
            >
                {respondedThisTrial ? "Locked" : "Match (Space)"}
            </Button>
            <p className="text-xs text-center text-muted-foreground">
                trial {Math.max(0, i) + 1}/{TOTAL}
            </p>
        </div>
    );
}

const RENDERERS = {
    "memory-mini": MemoryMini,
    "reaction-mini": ReactionMini,
    "puzzle-mini": PuzzleMini,
    "nback-mini": NBackMini,
};

export default function OnboardingBaseline({ onComplete }) {
    const [step, setStep] = useState(0);

    const finishStep = useCallback(
        async (result) => {
            const s = STEPS[step];
            try {
                await api.post("/sessions", {
                    module: s.module,
                    score: result.score,
                    accuracy: result.accuracy,
                    duration_seconds: result.duration,
                    meta: { baseline: true, ...result },
                });
            } catch (e) {
                /* non-blocking */
            }
            if (step + 1 >= STEPS.length) {
                localStorage.setItem(STORAGE_KEY, JSON.stringify({ done: true, at: new Date().toISOString() }));
                toast.success("Baseline recorded. Your progress starts here.");
                onComplete();
            } else {
                setStep((x) => x + 1);
            }
        },
        [step, onComplete],
    );

    const skip = () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ skipped: true, at: new Date().toISOString() }));
        onComplete();
    };

    const current = STEPS[step];
    const Renderer = RENDERERS[current.ui];

    return (
        <div
            data-testid="onboarding-baseline"
            className="fixed inset-0 z-50 bg-background/95 backdrop-blur-md flex items-center justify-center p-6 overflow-auto"
        >
            <Card className="w-full max-w-xl p-8 border-border shadow-lg my-auto">
                <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-primary text-primary-foreground grid place-items-center">
                            <Sparkles className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <div>
                            <div className="label-caps">baseline · step {step + 1}/{STEPS.length}</div>
                            <h3 className="font-display text-xl font-medium mt-0.5">
                                {current.label}
                            </h3>
                        </div>
                    </div>
                    <button
                        data-testid="baseline-skip"
                        onClick={skip}
                        className="text-xs text-muted-foreground hover:text-foreground"
                    >
                        Skip baseline →
                    </button>
                </div>
                <p className="text-sm text-muted-foreground mb-6">
                    {current.description}
                </p>
                <div key={step} data-testid={`baseline-step-${step}`} className="min-h-[220px]">
                    <Renderer onDone={finishStep} />
                </div>
                <div className="mt-6 flex items-center justify-between text-xs text-muted-foreground">
                    <span>Just for calibration — takes ~90s total.</span>
                    <span className="flex items-center gap-1">
                        Next
                        <ChevronRight className="w-3 h-3" />
                    </span>
                </div>
            </Card>
        </div>
    );
}

export function useBaselineGate() {
    const [needed, setNeeded] = useState(false);
    useEffect(() => {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) setNeeded(true);
        } catch {
            /* ignore */
        }
    }, []);
    return [needed, () => setNeeded(false)];
}
