import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Sparkles, Trash2, Loader2, Leaf, Pill } from "lucide-react";
import { toast } from "sonner";

const GOAL_OPTIONS = [
    "focus",
    "memory",
    "reduce_brain_fog",
    "sleep_quality",
    "mood",
    "energy",
];

function todayIso() {
    return new Date().toISOString().slice(0, 10);
}

function RecommendationPanel({ latest, onGenerated, currentLogs = [] }) {
    const [form, setForm] = useState({
        age: 30,
        gender: "unspecified",
        goals: ["focus", "memory"],
        dietary_restrictions: "",
        current_supplements: "",
        sleep_hours: 7,
        activity_level: "moderate",
    });
    const [loading, setLoading] = useState(false);

    // Auto-populate current_supplements from the intake log the FIRST time we
    // receive logs (user can still edit).
    useEffect(() => {
        if (!currentLogs.length) return;
        const auto = Array.from(
            new Set(
                currentLogs
                    .filter((l) => l.type === "supplement")
                    .map((l) => l.item),
            ),
        ).join(", ");
        setForm((f) => (f.current_supplements ? f : { ...f, current_supplements: auto }));
    }, [currentLogs.length]);

    const toggleGoal = (g) => {
        setForm((f) => ({
            ...f,
            goals: f.goals.includes(g)
                ? f.goals.filter((x) => x !== g)
                : [...f.goals, g],
        }));
    };

    const generate = async () => {
        const age = Math.max(1, Math.min(120, Number(form.age) || 30));
        const sleep = Math.max(0, Math.min(24, Number(form.sleep_hours) || 7));
        setLoading(true);
        try {
            const payload = {
                age,
                gender: form.gender,
                goals: form.goals,
                dietary_restrictions: form.dietary_restrictions
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                current_supplements: form.current_supplements
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                sleep_hours: sleep,
                activity_level: form.activity_level,
            };
            const r = await api.post("/diet/recommend", payload);
            onGenerated(r.data);
            toast.success("AI recommendation generated");
        } catch (e) {
            toast.error("Failed to generate. Try again.");
        } finally {
            setLoading(false);
        }
    };

    const rec = latest?.response || latest;

    return (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <Card className="p-6 border-border lg:col-span-2 space-y-4">
                <div>
                    <div className="label-caps">personalize</div>
                    <h3 className="font-display text-2xl font-medium mt-1">
                        Your profile
                    </h3>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className="label-caps block mb-1">age</label>
                        <Input
                            data-testid="rec-age"
                            type="number"
                            min="1"
                            max="120"
                            value={form.age}
                            onChange={(e) =>
                                setForm({ ...form, age: e.target.value })
                            }
                        />
                    </div>
                    <div>
                        <label className="label-caps block mb-1">gender</label>
                        <Select
                            value={form.gender}
                            onValueChange={(v) =>
                                setForm({ ...form, gender: v })
                            }
                        >
                            <SelectTrigger data-testid="rec-gender">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="unspecified">
                                    Prefer not to say
                                </SelectItem>
                                <SelectItem value="female">Female</SelectItem>
                                <SelectItem value="male">Male</SelectItem>
                                <SelectItem value="nonbinary">
                                    Non-binary
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div>
                        <label className="label-caps block mb-1">
                            sleep hrs
                        </label>
                        <Input
                            data-testid="rec-sleep"
                            type="number"
                            step="0.5"
                            min="0"
                            max="24"
                            value={form.sleep_hours}
                            onChange={(e) =>
                                setForm({
                                    ...form,
                                    sleep_hours: e.target.value,
                                })
                            }
                        />
                    </div>
                    <div>
                        <label className="label-caps block mb-1">
                            activity
                        </label>
                        <Select
                            value={form.activity_level}
                            onValueChange={(v) =>
                                setForm({ ...form, activity_level: v })
                            }
                        >
                            <SelectTrigger data-testid="rec-activity">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="low">Low</SelectItem>
                                <SelectItem value="moderate">
                                    Moderate
                                </SelectItem>
                                <SelectItem value="high">High</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                <div>
                    <label className="label-caps block mb-2">goals</label>
                    <div className="flex flex-wrap gap-2">
                        {GOAL_OPTIONS.map((g) => {
                            const active = form.goals.includes(g);
                            return (
                                <button
                                    key={g}
                                    type="button"
                                    data-testid={`goal-chip-${g}`}
                                    onClick={() => toggleGoal(g)}
                                    className={[
                                        "text-xs px-3 py-1.5 rounded-full border transition-colors",
                                        active
                                            ? "bg-primary text-primary-foreground border-primary"
                                            : "bg-transparent text-foreground border-border hover:bg-muted",
                                    ].join(" ")}
                                >
                                    {g.replace("_", " ")}
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div>
                    <label className="label-caps block mb-1">
                        restrictions (comma-separated)
                    </label>
                    <Input
                        data-testid="rec-restrictions"
                        placeholder="vegetarian, gluten-free"
                        value={form.dietary_restrictions}
                        onChange={(e) =>
                            setForm({
                                ...form,
                                dietary_restrictions: e.target.value,
                            })
                        }
                    />
                </div>
                <div>
                    <label className="label-caps block mb-1">
                        current supplements
                    </label>
                    <Input
                        data-testid="rec-current"
                        placeholder="omega-3, magnesium"
                        value={form.current_supplements}
                        onChange={(e) =>
                            setForm({
                                ...form,
                                current_supplements: e.target.value,
                            })
                        }
                    />
                    {currentLogs.length > 0 && (
                        <div
                            data-testid="rec-current-logged"
                            className="mt-2 flex flex-wrap gap-1"
                        >
                            <span className="text-xs text-muted-foreground mr-1">
                                From your log:
                            </span>
                            {Array.from(
                                new Set(currentLogs.map((l) => l.item)),
                            ).map((it) => (
                                <Badge
                                    key={it}
                                    variant="secondary"
                                    className="text-[10px]"
                                >
                                    {it}
                                </Badge>
                            ))}
                        </div>
                    )}
                </div>

                <Button
                    data-testid="rec-generate"
                    onClick={generate}
                    disabled={loading || form.goals.length === 0}
                    className="w-full"
                >
                    {loading ? (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                        <Sparkles className="w-4 h-4 mr-2" />
                    )}
                    {loading ? "Consulting Claude…" : "Generate with Claude"}
                </Button>
            </Card>

            <div className="lg:col-span-3">
                {!rec ? (
                    <Card
                        data-testid="rec-empty"
                        className="p-8 border-border text-sm text-muted-foreground"
                    >
                        Fill out your profile and generate a personalized
                        brain-boosting protocol powered by Claude Sonnet 4.5.
                    </Card>
                ) : (
                    <div data-testid="rec-result" className="space-y-4">
                        <Card className="p-6 border-border">
                            <div className="label-caps">summary</div>
                            <p className="mt-2 text-base leading-relaxed">
                                {rec.summary}
                            </p>
                        </Card>

                        {rec.foods?.length > 0 && (
                            <Card className="p-6 border-border">
                                <div className="flex items-center gap-2 mb-4">
                                    <Leaf className="w-4 h-4 text-accent-foreground" />
                                    <div className="label-caps">foods</div>
                                </div>
                                <div className="space-y-3">
                                    {rec.foods.map((f) => (
                                        <div
                                            key={f.name}
                                            className="flex items-start justify-between gap-4 pb-3 border-b border-border last:border-b-0"
                                        >
                                            <div>
                                                <div className="font-medium">
                                                    {f.name}
                                                </div>
                                                <div className="text-sm text-muted-foreground">
                                                    {f.reason}
                                                </div>
                                            </div>
                                            <Badge variant="secondary">
                                                {f.serving}
                                            </Badge>
                                        </div>
                                    ))}
                                </div>
                            </Card>
                        )}

                        {rec.supplements?.length > 0 && (
                            <Card className="p-6 border-border">
                                <div className="flex items-center gap-2 mb-4">
                                    <Pill className="w-4 h-4 text-primary" />
                                    <div className="label-caps">
                                        supplements
                                    </div>
                                </div>
                                <div className="space-y-3">
                                    {rec.supplements.map((s) => (
                                        <div
                                            key={s.name}
                                            className="pb-3 border-b border-border last:border-b-0"
                                        >
                                            <div className="flex items-center justify-between">
                                                <span className="font-medium">
                                                    {s.name}
                                                </span>
                                                <span className="text-xs text-muted-foreground">
                                                    {s.timing}
                                                </span>
                                            </div>
                                            <div className="text-sm text-muted-foreground mt-1">
                                                {s.dosage} · {s.reason}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </Card>
                        )}

                        {rec.lifestyle_tips?.length > 0 && (
                            <Card className="p-6 border-border">
                                <div className="label-caps mb-3">
                                    lifestyle tips
                                </div>
                                <ul className="space-y-2 text-sm">
                                    {rec.lifestyle_tips.map((t) => (
                                        <li key={t} className="flex gap-2">
                                            <span className="text-primary">
                                                •
                                            </span>
                                            <span>{t}</span>
                                        </li>
                                    ))}
                                </ul>
                            </Card>
                        )}

                        {rec.warnings?.length > 0 && (
                            <Card className="p-6 border-border border-primary/40 bg-primary/5">
                                <div className="label-caps text-primary mb-2">
                                    warnings
                                </div>
                                <ul className="space-y-1 text-sm">
                                    {rec.warnings.map((w) => (
                                        <li key={w}>· {w}</li>
                                    ))}
                                </ul>
                            </Card>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

function LogPanel({ onChange }) {
    const [logs, setLogs] = useState([]);
    const [item, setItem] = useState("");
    const [type, setType] = useState("supplement");
    const [dosage, setDosage] = useState("");
    const [date, setDate] = useState(todayIso());
    const [notes, setNotes] = useState("");

    const load = useCallback(async () => {
        const r = await api.get("/diet/logs");
        setLogs(r.data);
        onChange?.(r.data);
    }, [onChange]);

    useEffect(() => {
        load();
    }, [load]);

    const add = async (e) => {
        e.preventDefault();
        if (!item.trim()) return;
        try {
            const r = await api.post("/diet/logs", {
                item: item.trim(),
                type,
                dosage,
                logged_date: date,
                notes,
            });
            setItem("");
            setDosage("");
            setNotes("");
            toast.success(`${r.data.item} logged`);
            await load();
            // Bring the freshly-added row into view so users see confirmation.
            requestAnimationFrame(() => {
                const el = document.querySelector(`[data-testid="log-row-${r.data.id}"]`);
                if (el) {
                    el.scrollIntoView({ behavior: "smooth", block: "center" });
                    el.classList.add("ring-2", "ring-primary", "ring-offset-2");
                    setTimeout(
                        () => el.classList.remove("ring-2", "ring-primary", "ring-offset-2"),
                        1800,
                    );
                }
            });
        } catch (err) {
            toast.error("Could not log intake. Try again.");
        }
    };

    const remove = async (l) => {
        await api.delete(`/diet/logs/${l.id}`);
        load();
    };

    return (
        <Card className="p-6 border-border">
            <div className="label-caps">log</div>
            <h3 className="font-display text-2xl font-medium mt-1 mb-4">
                Track intake
            </h3>
            <form
                onSubmit={add}
                data-testid="log-form"
                className="grid grid-cols-1 md:grid-cols-6 gap-2"
            >
                <Input
                    data-testid="log-item"
                    placeholder="e.g. Omega-3"
                    value={item}
                    onChange={(e) => setItem(e.target.value)}
                    className="md:col-span-2"
                />
                <Select value={type} onValueChange={setType}>
                    <SelectTrigger data-testid="log-type">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="supplement">Supplement</SelectItem>
                        <SelectItem value="food">Food</SelectItem>
                    </SelectContent>
                </Select>
                <Input
                    data-testid="log-dosage"
                    placeholder="Dose"
                    value={dosage}
                    onChange={(e) => setDosage(e.target.value)}
                />
                <Input
                    data-testid="log-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                />
                <Button data-testid="log-add" type="submit">
                    Add
                </Button>
            </form>

            <div className="mt-6 divide-y divide-border">
                {logs.length === 0 && (
                    <p
                        data-testid="logs-empty"
                        className="text-sm text-muted-foreground py-6"
                    >
                        No entries yet.
                    </p>
                )}
                {logs.map((l) => (
                    <div
                        key={l.id}
                        data-testid={`log-row-${l.id}`}
                        className="flex items-center justify-between py-3 text-sm"
                    >
                        <div className="flex items-center gap-3">
                            <Badge
                                variant={
                                    l.type === "supplement"
                                        ? "default"
                                        : "secondary"
                                }
                            >
                                {l.type}
                            </Badge>
                            <span className="font-medium">{l.item}</span>
                            {l.dosage && (
                                <span className="text-muted-foreground">
                                    · {l.dosage}
                                </span>
                            )}
                            <span className="text-muted-foreground">
                                {l.logged_date}
                            </span>
                        </div>
                        <Button
                            data-testid={`log-delete-${l.id}`}
                            variant="ghost"
                            size="icon"
                            onClick={() => remove(l)}
                        >
                            <Trash2 className="w-4 h-4" />
                        </Button>
                    </div>
                ))}
            </div>
        </Card>
    );
}

export default function Diet() {
    const [latest, setLatest] = useState(null);
    const [logs, setLogs] = useState([]);

    useEffect(() => {
        api.get("/diet/recommend/latest").then((r) => {
            if (r.data && r.data.response) setLatest(r.data);
        });
        api.get("/diet/logs").then((r) => setLogs(r.data)).catch(() => {});
    }, []);

    return (
        <div data-testid="diet-page" className="space-y-10">
            <div>
                <div className="label-caps mb-2">diet & supplements</div>
                <h1 className="font-display text-4xl sm:text-5xl font-light tracking-tight">
                    Fuel the network.
                </h1>
                <p className="text-muted-foreground mt-3 max-w-xl">
                    Get personalized brain-boosting food and supplement
                    protocols from Claude, then log daily intake.
                </p>
            </div>

            <RecommendationPanel
                latest={latest}
                onGenerated={(data) => setLatest({ response: data })}
                currentLogs={logs}
            />

            <LogPanel onChange={setLogs} />
        </div>
    );
}
