import axios from "axios";
import { supabase } from "@/lib/supabase";

const API_URL = process.env.REACT_APP_API_URL;

if (!API_URL) {
  throw new Error(
    "Missing REACT_APP_API_URL. Copy frontend/.env.example to frontend/.env and set the backend API URL."
  );
}

export const API = API_URL.replace(/\/$/, "");

export const api = axios.create({
  baseURL: API,
});

// Inject Supabase access token into every request
api.interceptors.request.use(async (cfg) => {
  const token = await getAccessToken();
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

export async function getAccessToken() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data?.session?.access_token || "";
}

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

// For <img src> / <a href download> — browsers cannot attach the Axios header,
// so callers pass the current Supabase session token explicitly.
export function photoUrl(photoId, accessToken) {
  return `${API}/photos/${photoId}?auth=${encodeURIComponent(accessToken || "")}`;
}

export function reportPdfUrl(inspectionId, accessToken) {
  return `${API}/inspections/${inspectionId}/report.pdf?auth=${encodeURIComponent(accessToken || "")}`;
}
