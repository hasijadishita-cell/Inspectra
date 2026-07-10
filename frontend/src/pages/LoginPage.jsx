import { useState } from "react";
import { Link, useNavigate, Navigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import GoogleSignInButton from "@/components/GoogleSignInButton";

export default function LoginPage() {
  const { signInWithPassword, user } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/app" replace />;

  const onSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await signInWithPassword(email, password);
      toast.success("Welcome back!");
      navigate("/app");
    } catch (err) {
      toast.error(err?.message || "Sign in failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-white">
      <div className="relative hidden lg:flex bg-slate-900 text-white overflow-hidden">
        <div className="absolute inset-0 bg-grain opacity-40" />
        <div className="relative z-10 flex flex-col justify-between p-12 w-full">
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-lg bg-white/10 backdrop-blur-lg grid place-items-center">
              <Building2 className="h-5 w-5" />
            </div>
            <div className="font-display text-xl font-semibold">Inspectra</div>
          </div>
          <div>
            <h1 className="font-display text-4xl xl:text-5xl font-semibold tracking-tight leading-tight">
              Ship inspection<br />reports in minutes,<br /> not hours.
            </h1>
            <p className="mt-6 text-slate-300 max-w-md text-base leading-relaxed">
              Room-by-room checklists, photo evidence, AI-assisted findings and a clean PDF export.
              Built for property managers, agents and inspectors.
            </p>
          </div>
          <div className="text-xs uppercase tracking-[0.2em] font-bold text-slate-400">
            Property Inspection OS
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-sm">
          <div className="lg:hidden flex items-center gap-2 mb-8">
            <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-sky-600 to-teal-700 grid place-items-center text-white">
              <Building2 className="h-5 w-5" />
            </div>
            <div className="font-display text-xl font-semibold">Inspectra</div>
          </div>
          <div className="text-xs uppercase tracking-[0.2em] font-bold text-slate-500 mb-2">Sign in</div>
          <h2 className="font-display text-3xl font-semibold text-slate-900 tracking-tight">Welcome back</h2>
          <p className="mt-2 text-slate-500 text-sm">Continue where you left off.</p>

          <form onSubmit={onSubmit} className="mt-8 space-y-4">
            <GoogleSignInButton testId="login-google-button" />
            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-slate-200" /></div>
              <div className="relative flex justify-center"><span className="bg-white px-3 text-[10px] uppercase tracking-[0.2em] font-bold text-slate-400">or with email</span></div>
            </div>
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                data-testid="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1"
                placeholder="you@example.com"
              />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <Link to="/forgot-password" className="text-xs text-sky-600 hover:text-sky-700 font-medium" data-testid="link-forgot-password">
                  Forgot password?
                </Link>
              </div>
              <Input
                id="password"
                data-testid="login-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1"
              />
            </div>
            <Button
              data-testid="login-submit"
              type="submit"
              disabled={busy}
              className="w-full h-11 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-medium"
            >
              {busy ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          <p className="mt-6 text-sm text-slate-500">
            New to Inspectra?{" "}
            <Link to="/register" className="text-sky-600 hover:text-sky-700 font-medium" data-testid="link-register">
              Create an account
            </Link>
          </p>
        </div>
      </div>
      <Toaster position="top-right" richColors />
    </div>
  );
}
