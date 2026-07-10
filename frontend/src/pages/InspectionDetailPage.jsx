import { useEffect, useRef, useState, useCallback } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { api, formatApiError, photoUrl } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ArrowLeft,
  Plus,
  Trash2,
  Upload,
  Sparkles,
  Check,
  X,
  Save,
  FileText,
  Eye,
} from "lucide-react";
import { toast } from "sonner";
import { ConditionBadge } from "@/components/StatusBadge";
import { useAuth } from "@/context/AuthContext";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const ROOM_SUGGESTIONS = [
  "Entrance",
  "Living Room",
  "Kitchen",
  "Bedroom",
  "Bathroom",
  "Laundry",
  "Balcony",
  "Garage",
  "Exterior",
];

const CONDITIONS = ["Good", "Fair", "Poor", "Requires Attention"];

function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export default function InspectionDetailPage() {
  const { session } = useAuth();
  const { id } = useParams();
  const navigate = useNavigate();
  const [insp, setInsp] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [addRoomOpen, setAddRoomOpen] = useState(false);
  const [customRoom, setCustomRoom] = useState("");

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/inspections/${id}`);
      setInsp(data);
    } catch (err) {
      toast.error(formatApiError(err));
      navigate("/app/inspections");
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => {
    load();
  }, [load]);

  const patchInsp = (patch) => {
    setInsp((prev) => ({ ...prev, ...patch }));
    setDirty(true);
  };

  const patchRoom = (roomId, patch) => {
    setInsp((prev) => ({
      ...prev,
      rooms: prev.rooms.map((r) => (r.id === roomId ? { ...r, ...patch } : r)),
    }));
    setDirty(true);
  };

  const removeRoom = (roomId) => {
    setInsp((prev) => ({ ...prev, rooms: prev.rooms.filter((r) => r.id !== roomId) }));
    setDirty(true);
  };

  const addRoom = (name) => {
    if (!name) return;
    setInsp((prev) => ({
      ...prev,
      rooms: [
        ...(prev.rooms || []),
        { id: uid(), name, condition: null, notes: "", photos: [], findings: [] },
      ],
    }));
    setDirty(true);
    setAddRoomOpen(false);
    setCustomRoom("");
  };

  const save = async () => {
    setSaving(true);
    try {
      const payload = {
        name: insp.name,
        address: insp.address,
        inspection_type: insp.inspection_type,
        inspection_date: insp.inspection_date,
        tenant_name: insp.tenant_name,
        inspector_name: insp.inspector_name,
        status: insp.status,
        rooms: insp.rooms,
      };
      const { data } = await api.put(`/inspections/${id}`, payload);
      setInsp(data);
      setDirty(false);
      toast.success("Saved");
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-10 text-center text-slate-500">Loading…</div>;
  if (!insp) return null;

  return (
    <div className="space-y-6" data-testid="inspection-detail-page">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <button onClick={() => navigate("/app/inspections")} className="text-sm text-slate-500 hover:text-slate-900 flex items-center gap-1 self-start" data-testid="back-to-inspections">
          <ArrowLeft className="h-4 w-4" /> Back to inspections
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/app/inspections/${id}/preview`}>
            <Button variant="outline" data-testid="preview-report-button"><Eye className="h-4 w-4 mr-2" /> Preview report</Button>
          </Link>
          <Button onClick={save} disabled={saving || !dirty} data-testid="save-inspection-button" className="bg-sky-600 hover:bg-sky-700 text-white">
            <Save className="h-4 w-4 mr-2" /> {saving ? "Saving…" : dirty ? "Save changes" : "Saved"}
          </Button>
        </div>
      </div>

      {/* Header info */}
      <div className="bg-white rounded-xl border border-slate-200/70 card-shadow p-6 md:p-8 space-y-5">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div className="flex-1">
            <div className="text-xs uppercase tracking-[0.2em] font-bold text-slate-500">Inspection</div>
            <input
              data-testid="inspection-name-input"
              value={insp.name}
              onChange={(e) => patchInsp({ name: e.target.value })}
              className="w-full mt-1 bg-transparent font-display text-2xl md:text-3xl font-semibold text-slate-900 tracking-tight border-0 focus:outline-none focus:ring-0 p-0"
            />
          </div>
          <div className="w-full md:w-56">
            <Label className="text-xs">Status</Label>
            <Select value={insp.status} onValueChange={(v) => patchInsp({ status: v })}>
              <SelectTrigger data-testid="inspection-status-select" className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Draft">Draft</SelectItem>
                <SelectItem value="In Progress">In Progress</SelectItem>
                <SelectItem value="Completed">Completed</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <Label className="text-xs">Address</Label>
            <Input data-testid="inspection-address-input" value={insp.address} onChange={(e) => patchInsp({ address: e.target.value })} className="mt-1" />
          </div>
          <div>
            <Label className="text-xs">Type</Label>
            <Select value={insp.inspection_type} onValueChange={(v) => patchInsp({ inspection_type: v })}>
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Entry">Entry</SelectItem>
                <SelectItem value="Routine">Routine</SelectItem>
                <SelectItem value="Exit">Exit</SelectItem>
                <SelectItem value="Other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Date</Label>
            <Input data-testid="inspection-date-input" type="date" value={insp.inspection_date} onChange={(e) => patchInsp({ inspection_date: e.target.value })} className="mt-1" />
          </div>
          <div>
            <Label className="text-xs">Tenant</Label>
            <Input data-testid="inspection-tenant-input" value={insp.tenant_name || ""} onChange={(e) => patchInsp({ tenant_name: e.target.value })} className="mt-1" />
          </div>
          <div>
            <Label className="text-xs">Inspector</Label>
            <Input data-testid="inspection-inspector-input" value={insp.inspector_name} onChange={(e) => patchInsp({ inspector_name: e.target.value })} className="mt-1" />
          </div>
        </div>
      </div>

      {/* Rooms */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-xl font-medium text-slate-900">Rooms & areas</h2>
          <p className="text-xs text-slate-500 mt-0.5">{insp.rooms?.length || 0} room(s) added</p>
        </div>
        <Button onClick={() => setAddRoomOpen(true)} data-testid="add-room-button" className="bg-teal-700 hover:bg-teal-800 text-white">
          <Plus className="h-4 w-4 mr-2" /> Add room
        </Button>
      </div>

      <div className="space-y-4">
        {(insp.rooms || []).length === 0 && (
          <div className="bg-white rounded-xl border border-dashed border-slate-300 p-10 text-center">
            <p className="text-slate-500">No rooms yet. Add your first room to start documenting.</p>
          </div>
        )}
        {(insp.rooms || []).map((room) => (
          <RoomCard
            key={room.id}
            room={room}
            accessToken={session?.access_token}
            onPatch={(patch) => patchRoom(room.id, patch)}
            onRemove={() => removeRoom(room.id)}
          />
        ))}
      </div>

      {/* Add Room dialog */}
      <Dialog open={addRoomOpen} onOpenChange={setAddRoomOpen}>
        <DialogContent data-testid="add-room-dialog">
          <DialogHeader>
            <DialogTitle>Add a room or area</DialogTitle>
            <DialogDescription>Choose a suggestion or enter a custom name.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {ROOM_SUGGESTIONS.map((r) => (
              <Button
                key={r}
                variant="outline"
                onClick={() => addRoom(r)}
                data-testid={`suggest-room-${r.replace(/\s+/g, "-").toLowerCase()}`}
                className="justify-start"
              >
                {r}
              </Button>
            ))}
          </div>
          <div className="mt-2">
            <Label>Custom room name</Label>
            <div className="flex gap-2 mt-1">
              <Input
                data-testid="custom-room-input"
                value={customRoom}
                onChange={(e) => setCustomRoom(e.target.value)}
                placeholder="e.g. Rooftop Terrace"
              />
              <Button onClick={() => addRoom(customRoom.trim())} disabled={!customRoom.trim()} data-testid="add-custom-room-button">
                Add
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RoomCard({ room, accessToken, onPatch, onRemove }) {
  const fileRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [manualFinding, setManualFinding] = useState("");

  const onUpload = async (files) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const uploaded = [];
      for (const file of files) {
        const fd = new FormData();
        fd.append("file", file);
        const { data } = await api.post("/photos/upload", fd, { headers: { "Content-Type": "multipart/form-data" } });
        uploaded.push({ id: data.id, caption: "", filename: data.filename });
      }
      onPatch({ photos: [...(room.photos || []), ...uploaded] });
      toast.success(`Uploaded ${uploaded.length} photo(s)`);
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const removePhoto = async (photoId) => {
    onPatch({ photos: (room.photos || []).filter((p) => p.id !== photoId) });
    try {
      await api.delete(`/photos/${photoId}`);
    } catch (_) {}
  };

  const setCaption = (photoId, caption) => {
    onPatch({
      photos: (room.photos || []).map((p) => (p.id === photoId ? { ...p, caption } : p)),
    });
  };

  const analyze = async () => {
    if (!(room.photos || []).length) {
      toast.error("Upload at least one photo first");
      return;
    }
    setAnalyzing(true);
    try {
      const { data } = await api.post("/ai/analyze", {
        photo_ids: (room.photos || []).map((p) => p.id),
        room_name: room.name,
      });
      const patch = { findings: [...(room.findings || []), ...data.findings] };
      onPatch(patch);
      if (data.suggested_condition) {
        toast(
          `AI suggests condition: ${data.suggested_condition}${
            data.summary ? " — " + data.summary : ""
          }`,
          {
            duration: 8000,
            action: {
              label: "Apply",
              onClick: () => onPatch({ condition: data.suggested_condition }),
            },
          }
        );
      } else {
        toast.info("AI suggestions added — review and confirm each one.");
      }
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setAnalyzing(false);
    }
  };

  const addManualFinding = () => {
    const text = manualFinding.trim();
    if (!text) return;
    onPatch({
      findings: [
        ...(room.findings || []),
        { id: uid(), text, source: "manual", confirmed: true },
      ],
    });
    setManualFinding("");
  };

  const toggleConfirm = (fid) => {
    onPatch({
      findings: (room.findings || []).map((f) => (f.id === fid ? { ...f, confirmed: !f.confirmed } : f)),
    });
  };

  const editFinding = (fid, text) => {
    onPatch({
      findings: (room.findings || []).map((f) => (f.id === fid ? { ...f, text } : f)),
    });
  };

  const removeFinding = (fid) => {
    onPatch({ findings: (room.findings || []).filter((f) => f.id !== fid) });
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200/70 card-shadow p-5 md:p-6" data-testid={`room-card-${room.id}`}>
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex-1">
          <Input
            data-testid={`room-name-input-${room.id}`}
            value={room.name}
            onChange={(e) => onPatch({ name: e.target.value })}
            className="text-lg font-medium border-0 bg-transparent p-0 focus-visible:ring-0 h-auto"
          />
          <div className="mt-1 flex items-center gap-2">
            <ConditionBadge condition={room.condition} />
            <span className="text-xs text-slate-400">·</span>
            <span className="text-xs text-slate-500">{(room.photos || []).length} photos · {(room.findings || []).length} findings</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Select value={room.condition || "unset"} onValueChange={(v) => onPatch({ condition: v === "unset" ? null : v })}>
            <SelectTrigger className="w-48" data-testid={`condition-select-${room.id}`}>
              <SelectValue placeholder="Set condition" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="unset">— Not set —</SelectItem>
              {CONDITIONS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button
            variant="ghost"
            size="sm"
            onClick={onRemove}
            className="text-rose-700 hover:bg-rose-50"
            data-testid={`remove-room-${room.id}`}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="mt-5 grid lg:grid-cols-2 gap-6">
        {/* Photos */}
        <div>
          <div className="text-xs uppercase tracking-[0.2em] font-bold text-slate-500 mb-2">Photos</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {(room.photos || []).map((p) => (
              <div key={p.id} className="relative group rounded-lg overflow-hidden border border-slate-200 bg-slate-50" data-testid={`photo-${p.id}`}>
                <img src={photoUrl(p.id, accessToken)} alt={p.caption || room.name} className="w-full h-28 object-cover" />
                <button
                  onClick={() => removePhoto(p.id)}
                  className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-white/90 grid place-items-center text-rose-600 opacity-0 group-hover:opacity-100 transition-opacity"
                  data-testid={`remove-photo-${p.id}`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
                <div className="p-2">
                  <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-500">{room.name}</div>
                  <Input
                    value={p.caption || ""}
                    onChange={(e) => setCaption(p.id, e.target.value)}
                    placeholder="Caption"
                    className="h-7 mt-1 text-xs"
                    data-testid={`photo-caption-${p.id}`}
                  />
                </div>
              </div>
            ))}
            <label className="flex flex-col items-center justify-center h-28 rounded-lg border-2 border-dashed border-slate-300 text-slate-500 hover:border-sky-500 hover:text-sky-600 cursor-pointer transition-colors" data-testid={`upload-zone-${room.id}`}>
              <Upload className="h-5 w-5" />
              <span className="text-xs mt-1">Upload photos</span>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => onUpload(Array.from(e.target.files || []))}
                className="hidden"
                data-testid={`file-input-${room.id}`}
              />
            </label>
          </div>
          {uploading && <p className="text-xs text-sky-600 mt-2">Uploading…</p>}
          <Button
            onClick={analyze}
            disabled={analyzing}
            className="mt-4 bg-slate-900 hover:bg-slate-800 text-white"
            data-testid={`analyze-ai-${room.id}`}
          >
            <Sparkles className="h-4 w-4 mr-2" /> {analyzing ? "Analysing…" : "Analyse Photos with AI"}
          </Button>
        </div>

        {/* Notes + Findings */}
        <div>
          <div className="text-xs uppercase tracking-[0.2em] font-bold text-slate-500 mb-2">Inspector notes</div>
          <Textarea
            data-testid={`room-notes-${room.id}`}
            value={room.notes || ""}
            onChange={(e) => onPatch({ notes: e.target.value })}
            placeholder="Add any observations, tenant comments, or context…"
            rows={4}
          />

          <div className="mt-5">
            <div className="flex items-center justify-between mb-2">
              <div className="text-xs uppercase tracking-[0.2em] font-bold text-slate-500">Findings</div>
              <span className="text-[10px] text-slate-400 italic max-w-[60%] text-right">AI suggestions require human confirmation before being included in the final report.</span>
            </div>

            <div className="flex gap-2">
              <Input
                value={manualFinding}
                onChange={(e) => setManualFinding(e.target.value)}
                placeholder="Add a finding…"
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addManualFinding())}
                data-testid={`manual-finding-input-${room.id}`}
              />
              <Button onClick={addManualFinding} data-testid={`add-manual-finding-${room.id}`}>Add</Button>
            </div>

            <div className="mt-3 space-y-2">
              {(room.findings || []).length === 0 && (
                <p className="text-xs text-slate-400 italic">No findings yet. Add one manually or use AI analysis.</p>
              )}
              {(room.findings || []).map((f) => (
                <div key={f.id} className={`flex items-start gap-2 rounded-lg border p-3 ${f.source === "ai" ? "bg-sky-50/50 border-sky-100" : "bg-slate-50 border-slate-200"}`} data-testid={`finding-${f.id}`}>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`text-[10px] uppercase tracking-wider font-bold ${f.source === "ai" ? "text-sky-700" : "text-teal-700"}`}>
                        {f.source === "ai" ? "AI Suggestion" : "Manual"}
                      </span>
                      {f.confirmed && (
                        <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-700 flex items-center gap-1">
                          <Check className="h-3 w-3" /> Confirmed
                        </span>
                      )}
                    </div>
                    <textarea
                      value={f.text}
                      onChange={(e) => editFinding(f.id, e.target.value)}
                      rows={2}
                      className="w-full bg-transparent text-sm text-slate-800 border-0 focus:outline-none focus:ring-0 p-0 resize-none"
                      data-testid={`finding-text-${f.id}`}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Button
                      size="sm"
                      variant={f.confirmed ? "default" : "outline"}
                      onClick={() => toggleConfirm(f.id)}
                      className={f.confirmed ? "bg-emerald-600 hover:bg-emerald-700 h-7 px-2" : "h-7 px-2"}
                      data-testid={`toggle-confirm-${f.id}`}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => removeFinding(f.id)}
                      className="text-rose-600 hover:bg-rose-50 h-7 px-2"
                      data-testid={`remove-finding-${f.id}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
