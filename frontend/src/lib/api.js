import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

export const api = axios.create({
    baseURL: API,
    headers: { "Content-Type": "application/json" },
    withCredentials: true,
});

export const MODULES = {
    memory: { label: "Memory", color: "hsl(var(--chart-1))" },
    attention: { label: "Attention", color: "hsl(var(--chart-2))" },
    problem_solving: { label: "Problem Solving", color: "hsl(var(--chart-3))" },
    n_back: { label: "N-Back", color: "hsl(var(--chart-4))" },
    dual_n_back: { label: "Dual N-Back", color: "hsl(var(--chart-5))" },
};
