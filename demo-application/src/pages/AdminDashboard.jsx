import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import * as sessionsApi from "../api/sessions";

export default function AdminDashboard() {
    const {token, logout} = useAuth();
    const [error, setError] = useState("");
    const [statistics, setStatistics] = useState(null);
    const navigate = useNavigate();

    useEffect(() => {
        let cancelled = false;
        sessionsApi.getAdminStats(token)
            .then((data) => {if(!cancelled) setStatistics(data)})
            .catch((e) => {
                if(cancelled) return;
                if (e.status === 401) { logout(); navigate("/login"); }
                else if (e.status === 403) { navigate("/"); }
                else setError("Nie udało się pobrać statystyk.");
            });
        return () => { cancelled = true;};
    }, [token, logout, navigate])

    if (error) return <p>{error}</p>;
    if (!statistics) return <p>Ładowanie...</p>;
    if (statistics.numberOfSessions === 0) return <p>Brak sesji.</p>;

    return (
        <div>
            <h1>Statystyki</h1>
            <ul>
                <li>Ilość sesji: {statistics.numberOfSessions}</li>
                <li>Procent ocenzurowanych: {statistics.percentCensored.toFixed(1)}%</li>
                <li>Średnie opóźnienie: {statistics.avgLatencyMs.toFixed(0)} ms</li>
            </ul>
            <h2>Kategorie</h2>
            <ul>
                {Object.entries(statistics.categories).map(([name, count]) => (
                    <li key={name}>{name}: {count}</li>
                ))}
            </ul>
        </div>
    )
}