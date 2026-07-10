import { useMemo, useState } from "react";
import { Link, useNavigate, Navigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Building2, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import GoogleSignInButton from "@/components/GoogleSignInButton";
import PasswordStrength from "@/components/PasswordStrength";

export default function RegisterPage() {
  const { signUpWithPassword, user } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/app" replace />;

  const onSubmit = async (e) => {
    e.preventDefault();
    const trimmed = (password || "").trim();
    if (trimmed.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    setBusy(true);
    try {
      const result = await signUpWithPassword(name, email, password);
      if (result?.session) {
        toast.success("Account created — welcome to Inspectra");
        navigate("/app");
      } else {
        // Email confirmation required
        toast.success("Account created! Please check your inbox to confirm your email.");
        navigate("/login");
      }
    } catch (err) {
      toast.error(err?.message || "Sign up failed");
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
            <div className="text-xs uppercase tracking-[0.2em] font-bold text-teal-300 mb-3">Free forever plan</div>
            <h1 className="font-display text-4xl xl:text-5xl font-semibold tracking-tight leading-tight">
              Get your first report<br /> out today.
            </h1>
            <p className="mt-6 text-slate-300 max-w-md text-base leading-relaxed">
              We&#39;ll seed a sample inspection into your account so you can explore the full workflow — from rooms to PDF export — in under two minutes.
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
          <div className="text-xs uppercase tracking-[0.2em] font-bold text-slate-500 mb-2">Create account</div>
          <h2 className="font-display text-3xl font-semibold text-slate-900 tracking-tight">Start inspecting</h2>
          <p className="mt-2 text-slate-500 text-sm">No credit card required.</p>

          <form onSubmit={onSubmit} className="mt-8 space-y-4">
            <GoogleSignInButton testId="register-google-button" label="Sign up with Google" />
            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-slate-200" /></div>
              <div className="relative flex justify-center"><span className="bg-white px-3 text-[10px] uppercase tracking-[0.2em] font-bold text-slate-400">or with email</span></div>
            </div>
            <div>
              <Label htmlFor="name">Full name</Label>
              <Input id="name" data-testid="register-name" required value={name} onChange={(e) => setName(e.target.value)} className="mt-1" placeholder="Alex Rivera" />
            </div>
            <div>
              <Label htmlFor="email">Email</Label>
              <Input id="email" data-testid="register-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1" placeholder="you@example.com" />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <Input id="password" data-testid="register-password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1" />
              <PasswordStrength password={password} />
            </div>
            <Button data-testid="register-submit" type="submit" disabled={busy} className="w-full h-11 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-medium">
              {busy ? "Creating account…" : "Create account"}
            </Button>
          </form>

          <p className="mt-6 text-sm text-slate-500">
            Already have an account?{" "}
            <Link to="/login" className="text-sky-600 hover:text-sky-700 font-medium" data-testid="link-login">
              Sign in
            </Link>
          </p>
        </div>
      </div>
      <Toaster position="top-right" richColors />
    </div>
  );
}
