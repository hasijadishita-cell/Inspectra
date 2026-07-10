import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { ArrowLeft, ClipboardList } from "lucide-react";

export default function NewInspectionPage() {
  const navigate = useNavigate();
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({
    name: "",
    address: "",
    inspection_type: "Routine",
    inspection_date: today,
    tenant_name: "",
    inspector_name: "",
    status: "Draft",
    rooms: [],
  });
  const [busy, setBusy] = useState(false);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!form.name || !form.address || !form.inspector_name) {
      toast.error("Please fill in all required fields");
      return;
    }
    setBusy(true);
    try {
      const { data } = await api.post("/inspections", form);
      toast.success("Inspection created");
      navigate(`/app/inspections/${data.id}`);
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl" data-testid="new-inspection-page">
      <button onClick={() => navigate(-1)} className="text-sm text-slate-500 hover:text-slate-900 flex items-center gap-1" data-testid="back-button">
        <ArrowLeft className="h-4 w-4" /> Back
      </button>
      <div className="mt-4">
        <div className="text-xs uppercase tracking-[0.2em] font-bold text-slate-500">New inspection</div>
        <h1 className="mt-2 font-display text-3xl md:text-4xl font-semibold text-slate-900 tracking-tight">
          Create a new inspection
        </h1>
        <p className="mt-2 text-slate-500 text-sm">Fill in the property details. You&#39;ll add rooms, photos, and findings on the next step.</p>
      </div>

      <form onSubmit={onSubmit} className="mt-8 bg-white rounded-xl border border-slate-200/70 card-shadow p-6 md:p-8 space-y-6">
        <div className="grid md:grid-cols-2 gap-5">
          <div className="md:col-span-2">
            <Label>Inspection name *</Label>
            <Input data-testid="input-name" value={form.name} onChange={(e) => set("name", e.target.value)} className="mt-1" placeholder="e.g. 42 Willow Ave — Routine 2026-02" required />
          </div>
          <div className="md:col-span-2">
            <Label>Property address *</Label>
            <Input data-testid="input-address" value={form.address} onChange={(e) => set("address", e.target.value)} className="mt-1" placeholder="Street, City, State, ZIP" required />
          </div>
          <div>
            <Label>Inspection type *</Label>
            <Select value={form.inspection_type} onValueChange={(v) => set("inspection_type", v)}>
              <SelectTrigger data-testid="select-type" className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Entry">Entry</SelectItem>
                <SelectItem value="Routine">Routine</SelectItem>
                <SelectItem value="Exit">Exit</SelectItem>
                <SelectItem value="Other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Inspection date *</Label>
            <Input data-testid="input-date" type="date" value={form.inspection_date} onChange={(e) => set("inspection_date", e.target.value)} className="mt-1" required />
          </div>
          <div>
            <Label>Tenant name (optional)</Label>
            <Input data-testid="input-tenant" value={form.tenant_name} onChange={(e) => set("tenant_name", e.target.value)} className="mt-1" placeholder="Jordan Blake" />
          </div>
          <div>
            <Label>Inspector name *</Label>
            <Input data-testid="input-inspector" value={form.inspector_name} onChange={(e) => set("inspector_name", e.target.value)} className="mt-1" placeholder="Alex Rivera" required />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
          <Button type="button" variant="outline" onClick={() => navigate("/app/inspections")} data-testid="cancel-create">Cancel</Button>
          <Button type="submit" disabled={busy} data-testid="submit-create" className="bg-sky-600 hover:bg-sky-700 text-white">
            <ClipboardList className="h-4 w-4 mr-2" /> {busy ? "Creating…" : "Create inspection"}
          </Button>
        </div>
      </form>
    </div>
  );
}
