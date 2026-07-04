import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

const EMOJIS = ["A", "B", "C", "D", "E", "F", "G", "H"];

function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

function makeDeck() {
    return shuffle(
        [...EMOJIS, ...EMOJIS].map((v, i) => ({ id: i, value: v, matched: false })),
    );
}

export default function MemoryGame() {
    const [deck, setDeck] = useState(makeDeck);
    const [flipped, setFlipped] = useState([]); // indices
    const [moves, setMoves] = useState(0);
    const [startAt, setStartAt] = useState(() => Date.now());
    const [finished, setFinished] = useState(false);
    const [saved, setSaved] = useState(false);
    const navigate = useNavigate();

    const allMatched = useMemo(() => deck.every((c) => c.matched), [deck]);

    useEffect(() => {
        if (allMatched && !finished) {
            setFinished(true);
        }
    }, [allMatched, finished]);

    useEffect(() => {
        if (flipped.length !== 2) return;
        const [a, b] = flipped;
        if (deck[a].value === deck[b].value) {
            setDeck((d) =>
                d.map((c, i) => (i === a || i === b ? { ...c, matched: true } : c)),
            );
            setFlipped([]);
        } else {
            const t = setTimeout(() => setFlipped([]), 700);
            return () => clearTimeout(t);
        }
    }, [flipped, deck]);

    const flip = (i) => {
        if (finished) return;
        if (flipped.includes(i) || deck[i].matched) return;
        if (flipped.length === 2) return;
        if (flipped.length === 0) setMoves((m) => m + 1);
        setFlipped((f) => [...f, i]);
    };

    const reset = () => {
        setDeck(makeDeck());
        setFlipped([]);
        setMoves(0);
        setStartAt(Date.now());
        setFinished(false);
        setSaved(false);
    };

    const saveSession = async () => {
        const duration = Math.round((Date.now() - startAt) / 1000);
        // 8 pairs. accuracy = pairs/moves*100 (bounded 0-100)
        const accuracy = Math.min(100, Math.round((8 / Math.max(moves, 8)) * 100));
        const score = Math.max(0, 1000 - duration * 5 - Math.max(0, moves - 8) * 20);
        try {
            await api.post("/sessions", {
                module: "memory",
                score,
                accuracy,
                duration_seconds: duration,
                meta: { moves, pairs: 8 },
            });
            setSaved(true);
            toast.success(`Session saved · ${accuracy}% accuracy`);
        } catch (e) {
            toast.error("Failed to save session");
        }
    };

    return (
        <div data-testid="memory-game" className="space-y-8">
            <div className="flex items-end justify-between gap-4 flex-wrap">
                <div>
                    <div className="label-caps mb-2">memory match</div>
                    <h1 className="font-display text-4xl font-light tracking-tight">
                        Find every pair.
                    </h1>
                    <p className="text-muted-foreground mt-2">
                        Fewer moves = higher accuracy.
                    </p>
                </div>
                <div className="flex gap-6 items-center">
                    <div>
                        <div className="label-caps">moves</div>
                        <div
                            data-testid="memory-moves"
                            className="font-display text-3xl"
                        >
                            {moves}
                        </div>
                    </div>
                    <Button
                        data-testid="memory-reset"
                        variant="outline"
                        onClick={reset}
                    >
                        Reset
                    </Button>
                </div>
            </div>

            <Card className="p-6 border-border">
                <div className="grid grid-cols-4 gap-3 sm:gap-4 max-w-xl mx-auto">
                    {deck.map((c, i) => {
                        const isOpen = flipped.includes(i) || c.matched;
                        return (
                            <button
                                key={c.id}
                                data-testid={`memory-card-${i}`}
                                onClick={() => flip(i)}
                                className={[
                                    "aspect-square rounded-md border-2 transition-all font-display text-2xl font-medium shadow-sm",
                                    isOpen
                                        ? "bg-accent/40 border-accent text-foreground"
                                        : "bg-secondary border-foreground/20 text-transparent hover:bg-secondary/70 hover:border-primary/40",
                                    c.matched ? "opacity-60" : "",
                                ].join(" ")}
                            >
                                {c.value}
                            </button>
                        );
                    })}
                </div>
            </Card>

            {finished && (
                <Card
                    data-testid="memory-result"
                    className="p-6 border-border flex items-center justify-between flex-wrap gap-4"
                >
                    <div>
                        <div className="label-caps">complete</div>
                        <h3 className="font-display text-2xl font-medium mt-1">
                            Solved in {moves} moves
                        </h3>
                    </div>
                    <div className="flex gap-3">
                        {!saved ? (
                            <Button
                                data-testid="memory-save"
                                onClick={saveSession}
                            >
                                Save session
                            </Button>
                        ) : (
                            <Button
                                data-testid="memory-goto-dashboard"
                                variant="outline"
                                onClick={() => navigate("/")}
                            >
                                View dashboard
                            </Button>
                        )}
                        <Button
                            data-testid="memory-play-again"
                            variant="outline"
                            onClick={reset}
                        >
                            Play again
                        </Button>
                    </div>
                </Card>
            )}
        </div>
    );
}
