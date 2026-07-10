import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { Building2 } from "lucide-react";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";

/**
 * Handles the OAuth / email-signup callback. Supabase's `detectSessionInUrl`
 * auto-processes the tokens in the URL fragment; we just wait for the session
 * to appear and then redirect into the app (or the reset page for recovery).
 */
export default function AuthCallback() {
  const navigate = useNavigate();

  useEffect(() => {
    let mounted = true;

    // If the URL contains a `type=recovery` marker, forward to /reset-password
    const url = new URL(window.location.href);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const type = url.searchParams.get("type") || hash.get("type");
    if (type === "recovery") {
      navigate("/reset-password", { replace: true });
      return;
    }

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (session) {
        toast.success("Signed in");
        navigate("/app", { replace: true });
      }
    });

    // Also poll once — if the session is already there when we arrive
    supabase.auth.getSession().then(({ data }) => {
      if (mounted && data.session) {
        navigate("/app", { replace: true });
      }
    });

    const timeout = setTimeout(() => {
      if (!mounted) return;
      supabase.auth.getSession().then(({ data }) => {
        if (!data.session && mounted) {
          toast.error("Sign-in link is invalid or has expired");
          navigate("/login", { replace: true });
        }
      });
    }, 6000);

    return () => {
      mounted = false;
      clearTimeout(timeout);
      sub?.subscription?.unsubscribe?.();
    };
  }, [navigate]);

  return (
    <div className="min-h-screen grid place-items-center bg-[#F8FAFC]" data-testid="auth-callback">
      <div className="flex flex-col items-center gap-4">
        <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-sky-600 to-teal-700 grid place-items-center text-white">
          <Building2 className="h-6 w-6" />
        </div>
        <div className="text-slate-700 text-sm">Signing you in…</div>
      </div>
      <Toaster position="top-right" richColors />
    </div>
  );
}
