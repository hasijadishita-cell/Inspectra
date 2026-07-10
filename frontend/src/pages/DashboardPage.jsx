import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, formatApiError } from "@/lib/api";
import { format } from "date-fns";
import { Plus, ClipboardList, PenSquare, CheckCircle2, ArrowRight, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import StatusBadge from "@/components/StatusBadge";

function StatCard({ icon: Icon, label, value, tint, testid }) {
  return (
    <div data-testid={testid} className="bg-white rounded-xl border border-slate-200/70 p-5 card-shadow card-shadow-hover">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[10px] uppercase tracking-[0.2em] font-bold text-slate-500">{label}</div>
          <div className="mt-3 font-display text-3xl font-semibold text-slate-900 tracking-tight">{value}</div>
        </div>
        <div className={`h-10 w-10 rounded-lg grid place-items-center ${tint}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState({ total: 0, Draft: 0, "In Progress": 0, Completed: 0 });
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [s, list] = await Promise.all([
          api.get("/inspections/stats"),
          api.get("/inspections"),
        ]);
        setStats(s.data);
        setItems(list.data);
      } catch (err) {
        toast.error(formatApiError(err));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const recent = items.slice(0, 5);

  return (
    <div className="space-y-8" data-testid="dashboard-page">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-[0.2em] font-bold text-slate-500">Dashboard</div>
          <h1 className="mt-2 font-display text-3xl md:text-4xl font-semibold text-slate-900 tracking-tight">
            Hello, {user?.name?.split(" ")[0]} 
          </h1>
          <p className="mt-2 text-slate-500 text-sm">Here&#39;s a snapshot of your inspections.</p>
        </div>
        <Link to="/app/inspections/new">
          <Button data-testid="create-new-inspection-button" className="h-11 px-5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-medium">
            <Plus className="h-4 w-4 mr-2" /> Create New Inspection
          </Button>
        </Link>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard testid="stat-total" icon={ClipboardList} label="Total" value={stats.total} tint="bg-slate-100 text-slate-700" />
        <StatCard testid="stat-draft" icon={PenSquare} label="Drafts" value={stats.Draft} tint="bg-amber-50 text-amber-700" />
        <StatCard testid="stat-inprogress" icon={ArrowRight} label="In Progress" value={stats["In Progress"]} tint="bg-sky-50 text-sky-700" />
        <StatCard testid="stat-completed" icon={CheckCircle2} label="Completed" value={stats.Completed} tint="bg-emerald-50 text-emerald-700" />
      </div>

      <section className="bg-white rounded-xl border border-slate-200/70 card-shadow overflow-hidden">
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100">
          <div>
            <h2 className="font-display text-lg font-medium text-slate-900">Recent inspections</h2>
            <p className="text-xs text-slate-500 mt-0.5">Your 5 most recently updated inspections.</p>
          </div>
          <Link to="/app/inspections" className="text-sm text-sky-600 hover:text-sky-700 font-medium" data-testid="view-all-inspections">
            View all →
          </Link>
        </div>
        {loading ? (
          <div className="p-10 text-center text-slate-500">Loading…</div>
        ) : recent.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="divide-y divide-slate-100">
            {recent.map((it) => (
              <Link
                key={it.id}
                to={`/app/inspections/${it.id}`}
                data-testid={`recent-inspection-${it.id}`}
                className="flex items-center gap-4 px-6 py-4 hover:bg-slate-50 transition-colors"
              >
                <div className="h-10 w-10 rounded-lg bg-sky-50 text-sky-700 grid place-items-center flex-shrink-0">
                  <Building2 className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-slate-900 truncate">{it.name}</div>
                  <div className="text-xs text-slate-500 truncate">{it.address}</div>
                </div>
                <div className="hidden sm:block text-xs text-slate-500 w-24">
                  {it.inspection_type}
                </div>
                <div className="hidden md:block text-xs text-slate-500 w-24">
                  {it.inspection_date}
                </div>
                <StatusBadge status={it.status} />
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="p-12 text-center">
      <div className="h-12 w-12 rounded-full bg-sky-50 text-sky-700 grid place-items-center mx-auto">
        <ClipboardList className="h-6 w-6" />
      </div>
      <h3 className="mt-4 font-display text-lg font-medium text-slate-900">No inspections yet</h3>
      <p className="mt-1 text-sm text-slate-500">Create your first inspection to get started.</p>
      <Link to="/app/inspections/new" className="inline-block mt-4">
        <Button className="rounded-lg bg-sky-600 hover:bg-sky-700 text-white">
          <Plus className="h-4 w-4 mr-2" /> Create Inspection
        </Button>
      </Link>
    </div>
  );
}
