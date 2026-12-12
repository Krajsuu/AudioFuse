import { Link, NavLink, Outlet, matchPath, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import { useJobs } from "../context/JobsContext";
import { useRecorder } from "../context/RecorderContext";
import { formatTime } from "../lib/format";
import Icon from "./Icon";
import { Logo, ProgressBar } from "./ui";

const CRUMBS = [
    ["/dashboard", "Analiza", "Pulpit"],
    ["/analysis/new", "Analiza", "Nowa analiza"],
    ["/recordings/:id", "Historia nagrań", "Panel analizy"],
    ["/recordings", "Analiza", "Historia nagrań"],
    ["/live", "Analiza", "Na żywo"],
    ["/admin/dashboard", "Administracja", "Panel administratora"],
];

function NavItem({ to, icon, children, count }) {
    return (
        <NavLink to={to} className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}>
            <Icon name={icon} size={18} />
            {children}
            {count > 0 && <span className="count">{count}</span>}
        </NavLink>
    );
}

export default function AppLayout() {
    const { user, logout } = useAuth();
    const { active } = useJobs();
    const recorder = useRecorder();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const crumb = CRUMBS.find(([p]) => matchPath({ path: p, end: true }, pathname)) ?? CRUMBS[0];
    const email = user?.sub ?? "";

    function handleLogout() {
        recorder.reset();
        logout();
        navigate("/");
    }

    return (
        <div className="app-shell">
            <aside className="sidebar">
                <Logo to="/dashboard" />
                <Link to="/analysis/new" className="btn btn-primary btn-block"><Icon name="plus" /> Nowa analiza</Link>

                <nav className="nav-group">
                    <span className="t-overline">Analiza</span>
                    <NavItem to="/dashboard" icon="home">Pulpit</NavItem>
                    <NavItem to="/analysis/new" icon="upload">Nowa analiza</NavItem>
                    <NavItem to="/live" icon="radio">Na żywo</NavItem>
                    <NavItem to="/recordings" icon="history" count={active.length}>Historia nagrań</NavItem>
                </nav>
                {user?.role === "ROLE_ADMIN" && (
                    <nav className="nav-group">
                        <span className="t-overline">Administracja</span>
                        <NavItem to="/admin/dashboard" icon="shield">Panel administratora</NavItem>
                    </nav>
                )}

                <div className="sidebar-fill" />

                {(active.length > 0 || recorder.state === "recording") && (
                    <div className="jobs-card">
                        <span className="t-label">W tle</span>
                        {recorder.state === "recording" && (
                            <Link to="/analysis/new?tab=record">
                                <span className="row t-small"><Icon name="mic" size={15} /> Nagrywanie · <span className="mono-sm">{formatTime(recorder.elapsed)}</span></span>
                            </Link>
                        )}
                        {active.slice(0, 3).map((r) => (
                            <Link key={r.id} to={`/recordings/${r.id}`}>
                                <span className="t-small file-name">{r.originalName}</span>
                                <ProgressBar value={r.status === "PROCESSING" ? r.progress : 0.02} />
                            </Link>
                        ))}
                        {active.length > 3 && <span className="t-caption muted">i {active.length - 3} więcej</span>}
                    </div>
                )}

                <div className="user-row">
                    <span className="avatar">{email.slice(0, 1).toUpperCase()}</span>
                    <div className="who">
                        <div className="t-label">{email.split("@")[0]}</div>
                        <div className="t-caption muted">{user?.role === "ROLE_ADMIN" ? "Administrator" : email}</div>
                    </div>
                    <button className="btn btn-ghost btn-icon" onClick={handleLogout} title="Wyloguj">
                        <Icon name="logout" size={18} />
                    </button>
                </div>
            </aside>

            <div className="main-col">
                <header className="topbar">
                    <div className="crumbs">
                        <span>{crumb[1]}</span>
                        <Icon name="chevronRight" size={14} />
                        <span className="current">{crumb[2]}</span>
                    </div>
                </header>
                <main className="content">
                    <Outlet />
                </main>
            </div>
        </div>
    );
}
