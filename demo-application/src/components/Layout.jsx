import {Link, Outlet} from 'react-router-dom'

export default function Layout(){
    return (
        <>
            <nav>
                <Link to="/">Start</Link> |
                <Link to="/login">Logowanie</Link> |
                <Link to="/register">Rejestracja</Link> |
                <Link to="/demo">Demo</Link>
            </nav>
            <Outlet />
        </>
    )
}