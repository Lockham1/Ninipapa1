import { Link } from "react-router-dom";
import { Brain, Zap, Puzzle, Layers, Ear, ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";

const modules = [
    {
        slug: "memory",
        path: "/training/memory",
        title: "Memory Match",
        blurb:
            "Flip cards, find pairs, and rebuild your working memory. Reinforces visuospatial recall.",
        icon: Brain,
        tag: "memory",
        testId: "module-memory",
    },
    {
        slug: "attention",
        path: "/training/attention",
        title: "Reaction Focus",
        blurb:
            "Tap the target the instant it turns green. Sharpens sustained attention and processing speed.",
        icon: Zap,
        tag: "attention",
        testId: "module-attention",
    },
    {
        slug: "problem_solving",
        path: "/training/problem-solving",
        title: "Number Puzzle",
        blurb:
            "Solve rapid arithmetic and logic puzzles. Trains fluid intelligence under time pressure.",
        icon: Puzzle,
        tag: "problem solving",
        testId: "module-problem-solving",
    },
    {
        slug: "n_back",
        path: "/training/n-back",
        title: "N-Back",
        blurb:
            "Signal when the square matches N steps back. The gold-standard drill for working memory and executive control.",
        icon: Layers,
        tag: "n-back",
        testId: "module-n-back",
    },
    {
        slug: "dual_n_back",
        path: "/training/dual-n-back",
        title: "Dual N-Back",
        blurb:
            "Track position AND spoken letter simultaneously. Jaeggi-style twin channel — the most demanding module for fluid intelligence.",
        icon: Ear,
        tag: "dual n-back",
        testId: "module-dual-n-back",
    },
];

export default function Training() {
    return (
        <div data-testid="training-page" className="space-y-10">
            <div>
                <div className="label-caps mb-2">training</div>
                <h1 className="font-display text-4xl sm:text-5xl font-light tracking-tight">
                    Choose your workout.
                </h1>
                <p className="text-muted-foreground mt-3 max-w-xl">
                    Each module logs a session and updates your cognitive score
                    in real time.
                </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {modules.map((m) => (
                    <Card
                        key={m.slug}
                        data-testid={m.testId}
                        className="p-6 flex flex-col justify-between min-h-[260px] border-border transition-transform hover:-translate-y-1 hover:shadow-sm"
                    >
                        <div>
                            <div className="w-11 h-11 rounded-lg bg-primary/10 text-primary grid place-items-center mb-4">
                                <m.icon className="w-5 h-5" aria-hidden="true" />
                            </div>
                            <div className="label-caps">{m.tag}</div>
                            <h3 className="font-display text-2xl font-medium mt-1">
                                {m.title}
                            </h3>
                            <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                                {m.blurb}
                            </p>
                        </div>
                        <Link
                            to={m.path}
                            data-testid={`${m.testId}-start`}
                            className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-primary hover:gap-3 transition-all"
                        >
                            Begin session
                            <ArrowRight className="w-4 h-4" />
                        </Link>
                    </Card>
                ))}
            </div>
        </div>
    );
}
