import { BrowserRouter, Routes, Route } from "react-router-dom";
import "@/App.css";
import Layout from "@/components/Layout";
import OnboardingBaseline, {
    useBaselineGate,
} from "@/components/OnboardingBaseline";
import Dashboard from "@/pages/Dashboard";
import Training from "@/pages/Training";
import Planner from "@/pages/Planner";
import Diet from "@/pages/Diet";
import MemoryGame from "@/pages/games/MemoryGame";
import ReactionGame from "@/pages/games/ReactionGame";
import PuzzleGame from "@/pages/games/PuzzleGame";
import NBackGame from "@/pages/games/NBackGame";
import DualNBackGame from "@/pages/games/DualNBackGame";

export default function App() {
    const [baselineNeeded, dismissBaseline] = useBaselineGate();
    return (
        <div className="App" data-testid="app-root">
            {baselineNeeded && (
                <OnboardingBaseline onComplete={dismissBaseline} />
            )}
            <BrowserRouter>
                <Routes>
                    <Route element={<Layout />}>
                        <Route index element={<Dashboard />} />
                        <Route path="/training" element={<Training />} />
                        <Route path="/training/memory" element={<MemoryGame />} />
                        <Route path="/training/attention" element={<ReactionGame />} />
                        <Route path="/training/problem-solving" element={<PuzzleGame />} />
                        <Route path="/training/n-back" element={<NBackGame />} />
                        <Route path="/training/dual-n-back" element={<DualNBackGame />} />
                        <Route path="/planner" element={<Planner />} />
                        <Route path="/diet" element={<Diet />} />
                    </Route>
                </Routes>
            </BrowserRouter>
        </div>
    );
}
