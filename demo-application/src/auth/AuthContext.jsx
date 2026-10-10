import { jwtDecode } from "jwt-decode";
import { useCallback, useState } from "react";
import { AuthContext } from "./context"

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
    const user = decodeToken(token); 
    
    const login = useCallback((newToken) => {
        localStorage.setItem("token", newToken);
        setToken(newToken);
    }, []);

    const logout = useCallback(() => {
        localStorage.removeItem("token");
        setToken(null);
    }, []);

    return (
    <AuthContext.Provider value={{ token, user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
 }