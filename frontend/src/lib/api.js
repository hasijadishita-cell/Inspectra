import axios from "axios";
import { supabase } from "@/lib/supabase";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

export const api = axios.create({
  baseURL: API,
});

// Inject Supabase access token into every request
api.interceptors.request.use(async (cfg) => {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

export function formatApiError(err) {
  const detail = err?.response?.data?.detail;
  if (detail == null) return err?.message || "Something went wrong.";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail))
    return detail
      .map((e) => (e && typeof e.msg === "string" ? e.msg : JSON.stringify(e)))
      .filter(Boolean)
      .join(" ");
  if (detail && typeof detail.msg === "string") return detail.msg;
  return String(detail);
}

// For <img src> / <a href download> — token via query param since headers cannot be attached.
// Reads the session synchronously from the Supabase storage (may be stale if refresh needed).
export function tokenFromStorageSync() {
  try {
    const raw = window.localStorage.getItem("inspectra_supabase_auth");
    if (!raw) return "";
    const parsed = JSON.parse(raw);
    return parsed?.access_token || parsed?.currentSession?.access_token || "";
  } catch (_) {
    return "";
  }
}

export function photoUrl(photoId) {
  const t = tokenFromStorageSync();
  return `${API}/photos/${photoId}?auth=${encodeURIComponent(t)}`;
}

export function reportPdfUrl(inspectionId) {
  const t = tokenFromStorageSync();
  return `${API}/inspections/${inspectionId}/report.pdf?auth=${encodeURIComponent(t)}`;
}
