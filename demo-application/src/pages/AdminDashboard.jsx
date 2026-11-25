import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getAdminStats, listAllRecordings } from "../api/recordings";
import { useAuth } from "../auth/useAuth";
import Icon from "../components/Icon";
import { Alert, PageHeader, StatCard, StatusBadge } from "../components/ui";
import { CATEGORIES, STATUSES, categoryLabel, formatBytes, formatDate, formatDuration } from "../lib/format";

export default function AdminDashboard() {
    const { token } = useAuth();
    const navigate = useNavigate();
    const [stats, setStats] = useState(null);
    const [recent, setRecent] = useState([]);
    const [error, setError] = useState("");

    useEffect(() => {
        let cancelled = false;
        Promise.all([getAdminStats(token), listAllRecordings(token, { size: 10 })])
            .then(([s, page]) => { if (!cancelled) { setStats(s); setRecent(page.content ?? []); } })
            .catch((e) => { if (!cancelled) setError(e.status === 403 ? "Brak uprawnień administratora." : "Nie udało się pobrać statystyk."); });
        return () => { cancelled = true; };
    }, [token]);

    const categories = Object.entries(stats?.activeFlagsByCategory ?? {}).sort((a, b) => b[1] - a[1]);
    const maxCat = Math.max(1, ...categories.map(([, n]) => n));
    const byStatus = Object.entries(stats?.recordingsByStatus ?? {}).filter(([, n]) => n > 0);

    return (
        <>
            <PageHeader title="Panel administratora" subtitle="Statystyki wszystkich nagrań w systemie." />
            {error && <Alert title="Błąd">{error}</Alert>}
            {!stats && !error && <div className="grid-stats">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 118 }} />)}</div>}
            {stats && (
                <>
                    <div className="grid-stats">
                        <StatCard icon="file" label="Nagrania" value={stats.recordings} sub={byStatus.map(([k, v]) => `${STATUSES[k]?.label ?? k}: ${v}`).join(" · ") || "—"} />
                        <StatCard icon="clock" label="Łączny czas audio" value={formatDuration(stats.totalDurationS)} sub="wszyscy użytkownicy" />
                        <StatCard icon="sparkles" label="Średni RTF analizy" value={stats.avgRtf ? stats.avgRtf.toFixed(3) : "—"} sub="czas analizy / długość nagrania" />
                        <StatCard icon="mute" label="Nagrania z wyciszeniami" value={`${stats.percentWithMutes.toFixed(1).replace(".", ",")}%`} sub={`${stats.recordingsWithMutes} z przeanalizowanych`} />
                    </div>

                    <div className="layout-2">
                        <div className="card">
                            <div className="card-header"><h2>Ostatnie nagrania</h2></div>
                            <div className="table-wrap">
                                <table className="table">
                                    <thead><tr><th>Nagranie</th><th>Status</th><th>Długość</th><th>Rozmiar</th><th>Dodano</th></tr></thead>
                                    <tbody>
                                        {recent.map((r) => (
                                            <tr key={r.id} className="clickable" onClick={() => navigate(`/recordings/${r.id}`)}>
                                                <td><div className="file-cell"><span className="file-icon"><Icon name="file" /></span><span className="file-name" style={{ maxWidth: 240 }}>{r.originalName}</span></div></td>
                                                <td><StatusBadge status={r.status} progress={r.progress} /></td>
                                                <td className="mono">{formatDuration(r.durationS)}</td>
                                                <td className="mono">{formatBytes(r.sizeBytes)}</td>
                                                <td>{formatDate(r.createdAt)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                        <div className="card">
                            <div className="card-header"><h2>Aktywne oznaczenia</h2></div>
                            {categories.length === 0 ? <span className="t-small muted">Brak oznaczeń.</span> : (
                                <div className="cat-list">
                                    {categories.map(([c, n]) => (
                                        <div key={c} className="cat-row">
                                            <span style={{ width: 120 }}>{categoryLabel(c)}</span>
                                            <span className="bar"><span style={{ width: `${(n / maxCat) * 100}%`, background: CATEGORIES[c]?.color ?? "var(--cat-mild)" }} /></span>
                                            <span className="mono-sm" style={{ width: 32, textAlign: "right" }}>{n}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </>
            )}
        </>
    );
}
