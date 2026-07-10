import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";
import { Building2, CheckCircle2, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import PasswordStrength from "@/components/PasswordStrength";

export default function ResetPasswordPage() {
  const { updatePassword, signOut } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  // Supabase emits `PASSWORD_RECOVERY` when the user arrives from the reset link.
  useEffect(() => {
    let mounted = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (mounted && data?.session) setReady(true);
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === "PASSWORD_RECOVERY" || (event === "SIGNED_IN" && session)) {
        setReady(true);
      }
    });

    // If after 4 seconds no session is set, the link is likely invalid/expired.
    const t = setTimeout(() => {
      if (mounted && !ready) {
        supabase.auth.getSession().then(({ data }) => {
          if (!data?.session && mounted) {
            setError("This reset link is invalid or has expired. Please request a new one.");
          }
        });
      }
    }, 4000);

    return () => {
      mounted = false;
      clearTimeout(t);
      sub?.subscription?.unsubscribe?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSubmit = async (e) => {
    e.preventDefault();
    const p = (password || "").trim();
    if (p.length < 8) return toast.error("Password must be at least 8 characters");
    if (p !== (confirm || "").trim()) return toast.error("Passwords do not match");
    setBusy(true);
    try {
      await updatePassword(p);
      setDone(true);
      toast.success("Password updated");
      // Sign out so the user logs in with the new password (clean state)
      await signOut();
      setTimeout(() => navigate("/login", { replace: true }), 1800);
    } catch (err) {
      toast.error(err?.message || "Could not update password");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid place-items-center bg-white px-6 py-16" data-testid="reset-password-page">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2 mb-8">
          <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-sky-600 to-teal-700 grid place-items-center text-white">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="font-display text-xl font-semibold">Inspectra</div>
        </div>

        <div className="text-xs uppercase tracking-[0.2em] font-bold text-slate-500 mb-2">Set new password</div>
        <h2 className="font-display text-3xl font-semibold text-slate-900 tracking-tight">Choose a new password</h2>
        <p className="mt-2 text-slate-500 text-sm">Use at least 8 characters. You&#39;ll be signed in with the new password immediately.</p>

        {error && (
          <div className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800" data-testid="reset-link-invalid">
            {error}
            <div className="mt-3">
              <Link to="/forgot-password"><Button size="sm" className="bg-rose-600 hover:bg-rose-700 text-white">Request a new link</Button></Link>
            </div>
          </div>
        )}

        {done ? (
          <div className="mt-8 rounded-xl border border-emerald-200 bg-emerald-50 p-5" data-testid="reset-success">
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-lg bg-emerald-100 text-emerald-700 grid place-items-center flex-shrink-0">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <div className="font-medium text-emerald-900">Password updated</div>
                <div className="mt-1 text-sm text-emerald-800">Redirecting you to sign in…</div>
              </div>
            </div>
          </div>
        ) : (
          !error && (
            <form onSubmit={onSubmit} className="mt-8 space-y-4">
              <div>
                <Label htmlFor="new-password">New password</Label>
                <Input
                  id="new-password"
                  data-testid="reset-new-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1"
                />
                <PasswordStrength password={password} />
              </div>
              <div>
                <Label htmlFor="confirm-password">Confirm new password</Label>
                <Input
                  id="confirm-password"
                  data-testid="reset-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className="mt-1"
                />
                {confirm && password && confirm !== password && (
                  <p className="mt-1 text-xs text-rose-600" data-testid="password-mismatch">Passwords do not match</p>
                )}
              </div>
              <Button
                data-testid="reset-submit"
                type="submit"
                disabled={busy || !password || !confirm || (!ready && !error)}
                className="w-full h-11 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-medium"
              >
                <KeyRound className="h-4 w-4 mr-2" />
                {busy ? "Updating…" : "Update password"}
              </Button>
              {!ready && !error && (
                <p className="text-xs text-slate-500 text-center" data-testid="reset-waiting">
                  Waiting for reset link session…
                </p>
              )}
            </form>
          )
        )}
      </div>
      <Toaster position="top-right" richColors />
    </div>
  );
}
