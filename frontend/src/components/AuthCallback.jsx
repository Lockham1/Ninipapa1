import { useEffect, useRef } from "react";
import axios from "axios";
import { useAuth } from "@/lib/AuthContext";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

export default function AuthCallback() {
    const { setUser } = useAuth();
    const processed = useRef(false);

    useEffect(() => {
        if (processed.current) return;
        processed.current = true;

        const hash = window.location.hash;
        const match = hash.match(/session_id=([^&]+)/);
        if (!match) {
            window.location.replace("/");
            return;
        }
        const sessionId = decodeURIComponent(match[1]);

        (async () => {
            try {
                const r = await axios.post(
                    `${BACKEND_URL}/api/auth/session`,
                    null,
                    {
                        headers: { "X-Session-ID": sessionId },
                        withCredentials: true,
                    },
                );
                setUser({
                    user_id: r.data.user_id,
                    email: r.data.email,
                    name: r.data.name,
                    picture: r.data.picture,
                });
            } catch (e) {
                // Fall through to dashboard as guest
            } finally {
                // Strip fragment and land on dashboard
                window.location.replace("/");
            }
        })();
    }, [setUser]);

    return (
        <div
            data-testid="auth-callback"
            className="min-h-screen grid place-items-center bg-background text-muted-foreground text-sm"
        >
            Signing you in…
        </div>
    );
}
