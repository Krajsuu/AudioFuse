import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import { useEffect, useState } from "react";
import * as sessionsApi from "../api/sessions";

export default function History() {
    const {token, expireSession} = useAuth();
    const [error, setError] = useState("");
    const [sessions, setSessions] = useState(null);

    const navigate = useNavigate();

    useEffect(() => {
        let cancelled = false;
        sessionsApi.getHistory(token)
            .then((data) => { if (!cancelled) setSessions(data.sessions); })
            .catch((e) => {
                if (cancelled) return;
                if (e.status === 401) { expireSession(); navigate("/login"); }
                else setError("Nie udało się pobrać historii.");
            });
        return () => { cancelled = true; };
    }, [token, expireSession, navigate]);

    if (error) return <p className="state error">{error}</p>;
    if (!sessions) return <p className="state">Ładowanie...</p>;
    if (sessions.length === 0) return <p className="state">Brak sesji.</p>;

    const sorted = [...sessions].sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt));

    return (
        <div>
            <h1>Historia sesji</h1>
            <div className="card table-card">
                <table className="table">
                    <thead><tr><th>Data</th><th>Czas</th><th>Cenzura</th><th>Kategorie</th></tr></thead>
                    <tbody>
                        {sorted.map((s) => (
                            <tr key={s.id}>
                                <td>{new Date(s.startedAt).toLocaleString("pl-PL")}</td>
                                <td>{s.durationSeconds} s</td>
                                <td>
                                    <span className={s.wasCensored ? "badge badge-danger" : "badge badge-ok"}>
                                        {s.wasCensored ? "tak" : "nie"}
                                    </span>
                                </td>
                                <td>{s.flaggedCategories.map((c) => <span key={c} className="badge">{c}</span>)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}