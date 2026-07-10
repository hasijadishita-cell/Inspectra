import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { LogOut } from "lucide-react";
import { useNavigate } from "react-router-dom";

export default function SettingsPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="max-w-2xl space-y-6" data-testid="settings-page">
      <div>
        <div className="text-xs uppercase tracking-[0.2em] font-bold text-slate-500">Settings</div>
        <h1 className="mt-2 font-display text-3xl md:text-4xl font-semibold text-slate-900 tracking-tight">Account</h1>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/70 card-shadow p-6 space-y-4">
        <div>
          <div className="text-[10px] uppercase tracking-[0.2em] font-bold text-slate-500">Full name</div>
          <div className="mt-1 text-slate-900 font-medium">{user?.name}</div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-[0.2em] font-bold text-slate-500">Email</div>
          <div className="mt-1 text-slate-900 font-medium">{user?.email}</div>
        </div>
        <div className="pt-4 border-t border-slate-100">
          <Button
            variant="outline"
            className="text-rose-700 border-rose-200 hover:bg-rose-50"
            onClick={async () => { await signOut(); navigate("/login"); }}
            data-testid="settings-logout-button"
          >
            <LogOut className="h-4 w-4 mr-2" /> Sign out
          </Button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/70 card-shadow p-6">
        <h3 className="font-display text-lg font-medium text-slate-900">About</h3>
        <p className="mt-1 text-sm text-slate-500">
          Inspectra is an AI-assisted property inspection platform. AI findings are suggestions and require human confirmation before appearing in exported reports.
        </p>
      </div>
    </div>
  );
}
