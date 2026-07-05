import { useCallback, useEffect, useRef, useState } from "react";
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
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Volume2 } from "lucide-react";

const GRID_SIZE = 9; // 3x3
const LETTERS = ["C", "H", "K", "L", "Q", "R", "S", "T"];
const STIM_VISIBLE_MS = 700;
const TRIAL_TOTAL_MS = 2400;
const TARGET_RATE_POS = 0.28;
const TARGET_RATE_SND = 0.28;
const TOTAL_TRIALS = 22;
const HIT_POINTS = 60;
const FALSE_ALARM_PENALTY = 30;
const MISS_PENALTY = 15;

function pickWithRate(prev, key, rate, options) {
    // Force a target with `rate` probability using the value from n trials back.
    // Otherwise pick a random non-target.
    if (prev && Math.random() < rate) {
        return prev[key];
    }
    let pick;
    do {
        pick = options[Math.floor(Math.random() * options.length)];
    } while (prev && pick === prev[key] && Math.random() > 0.5);
    return pick;
}

function generateSequence(nTrials, n) {
    const seq = [];
    for (let i = 0; i < nTrials; i++) {
        const target = i >= n ? seq[i - n] : null;
        const position = pickWithRate(
            target,
            "position",
            TARGET_RATE_POS,
            Array.from({ length: GRID_SIZE }, (_, j) => j),
        );
        const letter = pickWithRate(target, "letter", TARGET_RATE_SND, LETTERS);
        seq.push({ position, letter });
    }
    return seq;
}

function speak(letter, muted) {
    if (muted) return;
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(letter);
        utter.rate = 1.05;
        utter.pitch = 1;
        utter.volume = 1;
        window.speechSynthesis.speak(utter);
    } catch (err) {
        // Speech synthesis is optional; log for observability but never block gameplay.
        console.debug("SpeechSynthesis unavailable:", err?.message || err);
    }
}

