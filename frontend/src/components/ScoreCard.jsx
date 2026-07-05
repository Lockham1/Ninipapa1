import { useRef, useState } from "react";
import html2canvas from "html2canvas";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Share2, Download, Loader2, Sparkles, Flame, Trophy, X } from "lucide-react";
import { toast } from "sonner";

export default function ScoreCard({ stats, evaluation, onClose }) {
    const cardRef = useRef(null);
    const [busy, setBusy] = useState(false);

    const download = async () => {
        if (!cardRef.current) return;
        setBusy(true);
        try {
            const canvas = await html2canvas(cardRef.current, {
                backgroundColor: null,
                scale: 2,
                useCORS: true,
            });
            const url = canvas.toDataURL("image/png");
            const a = document.createElement("a");
            a.href = url;
            a.download = `neuroboost-scorecard-${new Date().toISOString().slice(0, 10)}.png`;
            a.click();
            toast.success("Score card downloaded");
        } catch (e) {
            toast.error("Could not generate image");
        } finally {
            setBusy(false);
        }
    };

    const grade = evaluation?.grade || "—";

    return (
        <div
            data-testid="scorecard-modal"
            className="fixed inset-0 z-50 bg-background/80 backdrop-blur-md grid place-items-center p-6"
            onClick={onClose}
        >
            <div
                className="relative w-full max-w-md"
                onClick={(e) => e.stopPropagation()}
            >
                <button
                    data-testid="scorecard-close"
                    onClick={onClose}
                    className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-background border border-border grid place-items-center hover:bg-muted z-10"
                    aria-label="Close"
                >
                    <X className="w-4 h-4" />
                </button>

                <div
                    ref={cardRef}
                    data-testid="scorecard-canvas"
                    className="rounded-xl p-8 bg-gradient-to-br from-primary to-primary/70 text-primary-foreground shadow-2xl"
                >
                    <div className="flex items-center gap-2 mb-6">
                        <Sparkles className="w-4 h-4" />
                        <span className="text-xs uppercase tracking-[0.2em] font-bold">
                            NeuroBoost · Cognitive Lab
                        </span>
                    </div>

                    <div className="flex items-end justify-between mb-6">
                        <div>
                            <div className="text-xs uppercase tracking-widest opacity-70 mb-1">
                                cognitive score
                            </div>
                            <div className="font-display text-6xl font-light leading-none">
                                {stats.cognitive_score}
                            </div>
                            <div className="text-xs opacity-70 mt-1">
                                composite / 100
                            </div>
                        </div>
                        {evaluation && (
                            <div
                                className="w-20 h-20 rounded-lg bg-background/15 border border-primary-foreground/30 grid place-items-center backdrop-blur-sm"
                                data-testid="scorecard-grade"
                            >
                                <div className="text-center">
                                    <div className="text-[10px] uppercase tracking-widest opacity-70">
                                        grade
                                    </div>
                                    <div className="font-display text-3xl leading-none">
                                        {grade}
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="grid grid-cols-3 gap-3 mb-6">
                        <div className="bg-background/15 rounded-md p-3 backdrop-blur-sm">
                            <Flame className="w-4 h-4 mb-1 opacity-80" />
                            <div className="text-xl font-display">
                                {stats.streak_days}d
                            </div>
                            <div className="text-[10px] uppercase tracking-wider opacity-70 mt-1">
                                streak
                            </div>
                        </div>
                        <div className="bg-background/15 rounded-md p-3 backdrop-blur-sm">
                            <Trophy className="w-4 h-4 mb-1 opacity-80" />
                            <div className="text-xl font-display">
                                {stats.total_sessions}
                            </div>
                            <div className="text-[10px] uppercase tracking-wider opacity-70 mt-1">
                                sessions
                            </div>
                        </div>
                        <div className="bg-background/15 rounded-md p-3 backdrop-blur-sm">
                            <Sparkles className="w-4 h-4 mb-1 opacity-80" />
                            <div className="text-xl font-display">
                                {stats.avg_accuracy}%
                            </div>
                            <div className="text-[10px] uppercase tracking-wider opacity-70 mt-1">
                                accuracy
                            </div>
                        </div>
                    </div>

                    {evaluation?.overall_assessment && (
                        <p className="text-sm leading-relaxed opacity-90 italic border-t border-primary-foreground/20 pt-4">
                            {evaluation.overall_assessment.slice(0, 180)}
                            {evaluation.overall_assessment.length > 180 ? "…" : ""}
                        </p>
                    )}

                    <div className="mt-6 text-[10px] tracking-wide opacity-60 text-right">
                        neuroboost.emergent.host
                    </div>
                </div>

                <Card className="mt-4 p-4 border-border flex gap-2">
                    <Button
                        data-testid="scorecard-download"
                        onClick={download}
                        disabled={busy}
                        className="flex-1"
                    >
                        {busy ? (
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        ) : (
                            <Download className="w-4 h-4 mr-2" />
                        )}
                        {busy ? "Rendering…" : "Download PNG"}
                    </Button>
                    <Button
                        data-testid="scorecard-share-web"
                        variant="outline"
                        onClick={async () => {
                            if (!navigator.share) {
                                toast.info("Share not supported here — download instead.");
                                return;
                            }
                            try {
                                await navigator.share({
                                    title: "My NeuroBoost score",
                                    text: `Cognitive score ${stats.cognitive_score}/100 · ${stats.streak_days}-day streak`,
                                    url: window.location.href,
                                });
                            } catch {
                                /* user cancelled */
                            }
                        }}
                    >
                        <Share2 className="w-4 h-4" />
                    </Button>
                </Card>
            </div>
        </div>
    );
}
