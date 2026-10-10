import {Link, Outlet, useNavigate} from 'react-router-dom'
import { useAuth } from '../auth/useAuth'

export default function Layout(){
    const {user, logout} = useAuth();
    const navigate = useNavigate();

    function handleLogout(){
        logout();
        navigate("/");
    }
        
    
    return (
        <>
            <nav>
                <Link to="/">Start</Link>
                {!user && (<>
                    {" | "} <Link to="/login">Logowanie</Link>
                    {" | "} <Link to="/register">Rejestracja</Link>
                </>)}
                {user && (<>
                    {" | "} <Link to="/demo">Demo</Link>
                    {" | "} <Link to="/history">Historia</Link>
                    {user.role === "ROLE_ADMIN" && (<>{" | "}<Link to="/admin/dashboard">Panel</Link></>)}
                    {" | "} <span>{user.sub}</span>
                    <button onClick={handleLogout}>Wyloguj</button>
                </>)}
            </nav>
            <Outlet />
        </>
    )
}