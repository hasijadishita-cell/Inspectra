import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { api } from "@/lib/api";

const AuthContext = createContext(null);

/**
 * Supabase-backed auth context.
 * `user` shape:
 *   null      → still loading
 *   false     → signed out
 *   {...obj}  → signed in (id, email, name, picture)
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;

    // Initial session
    supabase.auth.getSession().then(({ data, error }) => {
      if (!alive) return;
      if (error) {
        setSession(null);
        setUser(false);
        setLoading(false);
        return;
      }
      setSession(data.session || null);
      if (!data.session) {
        setUser(false);
        setLoading(false);
      }
    });

    // Subscribe to auth changes (login, logout, token refresh, PASSWORD_RECOVERY, etc.)
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s || null);
      if (!s) {
        setUser(false);
        setLoading(false);
      }
    });

    return () => {
      alive = false;
      sub?.subscription?.unsubscribe?.();
    };
  }, []);

  // Whenever we have a Supabase session, bootstrap the application user record.
  useEffect(() => {
    if (session === null) return; // initial load
    if (!session) return; // signed out (already handled)
    (async () => {
      try {
        const { data } = await api.post("/auth/bootstrap");
        setUser({
          id: data.id,
          email: data.email,
          name: data.name,
          picture: data.picture,
        });
      } catch (e) {
        // Bootstrap failed (network/backend) — still treat user as signed in from Supabase's POV.
        const su = session.user;
        setUser({
          id: su?.id || null,
          email: su?.email || "",
          name:
            su?.user_metadata?.full_name ||
            su?.user_metadata?.name ||
            (su?.email ? su.email.split("@")[0] : "User"),
          picture: su?.user_metadata?.avatar_url || null,
        });
      } finally {
        setLoading(false);
      }
    })();
  }, [session]);

  const signInWithPassword = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: (email || "").trim().toLowerCase(),
      password: (password || "").trim(),
    });
    if (error) throw error;
    return data;
  };

  const signUpWithPassword = async (name, email, password) => {
    const cleanName = (name || "").trim();
    const { data, error } = await supabase.auth.signUp({
      email: (email || "").trim().toLowerCase(),
      password: (password || "").trim(),
      options: {
        data: { full_name: cleanName, name: cleanName },
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) throw error;
    return data;
  };

  const signInWithGoogle = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) throw error;
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setSession(null);
    setUser(false);
  };

  const sendPasswordReset = async (email) => {
    const { error } = await supabase.auth.resetPasswordForEmail(
      (email || "").trim().toLowerCase(),
      { redirectTo: `${window.location.origin}/reset-password` }
    );
    if (error) throw error;
  };

  const updatePassword = async (newPassword) => {
    const { data, error } = await supabase.auth.updateUser({
      password: (newPassword || "").trim(),
    });
    if (error) throw error;
    return data;
  };

  const value = useMemo(
    () => ({
      session,
      user,
      loading,
      signInWithPassword,
      signUpWithPassword,
      signInWithGoogle,
      signOut,
      sendPasswordReset,
      updatePassword,
    }),
    [session, user, loading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
