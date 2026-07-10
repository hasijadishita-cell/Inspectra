import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { api, setToken, formatApiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import { Building2 } from "lucide-react";

// REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS,
// THIS BREAKS THE AUTH. The AuthCallback simply exchanges the session_id present
// in the URL hash for our own JWT, then navigates to /app.

export default function AuthCallback() {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const processed = useRef(false);

  useEffect(() => {
    if (processed.current) return;
    processed.current = true;

    const hash = window.location.hash || "";
    const match = hash.match(/session_id=([^&]+)/);
    const sessionId = match ? decodeURIComponent(match[1]) : null;

    (async () => {
      if (!sessionId) {
        toast.error("Missing Google session id");
        navigate("/login", { replace: true });
        return;
      }
      try {
        const { data } = await api.post("/auth/google/session", { session_id: sessionId });
        setToken(data.token);
        await refreshUser({ id: data.id, email: data.email, name: data.name, picture: data.picture });
        toast.success("Signed in with Google");
        // Clean the URL hash and land on /app
        window.history.replaceState(null, "", "/app");
        navigate("/app", { replace: true });
      } catch (err) {
        toast.error(formatApiError(err));
        navigate("/login", { replace: true });
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen grid place-items-center bg-[#F8FAFC]" data-testid="auth-callback">
      <div className="flex flex-col items-center gap-4">
        <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-sky-600 to-teal-700 grid place-items-center text-white">
          <Building2 className="h-6 w-6" />
        </div>
        <div className="text-slate-700 text-sm">Signing you in…</div>
      </div>
    </div>
  );
}
