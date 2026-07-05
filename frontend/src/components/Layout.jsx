import { NavLink, Outlet } from "react-router-dom";
import {
    LayoutDashboard,
    Brain,
    Calendar,
    Leaf,
    Sparkles,
    LogIn,
    LogOut,
} from "lucide-react";
import { Toaster } from "sonner";
import { useAuth } from "@/lib/AuthContext";

const NAV = [
    { to: "/", label: "Dashboard", icon: LayoutDashboard, testId: "nav-dashboard" },
    { to: "/training", label: "Training", icon: Brain, testId: "nav-training" },
    { to: "/planner", label: "Planner", icon: Calendar, testId: "nav-planner" },
    { to: "/diet", label: "Diet & Supplements", icon: Leaf, testId: "nav-diet" },
];

export default function Layout() {
    const { user, login, logout } = useAuth();
    return (
        <div className="min-h-screen bg-background">
            <header
                data-testid="app-header"
                className="sticky top-0 z-50 backdrop-blur-xl bg-background/80 border-b border-border"
            >
                <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-primary text-primary-foreground grid place-items-center">
                            <Sparkles className="w-5 h-5" aria-hidden="true" />
                        </div>
                        <div>
                            <div className="font-display text-lg font-medium tracking-tight">
                                NeuroBoost
                            </div>
                            <div className="label-caps mt-0.5">
                                cognitive lab
                            </div>
                        </div>
                    </div>
                    <nav
                        data-testid="primary-nav"
                        className="hidden md:flex items-center gap-1"
                    >
                        {NAV.map((n) => (
                            <NavLink
                                key={n.to}
                                to={n.to}
                                end={n.to === "/"}
                                data-testid={n.testId}
                                className={({ isActive }) =>
                                    [
                                        "px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2",
                                        isActive
                                            ? "bg-foreground text-background"
                                            : "text-foreground/70 hover:text-foreground hover:bg-muted",
                                    ].join(" ")
                                }
                            >
                                <n.icon className="w-4 h-4" aria-hidden="true" />
                                {n.label}
                            </NavLink>
                        ))}
                        {user ? (
                            <div className="flex items-center gap-2 ml-2 pl-3 border-l border-border">
                                {user.picture ? (
                                    <img
                                        src={user.picture}
                                        alt={user.name}
                                        data-testid="user-avatar"
                                        className="w-7 h-7 rounded-full border border-border"
                                    />
                                ) : (
                                    <div className="w-7 h-7 rounded-full bg-accent grid place-items-center text-xs font-medium">
                                        {(user.name || user.email || "?").charAt(0).toUpperCase()}
                                    </div>
                                )}
                                <span
                                    data-testid="user-name"
                                    className="text-sm max-w-[100px] truncate"
                                >
                                    {user.name?.split(" ")[0] || user.email}
                                </span>
                                <button
                                    data-testid="logout-button"
                                    onClick={logout}
                                    className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                                    aria-label="Log out"
                                >
                                    <LogOut className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        ) : (
                            <button
                                data-testid="login-button"
                                onClick={login}
                                className="ml-2 px-3 py-2 rounded-md text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors flex items-center gap-2"
                            >
                                <LogIn className="w-4 h-4" />
                                Sign in
                            </button>
                        )}
                    </nav>
                </div>
                <nav
                    data-testid="mobile-nav"
                    className="md:hidden flex justify-around border-t border-border bg-background/95"
                >
                    {NAV.map((n) => (
                        <NavLink
                            key={n.to}
                            to={n.to}
                            end={n.to === "/"}
                            data-testid={`${n.testId}-mobile`}
                            className={({ isActive }) =>
                                [
                                    "flex-1 py-3 flex flex-col items-center gap-1 text-xs",
                                    isActive
                                        ? "text-primary"
                                        : "text-muted-foreground",
                                ].join(" ")
                            }
                        >
                            <n.icon className="w-4 h-4" aria-hidden="true" />
                            {n.label.split(" ")[0]}
                        </NavLink>
                    ))}
                </nav>
            </header>
            <main className="max-w-7xl mx-auto px-6 py-10">
                <Outlet />
            </main>
            <Toaster position="top-right" richColors />
        </div>
    );
}
