import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "./useAuth";


export default function AdminRoute() {
    const {user} = useAuth();
    if (user){
        return user.role === "ROLE_ADMIN" ? <Outlet /> : <Navigate to="/" replace />;
    } else {
        return <Navigate to="/login" replace />
    }
    
}