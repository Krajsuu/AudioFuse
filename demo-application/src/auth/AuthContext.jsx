import { jwtDecode } from "jwt-decode";
import { useCallback, useEffect, useState } from "react";
import { AuthContext } from "./context"
import { setUnauthorizedHandler } from "../api/client";

function decodeToken(token){
    try {
        const payload = jwtDecode(token);
        if (payload.exp * 1000 < Date.now()) return null;
        return payload;
    } catch {
        return null;
    }
}

export default function AuthProvider({ children }) {
    const [token, setToken] = useState(() => localStorage.getItem("token"));
    const [expired, setExpired] = useState(() => {
        const stored = localStorage.getItem("token");
        return stored !== null && decodeToken(stored) === null;
    });
    const user = decodeToken(token);

    const login = useCallback((newToken) => {
        localStorage.setItem("token", newToken);
        setToken(newToken);
        setExpired(false);
    }, []);

    const logout = useCallback(() => {
        localStorage.removeItem("token");
        setToken(null);
        setExpired(false);
    }, []);

    const expireSession = useCallback(() => {
        localStorage.removeItem("token");
        setToken(null);
        setExpired(true);
    }, []);

    useEffect(() => {
        setUnauthorizedHandler(expireSession);
        return () => setUnauthorizedHandler(null);
    }, [expireSession]);

    useEffect(() => {
        const payload = decodeToken(token);
        if (!payload) return;
        const id = setTimeout(expireSession, payload.exp * 1000 - Date.now());
        return () => clearTimeout(id);
    }, [token, expireSession]);

    return (
    <AuthContext.Provider value={{ token, user, expired, login, logout, expireSession }}>
      {children}
    </AuthContext.Provider>
  );
 }