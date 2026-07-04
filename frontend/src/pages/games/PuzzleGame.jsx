import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

const TOTAL = 8;
const OPS = ["+", "-", "×"];

function makeProblem() {
    const a = Math.floor(Math.random() * 20) + 2;
    const b = Math.floor(Math.random() * 12) + 2;
    const op = OPS[Math.floor(Math.random() * OPS.length)];
    let ans = 0;
    if (op === "+") ans = a + b;
    else if (op === "-") ans = a - b;
    else ans = a * b;
    return { text: `${a} ${op} ${b}`, answer: ans };
}

export default function PuzzleGame() {
    const [problems] = useState(() =>
        Array.from({ length: TOTAL }, () => makeProblem()),
    );
    const [idx, setIdx] = useState(0);
    const [value, setValue] = useState("");
    const [correct, setCorrect] = useState(0);
    const [startAt] = useState(() => Date.now());
    const [done, setDone] = useState(false);
    const [saved, setSaved] = useState(false);
    const inputRef = useRef(null);
    const navigate = useNavigate();

    useEffect(() => {
        inputRef.current?.focus();
    }, [idx]);

    const submit = (e) => {
        e?.preventDefault();
        if (done) return;
        const parsed = parseInt(value, 10);
        const isCorrect = !isNaN(parsed) && parsed === problems[idx].answer;
        if (isCorrect) setCorrect((c) => c + 1);
        setValue("");
        const next = idx + 1;
        if (next >= TOTAL) {
            setDone(true);
            setIdx(next);
        } else {
            setIdx(next);
        }
    };

    const duration = Math.round((Date.now() - startAt) / 1000);
    const accuracy = Math.round((correct / TOTAL) * 100);
    const score = Math.max(0, correct * 100 - duration * 3);

    const saveSession = async () => {
        try {
            await api.post("/sessions", {
                module: "problem_solving",
                score,
                accuracy,
                duration_seconds: duration,
                meta: { correct, total: TOTAL },
            });
            setSaved(true);
            toast.success(`Session saved · ${accuracy}% accuracy`);
        } catch (e) {
            toast.error("Failed to save session");
        }
    };

    return (
        <div data-testid="puzzle-game" className="space-y-8">
            <div className="flex items-end justify-between gap-4 flex-wrap">
                <div>
                    <div className="label-caps mb-2">number puzzle</div>
                    <h1 className="font-display text-4xl font-light tracking-tight">
                        Solve fast.
                    </h1>
                    <p className="text-muted-foreground mt-2">
                        {TOTAL} problems. Accuracy and speed both matter.
                    </p>
                </div>
                <div className="flex gap-6 items-center">
                    <div>
                        <div className="label-caps">progress</div>
                        <div
                            data-testid="puzzle-progress"
                            className="font-display text-3xl"
                        >
                            {Math.min(idx, TOTAL)}/{TOTAL}
                        </div>
                    </div>
                    <div>
                        <div className="label-caps">correct</div>
                        <div
                            data-testid="puzzle-correct"
                            className="font-display text-3xl"
                        >
                            {correct}
                        </div>
                    </div>
                </div>
            </div>

            <Card className="p-8 border-border">
                {!done ? (
                    <form
                        onSubmit={submit}
                        data-testid="puzzle-form"
                        className="flex flex-col items-center gap-6 py-10"
                    >
                        <div
                            data-testid="puzzle-question"
                            className="font-display text-6xl font-light tracking-tight"
                        >
                            {problems[idx].text} = ?
                        </div>
                        <Input
                            ref={inputRef}
                            data-testid="puzzle-input"
                            type="number"
                            value={value}
                            onChange={(e) => setValue(e.target.value)}
                            className="max-w-xs text-center text-2xl h-14"
                            autoFocus
                        />
                        <Button
                            data-testid="puzzle-submit"
                            type="submit"
                            className="min-w-[140px]"
                        >
                            Submit
                        </Button>
                    </form>
                ) : (
                    <div
                        data-testid="puzzle-result"
                        className="flex items-center justify-between flex-wrap gap-4"
                    >
                        <div>
                            <div className="label-caps">complete</div>
                            <h3 className="font-display text-2xl font-medium mt-1">
                                {correct}/{TOTAL} correct · {accuracy}% accuracy
                            </h3>
                        </div>
                        <div className="flex gap-3">
                            {!saved ? (
                                <Button
                                    data-testid="puzzle-save"
                                    onClick={saveSession}
                                >
                                    Save session
                                </Button>
                            ) : (
                                <Button
                                    data-testid="puzzle-goto-dashboard"
                                    variant="outline"
                                    onClick={() => navigate("/")}
                                >
                                    View dashboard
                                </Button>
                            )}
                            <Button
                                data-testid="puzzle-play-again"
                                variant="outline"
                                onClick={() => window.location.reload()}
                            >
                                Play again
                            </Button>
                        </div>
                    </div>
                )}
            </Card>
        </div>
    );
}
