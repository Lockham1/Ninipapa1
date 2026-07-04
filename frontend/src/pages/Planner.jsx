import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from "@/components/ui/tabs";
import { Trash2, Plus, Target } from "lucide-react";
import { toast } from "sonner";

const CATEGORIES = [
    "training",
    "diet",
    "supplement",
    "sleep",
    "meditation",
    "other",
];

function todayIso() {
    return new Date().toISOString().slice(0, 10);
}

function TasksPanel() {
    const [date, setDate] = useState(todayIso());
    const [tasks, setTasks] = useState([]);
    const [title, setTitle] = useState("");
    const [category, setCategory] = useState("training");

    const load = async () => {
        const r = await api.get("/tasks", { params: { date } });
        setTasks(r.data);
    };

    useEffect(() => {
        load();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [date]);

    const add = async (e) => {
        e.preventDefault();
        if (!title.trim()) return;
        await api.post("/tasks", {
            title: title.trim(),
            category,
            scheduled_date: date,
        });
        setTitle("");
        toast.success("Task added");
        load();
    };

    const toggle = async (t) => {
        await api.patch(`/tasks/${t.id}`, { completed: !t.completed });
        load();
    };

    const remove = async (t) => {
        await api.delete(`/tasks/${t.id}`);
        toast.success("Task removed");
        load();
    };

    return (
        <div className="space-y-6">
            <Card className="p-6 border-border">
                <div className="flex items-end justify-between gap-4 flex-wrap mb-4">
                    <div>
                        <div className="label-caps">daily plan</div>
                        <h3 className="font-display text-2xl font-medium mt-1">
                            Tasks for {date}
                        </h3>
                    </div>
                    <Input
                        data-testid="planner-date"
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        className="max-w-[180px]"
                    />
                </div>

                <form
                    onSubmit={add}
                    data-testid="task-form"
                    className="flex gap-2 flex-wrap"
                >
                    <Input
                        data-testid="task-title-input"
                        placeholder="e.g. 15-min meditation"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="flex-1 min-w-[200px]"
                    />
                    <Select value={category} onValueChange={setCategory}>
                        <SelectTrigger
                            data-testid="task-category-trigger"
                            className="w-[160px]"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {CATEGORIES.map((c) => (
                                <SelectItem
                                    key={c}
                                    value={c}
                                    data-testid={`task-category-${c}`}
                                >
                                    {c}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <Button data-testid="task-add-button" type="submit">
                        <Plus className="w-4 h-4 mr-1" /> Add
                    </Button>
                </form>

                <div className="mt-6 divide-y divide-border">
                    {tasks.length === 0 && (
                        <p
                            data-testid="tasks-empty"
                            className="text-sm text-muted-foreground py-6"
                        >
                            No tasks scheduled for this day.
                        </p>
                    )}
                    {tasks.map((t) => (
                        <div
                            key={t.id}
                            data-testid={`task-row-${t.id}`}
                            className="flex items-center justify-between py-3 gap-3"
                        >
                            <label className="flex items-center gap-3 flex-1 cursor-pointer">
                                <Checkbox
                                    checked={t.completed}
                                    onCheckedChange={() => toggle(t)}
                                    data-testid={`task-check-${t.id}`}
                                />
                                <span
                                    className={
                                        t.completed
                                            ? "line-through text-muted-foreground"
                                            : ""
                                    }
                                >
                                    {t.title}
                                </span>
                                <span className="label-caps ml-2">
                                    {t.category}
                                </span>
                            </label>
                            <Button
                                data-testid={`task-delete-${t.id}`}
                                variant="ghost"
                                size="icon"
                                onClick={() => remove(t)}
                            >
                                <Trash2 className="w-4 h-4" />
                            </Button>
                        </div>
                    ))}
                </div>
            </Card>
        </div>
    );
}

function GoalsPanel() {
    const [goals, setGoals] = useState([]);
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [milestones, setMilestones] = useState("");
    const [targetDate, setTargetDate] = useState("");

    const load = async () => {
        const r = await api.get("/goals");
        setGoals(r.data);
    };

    useEffect(() => {
        load();
    }, []);

    const add = async (e) => {
        e.preventDefault();
        if (!title.trim()) return;
        const ms = milestones
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean);
        await api.post("/goals", {
            title: title.trim(),
            description: description.trim(),
            target_date: targetDate || null,
            milestones: ms,
        });
        setTitle("");
        setDescription("");
        setMilestones("");
        setTargetDate("");
        toast.success("Goal created");
        load();
    };

    const toggleMilestone = async (goal, mIdx) => {
        const next = goal.milestones.map((m, i) =>
            i === mIdx ? { ...m, completed: !m.completed } : m,
        );
        await api.patch(`/goals/${goal.id}`, { milestones: next });
        load();
    };

    const remove = async (g) => {
        await api.delete(`/goals/${g.id}`);
        toast.success("Goal removed");
        load();
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="p-6 border-border lg:col-span-1">
                <div className="label-caps">create</div>
                <h3 className="font-display text-2xl font-medium mt-1 mb-4">
                    New goal
                </h3>
                <form onSubmit={add} data-testid="goal-form" className="space-y-3">
                    <Input
                        data-testid="goal-title"
                        placeholder="e.g. Improve working memory"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                    />
                    <Input
                        data-testid="goal-description"
                        placeholder="Description (optional)"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                    />
                    <Input
                        data-testid="goal-target-date"
                        type="date"
                        value={targetDate}
                        onChange={(e) => setTargetDate(e.target.value)}
                    />
                    <textarea
                        data-testid="goal-milestones"
                        placeholder={
                            "Milestones, one per line\ne.g. Complete 20 memory sessions"
                        }
                        value={milestones}
                        onChange={(e) => setMilestones(e.target.value)}
                        className="w-full min-h-[120px] rounded-md border border-border bg-transparent p-3 text-sm"
                    />
                    <Button
                        data-testid="goal-submit"
                        type="submit"
                        className="w-full"
                    >
                        <Target className="w-4 h-4 mr-1" /> Create goal
                    </Button>
                </form>
            </Card>

            <div className="lg:col-span-2 space-y-4">
                {goals.length === 0 && (
                    <Card
                        data-testid="goals-empty"
                        className="p-6 text-sm text-muted-foreground border-border"
                    >
                        No goals yet. Create one to start tracking milestones.
                    </Card>
                )}
                {goals.map((g) => {
                    const done = g.milestones.filter((m) => m.completed).length;
                    const total = g.milestones.length || 1;
                    const pct = Math.round(
                        (done / (g.milestones.length || 1)) * 100,
                    );
                    return (
                        <Card
                            key={g.id}
                            data-testid={`goal-${g.id}`}
                            className="p-6 border-border"
                        >
                            <div className="flex items-start justify-between gap-4">
                                <div>
                                    <h4 className="font-display text-xl font-medium">
                                        {g.title}
                                    </h4>
                                    {g.description && (
                                        <p className="text-sm text-muted-foreground mt-1">
                                            {g.description}
                                        </p>
                                    )}
                                    {g.target_date && (
                                        <div className="label-caps mt-2">
                                            target · {g.target_date}
                                        </div>
                                    )}
                                </div>
                                <Button
                                    data-testid={`goal-delete-${g.id}`}
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => remove(g)}
                                >
                                    <Trash2 className="w-4 h-4" />
                                </Button>
                            </div>

                            <div className="mt-4">
                                <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                                    <span>
                                        {done}/{g.milestones.length} milestones
                                    </span>
                                    <span>{pct}%</span>
                                </div>
                                <div className="h-2 bg-muted rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-primary transition-all"
                                        style={{
                                            width: `${(done / total) * 100}%`,
                                        }}
                                    />
                                </div>
                            </div>

                            <div className="mt-4 space-y-2">
                                {g.milestones.map((m, idx) => (
                                    <label
                                        key={m.id}
                                        className="flex items-center gap-3 text-sm cursor-pointer"
                                    >
                                        <Checkbox
                                            checked={m.completed}
                                            onCheckedChange={() =>
                                                toggleMilestone(g, idx)
                                            }
                                            data-testid={`milestone-${g.id}-${idx}`}
                                        />
                                        <span
                                            className={
                                                m.completed
                                                    ? "line-through text-muted-foreground"
                                                    : ""
                                            }
                                        >
                                            {m.title}
                                        </span>
                                    </label>
                                ))}
                            </div>
                        </Card>
                    );
                })}
            </div>
        </div>
    );
}

export default function Planner() {
    return (
        <div data-testid="planner-page" className="space-y-8">
            <div>
                <div className="label-caps mb-2">planning</div>
                <h1 className="font-display text-4xl sm:text-5xl font-light tracking-tight">
                    Structure the brain.
                </h1>
                <p className="text-muted-foreground mt-3 max-w-xl">
                    Daily tasks and long-form goals with milestone tracking.
                </p>
            </div>

            <Tabs defaultValue="tasks" data-testid="planner-tabs">
                <TabsList>
                    <TabsTrigger value="tasks" data-testid="tab-tasks">
                        Daily tasks
                    </TabsTrigger>
                    <TabsTrigger value="goals" data-testid="tab-goals">
                        Goals & milestones
                    </TabsTrigger>
                </TabsList>
                <TabsContent value="tasks" className="mt-6">
                    <TasksPanel />
                </TabsContent>
                <TabsContent value="goals" className="mt-6">
                    <GoalsPanel />
                </TabsContent>
            </Tabs>
        </div>
    );
}
