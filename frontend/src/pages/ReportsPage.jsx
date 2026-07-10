import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, formatApiError, reportPdfUrl } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import StatusBadge from "@/components/StatusBadge";
import { Download, Eye, FileText } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

export default function ReportsPage() {
  const { session } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/inspections");
        setItems(data);
      } catch (err) {
        toast.error(formatApiError(err));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="space-y-6" data-testid="reports-page">
      <div>
        <div className="text-xs uppercase tracking-[0.2em] font-bold text-slate-500">Reports</div>
        <h1 className="mt-2 font-display text-3xl md:text-4xl font-semibold text-slate-900 tracking-tight">Reports</h1>
        <p className="mt-2 text-slate-500 text-sm">Preview or export any inspection as a PDF report.</p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/70 card-shadow overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-slate-500">Loading…</div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center">
            <div className="h-12 w-12 rounded-full bg-sky-50 text-sky-700 grid place-items-center mx-auto">
              <FileText className="h-6 w-6" />
            </div>
            <h3 className="mt-4 font-display text-lg font-medium text-slate-900">No reports yet</h3>
            <p className="mt-1 text-sm text-slate-500">Create an inspection first, then export it as a PDF.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((it) => (
              <div key={it.id} className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 px-6 py-4" data-testid={`report-row-${it.id}`}>
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-slate-900 truncate">{it.name}</div>
                  <div className="text-xs text-slate-500 truncate">{it.address} · {it.inspection_type} · {it.inspection_date}</div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={it.status} />
                  <Link to={`/app/inspections/${it.id}/preview`}>
                    <Button variant="outline" size="sm" data-testid={`preview-report-${it.id}`}><Eye className="h-4 w-4 mr-1" /> Preview</Button>
                  </Link>
                  <a href={reportPdfUrl(it.id, session?.access_token)} target="_blank" rel="noreferrer">
                    <Button size="sm" className="bg-sky-600 hover:bg-sky-700 text-white" data-testid={`download-report-${it.id}`}><Download className="h-4 w-4 mr-1" /> PDF</Button>
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
