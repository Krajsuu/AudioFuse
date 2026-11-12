import { NavLink, Link, Outlet, useNavigate} from 'react-router-dom'
import { useAuth } from '../auth/useAuth'

export default function Layout(){
    const {user, expired, logout} = useAuth();
    const navigate = useNavigate();

    function handleLogout(){
        logout();
        navigate("/");
    }
        
    return (
        <>
            <header>
                <nav>
                    <Link to="/" className="brand">AudioFuse</Link>
                    <div className="nav-links">
                        {!user && (<>
                            <NavLink to="/login">Logowanie</NavLink>
                            <NavLink to="/register">Rejestracja</NavLink>
                        </>)}
                        {user && (<>
                            <NavLink to="/demo">Demo</NavLink>
                            <NavLink to="/history">Historia</NavLink>
                            {user.role === "ROLE_ADMIN" && <NavLink to="/admin/dashboard">Panel</NavLink>}
                        </>)}
                    </div>
                    {user && (
                        <div className="nav-user">
                            <span>{user.sub}</span>
                            <button className="btn" onClick={handleLogout}>Wyloguj</button>
                        </div>
                    )}
                </nav>
            </header>
            {expired && !user && (
                <div className="banner">
                    Sesja wygasła, zostałeś wylogowany. <Link to="/login">Zaloguj się ponownie</Link>
                </div>
            )}
            <main>
                <Outlet />
            </main>
        </>
    )
}