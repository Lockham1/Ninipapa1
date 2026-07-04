import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

const TOTAL_ROUNDS = 8;

export default function ReactionGame() {
    const [phase, setPhase] = useState("idle"); // idle | waiting | ready | done | early
    const [round, setRound] = useState(0);
    const [times, setTimes] = useState([]);
    const [showAt, setShowAt] = useState(0);
    const [saved, setSaved] = useState(false);
    const timerRef = useRef(null);
    const navigate = useNavigate();

    const clearTimer = () => {
        if (timerRef.current) {
            clearTimeout(timerRef.current);
            timerRef.current = null;
        }
    };

    useEffect(() => () => clearTimer(), []);

    const startRound = () => {
        clearTimer();
        setPhase("waiting");
        const delay = 900 + Math.random() * 2200;
        timerRef.current = setTimeout(() => {
            setShowAt(performance.now());
            setPhase("ready");
        }, delay);
    };

    const start = () => {
        setRound(0);
        setTimes([]);
        setSaved(false);
        startRound();
    };

    const handleClick = () => {
        if (phase === "idle") return start();
        if (phase === "waiting") {
            clearTimer();
            setPhase("early");
            return;
        }
        if (phase === "early") {
            startRound();
            return;
        }
        if (phase === "ready") {
            const rt = Math.round(performance.now() - showAt);
            const newTimes = [...times, rt];
            setTimes(newTimes);
            const next = round + 1;
            if (next >= TOTAL_ROUNDS) {
                setRound(next);
                setPhase("done");
            } else {
                setRound(next);
                startRound();
            }
            return;
        }
        if (phase === "done") return;
    };

    const avg = times.length
        ? Math.round(times.reduce((s, t) => s + t, 0) / times.length)
        : 0;
    // Accuracy: 250ms -> 100, 600ms -> 0
    const accuracy =
        avg > 0
            ? Math.max(0, Math.min(100, Math.round(((600 - avg) / 350) * 100)))
            : 0;
    const score = times.length ? Math.max(0, 1500 - avg * 2) : 0;

    const saveSession = async () => {
        try {
            await api.post("/sessions", {
                module: "attention",
                score,
                accuracy,
                duration_seconds: Math.round(times.reduce((s, t) => s + t, 0) / 1000),
                meta: { avg_ms: avg, samples: times },
            });
            setSaved(true);
            toast.success(`Session saved · ${avg}ms average`);
        } catch (e) {
            toast.error("Failed to save session");
        }
    };

    const surface =
        phase === "ready"
            ? "bg-accent text-accent-foreground"
            : phase === "waiting"
              ? "bg-primary/90 text-primary-foreground"
              : phase === "early"
                ? "bg-destructive text-destructive-foreground"
                : "bg-muted text-foreground";

    const label =
        phase === "idle"
            ? "Tap to begin"
            : phase === "waiting"
              ? "Wait for green…"
              : phase === "ready"
                ? "Tap now!"
                : phase === "early"
                  ? "Too soon. Tap to retry."
                  : "Session complete";

    return (
        <div data-testid="reaction-game" className="space-y-8">
            <div className="flex items-end justify-between gap-4 flex-wrap">
                <div>
                    <div className="label-caps mb-2">reaction focus</div>
                    <h1 className="font-display text-4xl font-light tracking-tight">
                        Tap on green.
                    </h1>
                    <p className="text-muted-foreground mt-2">
                        {TOTAL_ROUNDS} rounds. Fastest average wins.
                    </p>
                </div>
                <div className="flex gap-6 items-center">
                    <div>
                        <div className="label-caps">round</div>
                        <div
                            data-testid="reaction-round"
                            className="font-display text-3xl"
                        >
                            {Math.min(round, TOTAL_ROUNDS)}/{TOTAL_ROUNDS}
                        </div>
                    </div>
                    <div>
                        <div className="label-caps">avg</div>
                        <div
                            data-testid="reaction-avg"
                            className="font-display text-3xl"
                        >
                            {avg ? `${avg}ms` : "—"}
                        </div>
                    </div>
                </div>
            </div>

            <button
                data-testid="reaction-surface"
                onClick={handleClick}
                disabled={phase === "done"}
                className={[
                    "w-full min-h-[320px] rounded-lg border border-border font-display text-3xl transition-colors",
                    surface,
                    phase === "done"
                        ? "cursor-default"
                        : "cursor-pointer",
                ].join(" ")}
            >
                {label}
            </button>

            {phase === "done" && (
                <Card
                    data-testid="reaction-result"
                    className="p-6 border-border flex items-center justify-between flex-wrap gap-4"
                >
                    <div>
                        <div className="label-caps">complete</div>
                        <h3 className="font-display text-2xl font-medium mt-1">
                            Average {avg}ms · accuracy {accuracy}%
                        </h3>
                    </div>
                    <div className="flex gap-3">
                        {!saved ? (
                            <Button
                                data-testid="reaction-save"
                                onClick={saveSession}
                            >
                                Save session
                            </Button>
                        ) : (
                            <Button
                                data-testid="reaction-goto-dashboard"
                                variant="outline"
                                onClick={() => navigate("/")}
                            >
                                View dashboard
                            </Button>
                        )}
                        <Button
                            data-testid="reaction-play-again"
                            variant="outline"
                            onClick={start}
                        >
                            Play again
                        </Button>
                    </div>
                </Card>
            )}
        </div>
    );
}
