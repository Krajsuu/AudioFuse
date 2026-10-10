import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import { useEffect, useState } from "react";
import * as sessionsApi from "../api/sessions";

export default function History() {
    const {token, logout} = useAuth();
    const [error, setError] = useState("");
    const [sessions, setSessions] = useState(null);

    const navigate = useNavigate();

    useEffect(() => {
        let cancelled = false;
        sessionsApi.getHistory(token)
            .then((data) => { if (!cancelled) setSessions(data.sessions); })
            .catch((e) => {
                if (cancelled) return;
                if (e.status === 401) { logout(); navigate("/login"); }
                else setError("Nie udało się pobrać historii.");
            });
        return () => { cancelled = true; };
    }, [token, logout, navigate]);

    if (error) return <p>{error}</p>;
    if (!sessions) return <p>Ładowanie...</p>;
    if (sessions.length === 0) return <p>Brak sesji.</p>;

    return (
        <table>
            <thead><tr><th>Data</th><th>Czas</th><th>Cenzura</th><th>Kategorie</th></tr></thead>
            <tbody>
                {sessions.map((s) => (
                    <tr key={s.id}>
                        <td>{new Date(s.startedAt).toLocaleString()}</td>
                        <td>{s.durationSeconds} s</td>
                        <td>{s.wasCensored ? "tak" : "nie"}</td>
                        <td>{s.flaggedCategories.join(", ")}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}