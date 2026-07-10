import { useMemo } from "react";
import { Check, X } from "lucide-react";

export default function PasswordStrength({ password = "" }) {
  const rules = useMemo(() => {
    const p = password || "";
    return [
      { label: "At least 8 characters", ok: p.length >= 8 },
      { label: "Contains a letter", ok: /[a-zA-Z]/.test(p) },
      { label: "Contains a number", ok: /\d/.test(p) },
      { label: "Contains a symbol (recommended)", ok: /[^a-zA-Z0-9]/.test(p), optional: true },
    ];
  }, [password]);

  const strength = useMemo(() => {
    const req = rules.filter((r) => !r.optional);
    const passed = req.filter((r) => r.ok).length;
    const bonus = rules.find((r) => r.optional && r.ok) ? 1 : 0;
    const score = Math.min(4, passed + bonus);
    return { score, label: ["", "Weak", "Fair", "Good", "Strong"][score] };
  }, [rules]);

  if (!password) return null;

  const color = ["", "bg-rose-500", "bg-amber-500", "bg-sky-500", "bg-emerald-500"][strength.score];

  return (
    <div className="mt-2" data-testid="password-strength">
      <div className="flex items-center gap-2">
        <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
          <div className={`h-full transition-all ${color}`} style={{ width: `${(strength.score / 4) * 100}%` }} />
        </div>
        <span className="text-xs font-medium text-slate-600" data-testid="password-strength-label">{strength.label}</span>
      </div>
      <ul className="mt-2 space-y-1 text-xs">
        {rules.map((r) => (
          <li key={r.label} className={`flex items-center gap-1.5 ${r.ok ? "text-emerald-700" : "text-slate-500"}`}>
            {r.ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
            {r.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
