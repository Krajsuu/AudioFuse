import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { deleteRecording } from "../api/recordings";
import { useAuth } from "../auth/useAuth";
import Icon from "../components/Icon";
import { Alert, EmptyState, PageHeader, ProgressBar, StatusBadge, TextField } from "../components/ui";
import { useJobs } from "../context/JobsContext";
import { formatBytes, formatDate, formatDuration, isActive, sourceIcon, sourceLabel } from "../lib/format";

const FILTERS = [
    ["all", "Wszystkie", () => true],
    ["active", "W trakcie", (r) => isActive(r.status)],
    ["done", "Gotowe", (r) => r.status === "DONE"],
    ["failed", "Błędy", (r) => r.status === "FAILED"],
];

export default function Recordings() {
    const { token } = useAuth();
    const { recordings, loaded, error, refresh } = useJobs();
    const navigate = useNavigate();
    const [filter, setFilter] = useState("all");
    const [query, setQuery] = useState("");
    const [actionError, setActionError] = useState("");

    const match = FILTERS.find((f) => f[0] === filter)[2];
    const shown = recordings.filter((r) => match(r) && r.originalName.toLowerCase().includes(query.toLowerCase()));

    async function remove(e, r) {
        e.stopPropagation();
        if (!window.confirm(`Usunąć nagranie „${r.originalName}”? Oryginał, wyniki analizy i wersje zmoderowane zostaną skasowane.`)) return;
        try {
            await deleteRecording(token, r.id);
            refresh();
        } catch (err) {
            setActionError(err.message);
        }
    }

    return (
        <>
            <PageHeader title="Historia nagrań" subtitle="Wgrane i nagrane pliki oraz sesje radia na żywo wraz ze stanem analizy.">
                <Link to="/analysis/new" className="btn btn-primary"><Icon name="plus" /> Nowa analiza</Link>
            </PageHeader>

            <div className="row">
                <div className="tabs">
                    {FILTERS.map(([key, label, fn]) => (
                        <button key={key} className={`tab${filter === key ? " active" : ""}`} onClick={() => setFilter(key)}>
                            {label} <span className="count">{recordings.filter(fn).length}</span>
                        </button>
                    ))}
                </div>
                <span className="spacer" />
                <div style={{ width: 280 }}>
                    <TextField icon="search" placeholder="Szukaj po nazwie pliku" value={query} onChange={(e) => setQuery(e.target.value)} />
                </div>
            </div>

            {(error || actionError) && <Alert title="Coś poszło nie tak">{actionError || error.message}</Alert>}

            <div className="card" style={{ padding: "20px 8px 8px" }}>
                {!loaded ? (
                    <div className="stack" style={{ padding: 16, gap: 12 }}>
                        {[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 44 }} />)}
                    </div>
                ) : shown.length === 0 ? (
                    <EmptyState icon="waveform" title={recordings.length ? "Brak nagrań dla tego filtra" : "Nie masz jeszcze nagrań"}
                                action={!recordings.length && <Link to="/analysis/new" className="btn btn-primary"><Icon name="upload" /> Wgraj pierwsze nagranie</Link>}>
                        {recordings.length ? "Zmień filtr albo wyszukiwaną frazę." : "Wgraj plik audio albo nagraj wypowiedź, aby rozpocząć analizę."}
                    </EmptyState>
                ) : (
                    <div className="table-wrap">
                        <table className="table">
                            <thead>
                                <tr><th>Nagranie</th><th>Status</th><th>Długość</th><th>Rozmiar</th><th>Dodano</th><th /></tr>
                            </thead>
                            <tbody>
                                {shown.map((r) => (
                                    <tr key={r.id} className="clickable" onClick={() => navigate(`/recordings/${r.id}`)}>
                                        <td>
                                            <div className="file-cell">
                                                <span className="file-icon"><Icon name={sourceIcon(r.source)} /></span>
                                                <div style={{ minWidth: 0 }}>
                                                    <div className="file-name">{r.originalName}</div>
                                                    <div className="t-caption muted">{sourceLabel(r.source)}</div>
                                                </div>
                                            </div>
                                        </td>
                                        <td style={{ minWidth: 140 }}>
                                            {r.source === "LIVE" && r.status === "PROCESSING"
                                                ? <span className="status status-processing"><span className="badge-dot" />Na żywo</span>
                                                : <StatusBadge status={r.status} progress={r.progress} />}
                                            {r.status === "PROCESSING" && r.source !== "LIVE" && <div style={{ marginTop: 8 }}><ProgressBar value={r.progress} /></div>}
                                        </td>
                                        <td className="mono">{formatDuration(r.durationS)}</td>
                                        <td className="mono">{r.hasAudio === false ? "—" : formatBytes(r.sizeBytes)}</td>
                                        <td>{formatDate(r.createdAt)}</td>
                                        <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                                            <button className="btn btn-ghost btn-icon" title="Usuń" disabled={isActive(r.status)} onClick={(e) => remove(e, r)}>
                                                <Icon name="trash" size={17} />
                                            </button>
                                            <Icon name="chevronRight" size={18} className="muted" />
                                        </td>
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
