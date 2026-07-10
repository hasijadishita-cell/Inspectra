import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, formatApiError } from "@/lib/api";
import { Plus, Trash2, Eye, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import StatusBadge from "@/components/StatusBadge";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function InspectionsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const load = async () => {
    try {
      const { data } = await api.get("/inspections");
      setItems(data);
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = items.filter((it) => {
    const matchesQ = !q || it.name.toLowerCase().includes(q.toLowerCase()) || it.address.toLowerCase().includes(q.toLowerCase());
    const matchesS = statusFilter === "all" || it.status === statusFilter;
    return matchesQ && matchesS;
  });

  const onDelete = async (id) => {
    try {
      await api.delete(`/inspections/${id}`);
      setItems((prev) => prev.filter((x) => x.id !== id));
      toast.success("Inspection deleted");
    } catch (err) {
      toast.error(formatApiError(err));
    }
  };

  return (
    <div className="space-y-6" data-testid="inspections-page">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-[0.2em] font-bold text-slate-500">All inspections</div>
          <h1 className="mt-2 font-display text-3xl md:text-4xl font-semibold text-slate-900 tracking-tight">Inspections</h1>
        </div>
        <Link to="/app/inspections/new">
          <Button data-testid="new-inspection-button" className="h-11 px-5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white">
            <Plus className="h-4 w-4 mr-2" /> New Inspection
          </Button>
        </Link>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <Input
          data-testid="inspections-search"
          placeholder="Search by name or address…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="max-w-md"
        />
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40" data-testid="inspections-status-filter">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="Draft">Draft</SelectItem>
            <SelectItem value="In Progress">In Progress</SelectItem>
            <SelectItem value="Completed">Completed</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/70 card-shadow overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-slate-500">Loading…</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <div className="h-12 w-12 rounded-full bg-sky-50 text-sky-700 grid place-items-center mx-auto">
              <Building2 className="h-6 w-6" />
            </div>
            <h3 className="mt-4 font-display text-lg font-medium text-slate-900">No inspections found</h3>
            <p className="mt-1 text-sm text-slate-500">Try adjusting your filters or create a new inspection.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-[0.15em] font-bold text-slate-500 border-b border-slate-100">
                  <th className="px-6 py-4">Name</th>
                  <th className="px-6 py-4 hidden md:table-cell">Address</th>
                  <th className="px-6 py-4 hidden sm:table-cell">Type</th>
                  <th className="px-6 py-4 hidden lg:table-cell">Date</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((it) => (
                  <tr key={it.id} className="border-b border-slate-100 hover:bg-slate-50 transition-colors" data-testid={`inspection-row-${it.id}`}>
                    <td className="px-6 py-4 font-medium text-slate-900">{it.name}</td>
                    <td className="px-6 py-4 text-slate-600 hidden md:table-cell max-w-xs truncate">{it.address}</td>
                    <td className="px-6 py-4 text-slate-600 hidden sm:table-cell">{it.inspection_type}</td>
                    <td className="px-6 py-4 text-slate-600 hidden lg:table-cell">{it.inspection_date}</td>
                    <td className="px-6 py-4"><StatusBadge status={it.status} /></td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-2">
                        <Link to={`/app/inspections/${it.id}`}>
                          <Button variant="ghost" size="sm" className="text-sky-700 hover:bg-sky-50" data-testid={`open-inspection-${it.id}`}>
                            <Eye className="h-4 w-4 mr-1" /> Open
                          </Button>
                        </Link>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="sm" className="text-rose-700 hover:bg-rose-50" data-testid={`delete-inspection-${it.id}`}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete this inspection?</AlertDialogTitle>
                              <AlertDialogDescription>
                                This will permanently delete &quot;{it.name}&quot; and all its rooms, photos, and findings. This action cannot be undone.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel data-testid={`cancel-delete-${it.id}`}>Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                data-testid={`confirm-delete-${it.id}`}
                                onClick={() => onDelete(it.id)}
                                className="bg-rose-600 hover:bg-rose-700"
                              >
                                Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
