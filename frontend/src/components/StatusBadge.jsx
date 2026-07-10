const MAP = {
  Draft: "bg-amber-50 text-amber-800 border-amber-200",
  "In Progress": "bg-sky-50 text-sky-800 border-sky-200",
  Completed: "bg-emerald-50 text-emerald-800 border-emerald-200",
};

export default function StatusBadge({ status }) {
  const cls = MAP[status] || "bg-slate-50 text-slate-700 border-slate-200";
  return (
    <span
      data-testid={`status-badge-${(status || "").toLowerCase().replace(/\s+/g, "-")}`}
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${cls}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {status}
    </span>
  );
}

export const CONDITION_STYLES = {
  Good: "bg-emerald-50 text-emerald-800 border-emerald-200",
  Fair: "bg-yellow-50 text-yellow-800 border-yellow-200",
  Poor: "bg-rose-50 text-rose-800 border-rose-200",
  "Requires Attention": "bg-orange-50 text-orange-800 border-orange-200",
};

export function ConditionBadge({ condition }) {
  if (!condition) return <span className="text-xs text-slate-400">Not set</span>;
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold border ${CONDITION_STYLES[condition] || ""}`}
    >
      {condition}
    </span>
  );
}
