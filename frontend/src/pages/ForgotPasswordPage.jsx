import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Building2, Mail, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";

export default function ForgotPasswordPage() {
  const { sendPasswordReset, user } = useAuth();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  if (user) return <Navigate to="/app" replace />;

  const onSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await sendPasswordReset(email);
      setSent(true);
      toast.success("If that email exists, a reset link has been sent.");
    } catch (err) {
      // Supabase always returns success for anti-enumeration; if we're here it's a real error.
      toast.error(err?.message || "Could not send reset email");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid place-items-center bg-white px-6 py-16" data-testid="forgot-password-page">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2 mb-8">
          <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-sky-600 to-teal-700 grid place-items-center text-white">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="font-display text-xl font-semibold">Inspectra</div>
        </div>

        <Link to="/login" className="text-xs text-slate-500 hover:text-slate-900 flex items-center gap-1 mb-4" data-testid="back-to-login">
          <ArrowLeft className="h-3 w-3" /> Back to sign in
        </Link>

        <div className="text-xs uppercase tracking-[0.2em] font-bold text-slate-500 mb-2">Reset password</div>
        <h2 className="font-display text-3xl font-semibold text-slate-900 tracking-tight">Forgot your password?</h2>
        <p className="mt-2 text-slate-500 text-sm">
          Enter the email associated with your account and we&#39;ll send you a secure link to reset your password.
        </p>

        {sent ? (
          <div className="mt-8 rounded-xl border border-emerald-200 bg-emerald-50 p-5" data-testid="reset-email-sent">
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-lg bg-emerald-100 text-emerald-700 grid place-items-center flex-shrink-0">
                <Mail className="h-5 w-5" />
              </div>
              <div>
                <div className="font-medium text-emerald-900">Check your inbox</div>
                <div className="mt-1 text-sm text-emerald-800">
                  If an account exists for <span className="font-medium">{email}</span>, you&#39;ll receive an email with a reset link in a moment.
                </div>
              </div>
            </div>
            <div className="mt-4 flex gap-2">
              <Button type="button" variant="outline" onClick={() => { setSent(false); setEmail(""); }} data-testid="send-another-reset">Send to another email</Button>
              <Link to="/login"><Button type="button" className="bg-sky-600 hover:bg-sky-700 text-white">Back to sign in</Button></Link>
            </div>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-8 space-y-4">
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                data-testid="forgot-email-input"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1"
                placeholder="you@example.com"
              />
            </div>
            <Button
              data-testid="send-reset-button"
              type="submit"
              disabled={busy || !email.trim()}
              className="w-full h-11 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-medium"
            >
              {busy ? "Sending…" : "Send reset link"}
            </Button>
          </form>
        )}

        <p className="mt-6 text-xs text-slate-500">
          Remembered your password?{" "}
          <Link to="/login" className="text-sky-600 hover:text-sky-700 font-medium">Sign in</Link>
        </p>
      </div>
      <Toaster position="top-right" richColors />
    </div>
  );
}
