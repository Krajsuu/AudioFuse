import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import Icon from "../components/Icon";
import { EmptyState, PageHeader, ProgressBar, StatCard, StatusBadge } from "../components/ui";
import { useJobs } from "../context/JobsContext";
import { formatDate, formatDuration, isActive } from "../lib/format";

export default function Dashboard() {
    const { user } = useAuth();
    const { recordings, total, loaded } = useJobs();
    const navigate = useNavigate();

    const active = recordings.filter((r) => isActive(r.status));
    const done = recordings.filter((r) => r.status === "DONE");
    const failed = recordings.filter((r) => r.status === "FAILED");
    const seconds = recordings.reduce((s, r) => s + (r.durationS ?? 0), 0);
    const name = (user?.sub ?? "").split("@")[0];

    return (
        <>
            <PageHeader title={`Dzień dobry${name ? `, ${name}` : ""}`}
                        subtitle={active.length ? `Masz ${active.length} ${active.length === 1 ? "nagranie" : "nagrania"} w trakcie analizy.` : "Wszystkie analizy są zakończone."}>
                <Link to="/recordings" className="btn btn-secondary"><Icon name="history" /> Zobacz historię</Link>
                <Link to="/analysis/new" className="btn btn-primary"><Icon name="plus" /> Nowa analiza</Link>
            </PageHeader>

            <div className="grid-stats">
                <StatCard icon="file" label="Nagrania" value={total} sub={`${done.length} przeanalizowanych`} />
                <StatCard icon="clock" label="Łączny czas audio" value={formatDuration(seconds)} sub="wszystkie nagrania" />
                <StatCard icon="sparkles" label="W trakcie analizy" value={active.length} sub="przetwarzane w tle" />
                <StatCard icon="alert" label="Nieudane" value={failed.length} sub="można przeanalizować ponownie" />
            </div>

            <div className="card">
                <div className="card-header">
                    <h2>Ostatnie nagrania</h2>
                    <span className="spacer" />
                    <Link to="/recordings" className="btn btn-ghost btn-sm">Wszystkie <Icon name="chevronRight" size={14} /></Link>
                </div>
                {loaded && recordings.length === 0 ? (
                    <EmptyState icon="waveform" title="Zacznij od pierwszej analizy"
                                action={<Link to="/analysis/new" className="btn btn-primary"><Icon name="upload" /> Wgraj nagranie</Link>}>
                        Wgraj plik lub nagraj wypowiedź - wyniki pojawią się tutaj.
                    </EmptyState>
                ) : (
                    <div className="table-wrap">
                        <table className="table">
                            <tbody>
                                {recordings.slice(0, 6).map((r) => (
                                    <tr key={r.id} className="clickable" onClick={() => navigate(`/recordings/${r.id}`)}>
                                        <td><div className="file-cell"><span className="file-icon"><Icon name={r.source === "STREAM" ? "mic" : "file"} /></span><span className="file-name">{r.originalName}</span></div></td>
                                        <td style={{ width: 180 }}>
                                            <StatusBadge status={r.status} progress={r.progress} />
                                            {r.status === "PROCESSING" && <div style={{ marginTop: 8 }}><ProgressBar value={r.progress} /></div>}
                                        </td>
                                        <td className="mono" style={{ width: 120 }}>{formatDuration(r.durationS)}</td>
                                        <td style={{ width: 170 }}>{formatDate(r.createdAt)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </>
    );
}
