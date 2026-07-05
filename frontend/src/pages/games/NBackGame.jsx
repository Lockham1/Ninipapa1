import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

const GRID_SIZE = 9; // 3x3
const STIM_VISIBLE_MS = 700; // stimulus visible
const TRIAL_TOTAL_MS = 1800; // total per trial (stimulus + ISI)
const TARGET_RATE = 0.3; // ~30% target trials
const TOTAL_TRIALS = 24;
const HIT_POINTS = 100;
const FALSE_ALARM_PENALTY = 40;
const MISS_PENALTY = 20;

function generateSequence(nTrials, targetRate, n) {
    const seq = [];
    for (let i = 0; i < nTrials; i++) {
        if (i >= n && Math.random() < targetRate) {
            seq.push(seq[i - n]); // force target
        } else {
            let pos;
            do {
                pos = Math.floor(Math.random() * GRID_SIZE);
            } while (i >= n && pos === seq[i - n] && Math.random() > 0.5);
            seq.push(pos);
        }
    }
    return seq;
}

export default function NBackGame() {
    const [n, setN] = useState(2);
    const [adaptiveHint, setAdaptiveHint] = useState(null);
    const [trials] = useState(TOTAL_TRIALS);
    const [phase, setPhase] = useState("idle"); // idle | running | done
    const [seq, setSeq] = useState([]);
    const [index, setIndex] = useState(-1);
    const [showing, setShowing] = useState(false);
    const [respondedThisTrial, setRespondedThisTrial] = useState(false);
    const [responses, setResponses] = useState([]); // {index, match, responded}
    const [startAt, setStartAt] = useState(0);
    const [saved, setSaved] = useState(false);
    const timers = useRef([]);
    const navigate = useNavigate();

    const clearAllTimers = () => {
        timers.current.forEach((t) => clearTimeout(t));
        timers.current = [];
    };

    useEffect(() => () => clearAllTimers(), []);

    useEffect(() => {
        api.get("/training/adaptive/n_back")
            .then((r) => {
                setAdaptiveHint(r.data);
                if (r.data?.suggested_n) setN(r.data.suggested_n);
            })
            .catch(() => {
                /* non-blocking */
            });
    }, []);

    const start = () => {
        clearAllTimers();
        const s = generateSequence(trials, TARGET_RATE, n);
        setSeq(s);
        setResponses([]);
        setIndex(-1);
        setPhase("running");
        setSaved(false);
        setStartAt(Date.now());
        runTrial(0, s);
    };

    const runTrial = (i, sequence) => {
        if (i >= sequence.length) {
            setPhase("done");
            setShowing(false);
            return;
        }
        setIndex(i);
        setShowing(true);
        setRespondedThisTrial(false);
        const hideT = setTimeout(() => setShowing(false), STIM_VISIBLE_MS);
        timers.current.push(hideT);
        const nextT = setTimeout(() => {
            // Record scoring at end of trial only if user did not already respond.
            setResponses((prev) => {
                if (i < n) return prev; // warmup trials are not scored
                if (prev.some((r) => r.index === i)) return prev; // dedupe: handleMatch already recorded
                const isTarget = sequence[i] === sequence[i - n];
                return [...prev, { index: i, match: isTarget, responded: false }];
            });
            runTrial(i + 1, sequence);
        }, TRIAL_TOTAL_MS);
        timers.current.push(nextT);
    };

    const handleMatch = () => {
        if (phase !== "running" || index < 0 || respondedThisTrial) return;
        if (index < n) return; // warmup trials are not scored
        setRespondedThisTrial(true);
        setResponses((prev) => {
            if (prev.some((r) => r.index === index)) return prev;
            const isTarget = seq[index] === seq[index - n];
            return [...prev, { index, match: isTarget, responded: true }];
        });
    };

    // Keyboard: space bar to signal match
    useEffect(() => {
        const onKey = (e) => {
            if (e.code === "Space") {
                e.preventDefault();
                handleMatch();
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [phase, index, respondedThisTrial, seq]);

    const scorable = responses.filter((r) => r.index >= n);
    const hits = scorable.filter((r) => r.match && r.responded).length;
    const misses = scorable.filter((r) => r.match && !r.responded).length;
    const falseAlarms = scorable.filter(
        (r) => !r.match && r.responded,
    ).length;
    const correctRejections = scorable.filter(
        (r) => !r.match && !r.responded,
    ).length;
    const total = hits + misses + falseAlarms + correctRejections;
    const accuracy = total ? Math.round(((hits + correctRejections) / total) * 100) : 0;
    const score = Math.max(
        0,
        hits * HIT_POINTS - falseAlarms * FALSE_ALARM_PENALTY - misses * MISS_PENALTY,
    );

    const saveSession = async () => {
        const duration = Math.round((Date.now() - startAt) / 1000);
        try {
            await api.post("/sessions", {
                module: "n_back",
                score,
                accuracy,
                duration_seconds: duration,
                meta: { n, trials, hits, misses, falseAlarms, correctRejections },
            });
            setSaved(true);
            toast.success(`Session saved · ${accuracy}% accuracy`);
        } catch (e) {
            toast.error("Failed to save session");
        }
    };

    return (
        <div data-testid="nback-game" className="space-y-8">
            <div className="flex items-end justify-between gap-4 flex-wrap">
                <div>
                    <div className="label-caps mb-2">n-back working memory</div>
                    <h1 className="font-display text-4xl font-light tracking-tight">
                        Match the square from {n} steps back.
                    </h1>
                    <p className="text-muted-foreground mt-2 max-w-xl">
                        Watch the position. Press <kbd className="px-1.5 py-0.5 border border-border rounded text-xs">Space</kbd> or the button whenever the current square matches the one {n} trials ago.
                    </p>
                    {adaptiveHint?.reason && (
                        <p
                            data-testid="nback-adaptive-hint"
                            className="text-xs text-primary mt-3 max-w-xl"
                        >
                            <span className="label-caps mr-2">adaptive</span>
                            {adaptiveHint.reason}
                        </p>
                    )}
                </div>
                <div className="flex gap-6 items-center">
                    <div className="min-w-[110px]">
                        <div className="label-caps mb-1">difficulty</div>
                        <Select
                            value={String(n)}
                            onValueChange={(v) => setN(Number(v))}
                            disabled={phase === "running"}
                        >
                            <SelectTrigger data-testid="nback-n-select">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="1" data-testid="nback-n-1">1-back</SelectItem>
                                <SelectItem value="2" data-testid="nback-n-2">2-back</SelectItem>
                                <SelectItem value="3" data-testid="nback-n-3">3-back</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div>
                        <div className="label-caps">trial</div>
                        <div
                            data-testid="nback-trial"
                            className="font-display text-3xl"
                        >
                            {Math.max(0, index + 1)}/{trials}
                        </div>
                    </div>
                    <div>
                        <div className="label-caps">hits</div>
                        <div
                            data-testid="nback-hits"
                            className="font-display text-3xl"
                        >
                            {hits}
                        </div>
                    </div>
                </div>
            </div>

            <Card className="p-8 border-border">
                <div className="max-w-md mx-auto">
                    <div className="grid grid-cols-3 gap-3">
                        {Array.from({ length: GRID_SIZE }).map((_, i) => {
                            const active =
                                phase === "running" &&
                                showing &&
                                seq[index] === i;
                            return (
                                <div
                                    key={i}
                                    data-testid={`nback-cell-${i}`}
                                    className={[
                                        "aspect-square rounded-md border-2 transition-colors",
                                        active
                                            ? "bg-primary border-primary shadow-md"
                                            : "bg-secondary border-foreground/20",
                                    ].join(" ")}
                                />
                            );
                        })}
                    </div>

                    <div className="mt-6 flex justify-center gap-3">
                        {phase === "idle" && (
                            <Button
                                data-testid="nback-start"
                                onClick={start}
                                className="min-w-[160px]"
                            >
                                Start
                            </Button>
                        )}
                        {phase === "running" && (
                            <Button
                                data-testid="nback-match"
                                onClick={handleMatch}
                                variant={respondedThisTrial ? "secondary" : "default"}
                                className="min-w-[200px]"
                            >
                                {respondedThisTrial ? "Locked in" : "Match! (Space)"}
                            </Button>
                        )}
                        {phase === "done" && (
                            <Button
                                data-testid="nback-restart"
                                onClick={start}
                                variant="outline"
                            >
                                Play again
                            </Button>
                        )}
                    </div>
                </div>
            </Card>

            {phase === "done" && (
                <Card
                    data-testid="nback-result"
                    className="p-6 border-border flex items-center justify-between flex-wrap gap-4"
                >
                    <div>
                        <div className="label-caps">complete</div>
                        <h3 className="font-display text-2xl font-medium mt-1">
                            {accuracy}% accuracy · {hits} hits · {falseAlarms} false alarms
                        </h3>
                        <p className="text-sm text-muted-foreground mt-1">
                            Misses: {misses} · Correct rejections: {correctRejections}
                        </p>
                    </div>
                    <div className="flex gap-3">
                        {!saved ? (
                            <Button
                                data-testid="nback-save"
                                onClick={saveSession}
                            >
                                Save session
                            </Button>
                        ) : (
                            <Button
                                data-testid="nback-goto-dashboard"
                                variant="outline"
                                onClick={() => navigate("/")}
                            >
                                View dashboard
                            </Button>
                        )}
                    </div>
                </Card>
            )}
        </div>
    );
}
