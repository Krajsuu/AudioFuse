import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import * as sessionsApi from "../api/sessions";

export default function AdminDashboard() {
    const {token, expireSession} = useAuth();
    const [error, setError] = useState("");
    const [statistics, setStatistics] = useState(null);
    const navigate = useNavigate();

    useEffect(() => {
        let cancelled = false;
        sessionsApi.getAdminStats(token)
            .then((data) => {if(!cancelled) setStatistics(data)})
            .catch((e) => {
                if(cancelled) return;
                if (e.status === 401) { expireSession(); navigate("/login"); }
                else if (e.status === 403) { navigate("/"); }
                else setError("Nie udało się pobrać statystyk.");
            });
        return () => { cancelled = true;};
    }, [token, expireSession, navigate])

    if (error) return <p className="state error">{error}</p>;
    if (!statistics) return <p className="state">Ładowanie...</p>;
    if (statistics.numberOfSessions === 0) return <p className="state">Brak sesji.</p>;

    const categories = Object.entries(statistics.categories);
    const max = Math.max(...categories.map(([, count]) => count));

    return (
        <div>
            <h1>Statystyki</h1>
            <div className="stats">
                <div className="card stat">
                    <div className="stat-value">{statistics.numberOfSessions}</div>
                    <div className="stat-label">Sesje</div>
                </div>
                <div className="card stat">
                    <div className="stat-value">{statistics.percentCensored.toFixed(1)}%</div>
                    <div className="stat-label">Sesje z flagą cenzury</div>
                </div>
                <div className="card stat">
                    <div className="stat-value">{statistics.avgLatencyMs.toFixed(0)} ms</div>
                    <div className="stat-label">Średnie opóźnienie</div>
                </div>
            </div>
            <div className="card">
                <h2>Kategorie</h2>
                {categories.length === 0
                    ? <p className="muted">Brak oflagowanych kategorii.</p>
                    : categories.map(([name, count]) => (
                        <div key={name} className="bar-row">
                            <span className="bar-name">{name}</span>
                            <div className="bar-track">
                                <div className="bar-fill" style={{ width: `${(count / max) * 100}%` }} />
                            </div>
                            <span className="bar-count">{count}</span>
                        </div>
                    ))
                }
            </div>
        </div>
    )
}