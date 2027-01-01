import { createContext, useContext, useState, useCallback, useEffect } from "react";
import api, { apiErrorMessage } from "../api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem("cf_user");
    return raw ? JSON.parse(raw) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem("cf_token"));
  const [loading, setLoading] = useState(true);

  const refreshMe = useCallback(async () => {
    if (!localStorage.getItem("cf_token")) {
      setLoading(false);
      return;
    }
    try {
      const res = await api.get("/api/auth/me");
      setUser(res.data);
      localStorage.setItem("cf_user", JSON.stringify(res.data));
    } catch {
      localStorage.removeItem("cf_token");
      localStorage.removeItem("cf_user");
      setUser(null);
      setToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = useCallback(async (username, password) => {
    try {
      const res = await api.post("/api/auth/login", { username, password });
      localStorage.setItem("cf_token", res.data.access_token);
      setToken(res.data.access_token);
      const me = await api.get("/api/auth/me");
      setUser(me.data);
      localStorage.setItem("cf_user", JSON.stringify(me.data));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: apiErrorMessage(err) };
    }
  }, []);

  const register = useCallback(async (payload) => {
    try {
      await api.post("/api/auth/register", payload);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: apiErrorMessage(err) };
    }
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem("cf_token");
    localStorage.removeItem("cf_user");
    setUser(null);
    setToken(null);
    window.location.href = "/login";
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
