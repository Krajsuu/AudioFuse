import { jwtDecode } from "jwt-decode";
import { useState } from "react";
import { AuthContext } from "./context"


export default function AuthProvider({ children }) { 
    const [token, setToken] = useState(() => localStorage.getItem("token"));
    let user = null;
    try {
        user = jwtDecode(token);
    } catch {
        user = null;
    } 

    function login(newToken){
        localStorage.setItem("token", newToken);
        setToken(newToken);
    }

    function logout(){
        localStorage.removeItem("token");
        setToken(null);
    }

    return (
    <AuthContext.Provider value={{ token, user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
 }