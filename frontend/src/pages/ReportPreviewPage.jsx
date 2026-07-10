import { useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { api, formatApiError, photoUrl, reportPdfUrl } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Download, PenSquare, Building2, User } from "lucide-react";
import { toast } from "sonner";
import StatusBadge, { ConditionBadge } from "@/components/StatusBadge";
import { useAuth } from "@/context/AuthContext";

export default function ReportPreviewPage() {
  const { session } = useAuth();
  const { id } = useParams();
  const navigate = useNavigate();
  const [insp, setInsp] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get(`/inspections/${id}`);
        setInsp(data);
      } catch (err) {
        toast.error(formatApiError(err));
        navigate("/app/inspections");
      } finally {
        setLoading(false);
      }
    })();
  }, [id, navigate]);

  if (loading) return <div className="p-10 text-center text-slate-500">Loading…</div>;
  if (!insp) return null;

  const openPdf = () => {
    window.open(reportPdfUrl(id, session?.access_token), "_blank");
  };

  return (
    <div className="space-y-6" data-testid="report-preview-page">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <button onClick={() => navigate(`/app/inspections/${id}`)} className="text-sm text-slate-500 hover:text-slate-900 flex items-center gap-1" data-testid="back-to-editor">
          <ArrowLeft className="h-4 w-4" /> Back to editor
        </button>
        <div className="flex items-center gap-2">
          <Link to={`/app/inspections/${id}`}>
            <Button variant="outline" data-testid="edit-inspection-button"><PenSquare className="h-4 w-4 mr-2" /> Edit</Button>
          </Link>
          <Button onClick={openPdf} data-testid="export-pdf-button" className="bg-sky-600 hover:bg-sky-700 text-white">
            <Download className="h-4 w-4 mr-2" /> Export PDF
          </Button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/70 card-shadow p-6 md:p-10">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 border-b border-slate-100 pb-6">
          <div>
            <div className="text-xs uppercase tracking-[0.2em] font-bold text-slate-500">Property Inspection Report</div>
            <h1 className="mt-2 font-display text-3xl md:text-4xl font-semibold text-slate-900 tracking-tight">{insp.name}</h1>
            <div className="mt-2 flex items-center gap-2 text-sm text-slate-600">
              <Building2 className="h-4 w-4" /> {insp.address}
            </div>
          </div>
          <StatusBadge status={insp.status} />
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 text-sm">
          <Field label="Type" value={insp.inspection_type} />
          <Field label="Date" value={insp.inspection_date} />
          <Field label="Tenant" value={insp.tenant_name || "—"} />
          <Field label="Inspector" value={insp.inspector_name} icon={User} />
        </div>

        <div className="mt-8 p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs">
          <strong>Notice:</strong> AI-suggested findings are marked and require human confirmation. Only confirmed findings appear in the exported PDF.
        </div>

        <div className="mt-8 space-y-8">
          {(insp.rooms || []).length === 0 && (
            <p className="text-slate-500 text-sm">No rooms recorded.</p>
          )}
          {(insp.rooms || []).map((room, i) => (
            <div key={room.id} className="border-t border-slate-100 pt-6" data-testid={`report-room-${room.id}`}>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs uppercase tracking-[0.2em] font-bold text-slate-500">Room {i + 1}</div>
                  <h2 className="mt-1 font-display text-xl font-medium text-slate-900">{room.name}</h2>
                </div>
                <ConditionBadge condition={room.condition} />
              </div>

              {room.notes && (
                <div className="mt-4">
                  <div className="text-[10px] uppercase tracking-[0.2em] font-bold text-slate-500 mb-1">Inspector notes</div>
                  <p className="text-sm text-slate-800 whitespace-pre-wrap">{room.notes}</p>
                </div>
              )}

              {(room.photos || []).length > 0 && (
                <div className="mt-4">
                  <div className="text-[10px] uppercase tracking-[0.2em] font-bold text-slate-500 mb-2">Photos</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {room.photos.map((p) => (
                      <div key={p.id} className="rounded-lg overflow-hidden border border-slate-200">
                        <img src={photoUrl(p.id, session?.access_token)} alt={p.caption || room.name} className="w-full h-28 object-cover" />
                        {p.caption && <div className="p-2 text-xs text-slate-600 truncate">{p.caption}</div>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(() => {
                const confirmed = (room.findings || []).filter((f) => f.confirmed || f.source === "manual");
                if (confirmed.length === 0) return null;
                return (
                  <div className="mt-4">
                    <div className="text-[10px] uppercase tracking-[0.2em] font-bold text-slate-500 mb-2">Confirmed findings</div>
                    <ul className="space-y-1.5">
                      {confirmed.map((f) => (
                        <li key={f.id} className="text-sm text-slate-800 flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-sky-600 flex-shrink-0" />
                          <span>{f.text} {f.source === "ai" && <em className="text-xs text-slate-500">(AI, human-confirmed)</em>}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })()}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Field({ label, value, icon: Icon }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-[0.2em] font-bold text-slate-500 flex items-center gap-1">
        {Icon && <Icon className="h-3 w-3" />} {label}
      </div>
      <div className="mt-1 text-sm font-medium text-slate-900">{value}</div>
    </div>
  );
}