export default function DualNBackGame() {
    const [n, setN] = useState(2);
    const [adaptiveHint, setAdaptiveHint] = useState(null);
    const [muted, setMuted] = useState(false);
    const [phase, setPhase] = useState("idle"); // idle | running | done
    const [seq, setSeq] = useState([]);
    const [index, setIndex] = useState(-1);
    const [showing, setShowing] = useState(false);
    const [posResponded, setPosResponded] = useState(false);
    const [sndResponded, setSndResponded] = useState(false);
    const [posResponses, setPosResponses] = useState([]);
    const [sndResponses, setSndResponses] = useState([]);
    const [startAt, setStartAt] = useState(0);
    const [saved, setSaved] = useState(false);
    const timers = useRef([]);
    const navigate = useNavigate();

    const clearAllTimers = useCallback(() => {
        timers.current.forEach((t) => clearTimeout(t));
        timers.current = [];
    }, []);

    useEffect(() => () => {
        clearAllTimers();
        if (typeof window !== "undefined" && window.speechSynthesis) {
            window.speechSynthesis.cancel();
        }
    }, [clearAllTimers]);

    useEffect(() => {
        api.get("/training/adaptive/dual_n_back")
            .then((r) => {
                setAdaptiveHint(r.data);
                if (r.data?.suggested_n) setN(r.data.suggested_n);
            })
            .catch(() => {
                /* non-blocking */
            });
    }, []);

    const runTrial = useCallback(
        (i, sequence) => {
            if (i >= sequence.length) {
                setPhase("done");
                setShowing(false);
                return;
            }
            setIndex(i);
            setShowing(true);
            setPosResponded(false);
            setSndResponded(false);
            speak(sequence[i].letter, muted);

            const hideT = setTimeout(() => setShowing(false), STIM_VISIBLE_MS);
            timers.current.push(hideT);
            const nextT = setTimeout(() => {
                if (i >= n) {
                    const posTarget = sequence[i].position === sequence[i - n].position;
                    const sndTarget = sequence[i].letter === sequence[i - n].letter;
                    setPosResponses((prev) => {
                        if (prev.some((r) => r.index === i)) return prev;
                        return [...prev, { index: i, match: posTarget, responded: false }];
                    });
                    setSndResponses((prev) => {
                        if (prev.some((r) => r.index === i)) return prev;
                        return [...prev, { index: i, match: sndTarget, responded: false }];
                    });
                }
                runTrial(i + 1, sequence);
            }, TRIAL_TOTAL_MS);
            timers.current.push(nextT);
        },
        [muted, n],
    );

    const start = () => {
        clearAllTimers();
        const s = generateSequence(TOTAL_TRIALS, n);
        setSeq(s);
        setPosResponses([]);
        setSndResponses([]);
        setIndex(-1);
        setPhase("running");
        setSaved(false);
        setStartAt(Date.now());
        runTrial(0, s);
    };

    const handlePos = () => {
        if (phase !== "running" || index < n || posResponded) return;
        setPosResponded(true);
        setPosResponses((prev) => {
            if (prev.some((r) => r.index === index)) return prev;
            const isTarget = seq[index].position === seq[index - n].position;
            return [...prev, { index, match: isTarget, responded: true }];
        });
    };

    const handleSnd = () => {
        if (phase !== "running" || index < n || sndResponded) return;
        setSndResponded(true);
        setSndResponses((prev) => {
            if (prev.some((r) => r.index === index)) return prev;
            const isTarget = seq[index].letter === seq[index - n].letter;
            return [...prev, { index, match: isTarget, responded: true }];
        });
    };

    // Keyboard bindings: A = position, L = sound
    useEffect(() => {
        const onKey = (e) => {
            if (e.repeat) return;
            const k = e.key.toLowerCase();
            if (k === "a") {
                e.preventDefault();
                handlePos();
            } else if (k === "l") {
                e.preventDefault();
                handleSnd();
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [phase, index, posResponded, sndResponded, seq, n]);

    const scoreChannel = (responses) => {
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
        const accuracy = total ? ((hits + correctRejections) / total) * 100 : 0;
        return { hits, misses, falseAlarms, correctRejections, accuracy };
    };

    const posStats = scoreChannel(posResponses);
    const sndStats = scoreChannel(sndResponses);
    const accuracy = Math.round((posStats.accuracy + sndStats.accuracy) / 2);
    const totalHits = posStats.hits + sndStats.hits;
    const totalFA = posStats.falseAlarms + sndStats.falseAlarms;
    const totalMiss = posStats.misses + sndStats.misses;
    const score = Math.max(
        0,
        totalHits * HIT_POINTS -
            totalFA * FALSE_ALARM_PENALTY -
            totalMiss * MISS_PENALTY,
    );

    const saveSession = async () => {
        const duration = Math.round((Date.now() - startAt) / 1000);
        try {
            await api.post("/sessions", {
                module: "dual_n_back",
                score,
                accuracy,
                duration_seconds: duration,
                meta: {
                    n,
                    trials: TOTAL_TRIALS,
                    position: posStats,
                    sound: sndStats,
                },
            });
            setSaved(true);
            toast.success(`Session saved · ${accuracy}% accuracy`);
        } catch (e) {
            toast.error("Failed to save session");
        }
    };

    const currentLetter =
        phase === "running" && showing && index >= 0
            ? seq[index]?.letter
            : "";

    return (
        <div data-testid="dual-nback-game" className="space-y-8">
            <div className="flex items-end justify-between gap-4 flex-wrap">
                <div>
                    <div className="label-caps mb-2">dual n-back</div>
                    <h1 className="font-display text-4xl font-light tracking-tight">
                        Track position <span className="text-primary">and</span> sound.
                    </h1>
                    <p className="text-muted-foreground mt-2 max-w-xl">
                        For each trial, tap <kbd className="px-1.5 py-0.5 border border-border rounded text-xs">A</kbd> if the square position matches {n} steps back, and <kbd className="px-1.5 py-0.5 border border-border rounded text-xs">L</kbd> if the spoken letter matches. Enable sound for the full drill.
                    </p>
                    {adaptiveHint?.reason && (
                        <p
                            data-testid="dual-nback-adaptive-hint"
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
                            <SelectTrigger data-testid="dual-nback-n-select">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="1" data-testid="dual-nback-n-1">1-back</SelectItem>
                                <SelectItem value="2" data-testid="dual-nback-n-2">2-back</SelectItem>
                                <SelectItem value="3" data-testid="dual-nback-n-3">3-back</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div>
                        <div className="label-caps">trial</div>
                        <div
                            data-testid="dual-nback-trial"
                            className="font-display text-3xl"
                        >
                            {Math.max(0, index + 1)}/{TOTAL_TRIALS}
                        </div>
                    </div>
                    <button
                        data-testid="dual-nback-mute"
                        onClick={() => setMuted((m) => !m)}
                        className="p-2 rounded-md border border-border hover:bg-muted transition-colors"
                        aria-label={muted ? "Unmute" : "Mute"}
                    >
                        <Volume2
                            className={`w-4 h-4 ${muted ? "opacity-40" : ""}`}
                        />
                    </button>
                </div>
            </div>

            <Card className="p-8 border-border">
                <div className="max-w-md mx-auto">
                    <div className="grid grid-cols-3 gap-3">
                        {Array.from({ length: GRID_SIZE }).map((_, i) => {
                            const active =
                                phase === "running" &&
                                showing &&
                                seq[index]?.position === i;
                            return (
                                <div
                                    key={i}
                                    data-testid={`dual-nback-cell-${i}`}
                                    className={[
                                        "aspect-square rounded-md border-2 transition-colors grid place-items-center font-display text-3xl",
                                        active
                                            ? "bg-primary border-primary shadow-md text-primary-foreground"
                                            : "bg-secondary border-foreground/20 text-transparent",
                                    ].join(" ")}
                                >
                                    {active ? currentLetter : "·"}
                                </div>
                            );
                        })}
                    </div>

                    <div className="mt-6 flex justify-center gap-3 flex-wrap">
                        {phase === "idle" && (
                            <Button
                                data-testid="dual-nback-start"
                                onClick={start}
                                className="min-w-[180px]"
                            >
                                Start
                            </Button>
                        )}
                        {phase === "running" && (
                            <>
                                <Button
                                    data-testid="dual-nback-match-position"
                                    onClick={handlePos}
                                    variant={
                                        posResponded ? "secondary" : "default"
                                    }
                                    className="min-w-[160px]"
                                >
                                    {posResponded
                                        ? "Position locked"
                                        : "Position (A)"}
                                </Button>
                                <Button
                                    data-testid="dual-nback-match-sound"
                                    onClick={handleSnd}
                                    variant={
                                        sndResponded ? "secondary" : "default"
                                    }
                                    className="min-w-[160px]"
                                >
                                    {sndResponded
                                        ? "Sound locked"
                                        : "Sound (L)"}
                                </Button>
                            </>
                        )}
                        {phase === "done" && (
                            <Button
                                data-testid="dual-nback-restart"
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
                    data-testid="dual-nback-result"
                    className="p-6 border-border"
                >
                    <div className="flex items-start justify-between flex-wrap gap-4">
                        <div>
                            <div className="label-caps">complete</div>
                            <h3 className="font-display text-2xl font-medium mt-1">
                                Combined accuracy {accuracy}%
                            </h3>
                            <div className="flex items-center gap-3 mt-3 flex-wrap">
                                <Badge variant="outline">
                                    Position hits {posStats.hits}
                                </Badge>
                                <Badge variant="outline">
                                    Sound hits {sndStats.hits}
                                </Badge>
                                <Badge variant="secondary">
                                    False alarms {totalFA}
                                </Badge>
                            </div>
                        </div>
                        <div className="flex gap-3">
                            {!saved ? (
                                <Button
                                    data-testid="dual-nback-save"
                                    onClick={saveSession}
                                >
                                    Save session
                                </Button>
                            ) : (
                                <Button
                                    data-testid="dual-nback-goto-dashboard"
                                    variant="outline"
                                    onClick={() => navigate("/")}
                                >
                                    View dashboard
                                </Button>
                            )}
                        </div>
                    </div>
                </Card>
            )}
        </div>
    );
}
