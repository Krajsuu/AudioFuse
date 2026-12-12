import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
    deleteRecording, getAudioBlob, getRecording, getSegments, moderateRecording, reanalyzeRecording, updateFlag,
} from "../api/recordings";
import { useAuth } from "../auth/useAuth";
import Icon from "../components/Icon";
import { Alert, CategoryBadge, EmptyState, ProgressBar, StatCard, StatusBadge } from "../components/ui";
import { useJobs } from "../context/JobsContext";
import {
    CATEGORIES, categoryClass, categoryLabel, formatBytes, formatDate, formatDuration, formatPercent, formatTime, isActive,
    sourceLabel,
} from "../lib/format";

const POLL_MS = 2500;
const PEAKS = 180;
const FRAGMENT_PAD = 0.4;

function saveBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function computePeaks(blob, count) {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    try {
        const buffer = await ctx.decodeAudioData(await blob.arrayBuffer());
        const data = buffer.getChannelData(0);
        const step = Math.max(1, Math.floor(data.length / count));
        const peaks = [];
        for (let i = 0; i < count; i++) {
            let max = 0;
            for (let j = i * step; j < Math.min(data.length, (i + 1) * step); j += 8) max = Math.max(max, Math.abs(data[j]));
            peaks.push(max);
        }
        const top = Math.max(...peaks, 0.001);
        return peaks.map((p) => p / top);
    } finally {
        ctx.close().catch(() => {});
    }
}

function TranscriptText({ segment }) {
    const words = segment.words ?? [];
    if (!words.length || !segment.flags.length) return <span>{segment.transcript}</span>;
    return (
        <span>
            {words.map((w, i) => {
                const flag = segment.flags.find((f) => w.start < f.endS - 0.01 && w.end > f.startS + 0.01);
                const text = (i ? " " : "") + w.word;
                if (!flag) return <span key={i}>{text}</span>;
                return (
                    <span key={i}>{i ? " " : ""}<mark className={`${categoryClass(flag.category)}${flag.status === "DISMISSED" ? " dismissed" : ""}`}
                                                         title={categoryLabel(flag.category)}>{w.word}</mark></span>
                );
            })}
        </span>
    );
}

function FlagCard({ flag, onPlay, onToggle, busy }) {
    const dismissed = flag.status === "DISMISSED";
    return (
        <div className={`flag-card${dismissed ? " dismissed" : ""}`}>
            <CategoryBadge category={flag.category} dismissed={dismissed} />
            <span className="flag-text">„{flag.text}”</span>
            <div className="flag-meta">
                <span className="mono-sm">{formatTime(flag.startS, true)} – {formatTime(flag.endS, true)}</span>
                {flag.score != null && (
                    <span className="score" title="Pewność klasyfikatora">
                        <span className="progress"><span style={{ width: `${Math.round(flag.score * 100)}%` }} /></span>
                        {formatPercent(flag.score)}
                    </span>
                )}
                <span className="row" style={{ gap: 6 }}>
                    <Icon name={flag.action === "MUTE" ? "mute" : "eyeOff"} size={14} />
                    {flag.action === "MUTE" ? "Do wyciszenia" : "Tylko oznaczenie"}
                </span>
                {flag.source && flag.source !== "BIELIK" && <span>źródło: {flag.source === "LEXICON" ? "słownik" : flag.source.toLowerCase()}</span>}
            </div>
            <div className="row">
                {onPlay && <button className="btn btn-secondary btn-sm" onClick={() => onPlay(flag.startS, flag.endS)}><Icon name="play" size={13} /> Odtwórz fragment</button>}
                <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => onToggle(flag)}
                        title={dismissed ? "Przywróć oznaczenie" : "Odrzuć oznaczenie - nie zostanie wyciszone przy moderacji"}>
                    <Icon name={dismissed ? "rotateCcw" : "x"} size={14} /> {dismissed ? "Przywróć" : "Usuń oznaczenie"}
                </button>
            </div>
        </div>
    );
}

export default function AnalysisPanel() {
    const { id } = useParams();
    const { token } = useAuth();
    const { refresh: refreshJobs } = useJobs();
    const navigate = useNavigate();

    const [detail, setDetail] = useState(null);
    const [segments, setSegments] = useState([]);
    const [loadError, setLoadError] = useState(null);
    const [actionError, setActionError] = useState("");
    const [notice, setNotice] = useState("");
    const [busyFlag, setBusyFlag] = useState(null);
    const [moderating, setModerating] = useState(false);

    const [audioUrl, setAudioUrl] = useState(null);
    const [audioError, setAudioError] = useState(false);
    const [audioAttempt, setAudioAttempt] = useState(0);
    const [peaks, setPeaks] = useState(null);
    const [playing, setPlaying] = useState(false);
    const [current, setCurrent] = useState(0);
    const [mediaDuration, setMediaDuration] = useState(null);
    const audio = useRef(null);
    const stopAt = useRef(null);

    const [filter, setFilter] = useState("all");
    const [open, setOpen] = useState(() => new Set());

    const recording = detail?.recording;
    const status = recording?.status;
    const live = recording?.source === "LIVE";
    const noAudio = recording?.hasAudio === false;

    const fetchAll = useCallback(() => Promise.all([getRecording(token, id), getSegments(token, id)]), [token, id]);
    const apply = useCallback(([d, s]) => { setDetail(d); setSegments(s); setLoadError(null); }, []);
    const load = useCallback(() => fetchAll().then(apply, setLoadError), [fetchAll, apply]);

    const moderationStatus = detail?.moderationStatus ?? "NONE";
    const moderationPending = moderationStatus === "PENDING";
    const processingNow = isActive(status) || moderationPending;
    useEffect(() => {
        let cancelled = false;
        const run = () => fetchAll().then((data) => !cancelled && apply(data), (e) => !cancelled && setLoadError(e));
        run();
        const t = processingNow ? setInterval(run, POLL_MS) : null;
        return () => { cancelled = true; clearInterval(t); };
    }, [fetchAll, apply, processingNow]);

    useEffect(() => { if (status && !isActive(status)) refreshJobs(); }, [status, refreshJobs]);

    const hasRecording = Boolean(recording);
    useEffect(() => {
        if (!hasRecording || noAudio) return undefined;
        let url = null;
        let cancelled = false;
        getAudioBlob(token, id, "original")
            .then(async (blob) => {
                if (cancelled) return;
                url = URL.createObjectURL(blob);
                setAudioUrl(url);
                setAudioError(false);
                try { const p = await computePeaks(blob, PEAKS); if (!cancelled) setPeaks(p); } catch { if (!cancelled) setPeaks(null); }
            })
            .catch(() => !cancelled && setAudioError(true));
        return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
    }, [hasRecording, noAudio, token, id, audioAttempt]);

    const duration = recording?.durationS || mediaDuration || 0;
    const flags = useMemo(() => segments.flatMap((s) => s.flags), [segments]);
    const activeFlags = flags.filter((f) => f.status === "ACTIVE");
    const muteFlags = activeFlags.filter((f) => f.action === "MUTE");
    const flaggedSegments = segments.filter((s) => s.flags.length > 0);
    const shownSegments = filter === "flagged" ? flaggedSegments : segments;
    const lastEnd = segments.length ? segments[segments.length - 1].endS : 0;
    const mutedSeconds = muteFlags.reduce((s, f) => s + Math.max(0, f.endS - f.startS), 0);
    const byCategory = Object.entries(activeFlags.reduce((acc, f) => ({ ...acc, [f.category]: (acc[f.category] ?? 0) + 1 }), {}))
        .sort((a, b) => b[1] - a[1]);
    const playingSegment = segments.find((s) => current >= s.startS && current < s.endS);

    function togglePlay() {
        const el = audio.current;
        if (!el) return;
        stopAt.current = null;
        if (el.paused) el.play(); else el.pause();
    }

    function playRange(start, end) {
        const el = audio.current;
        if (!el) return;
        el.currentTime = Math.max(0, start - FRAGMENT_PAD);
        stopAt.current = end + FRAGMENT_PAD;
        el.play();
    }

    function seekFromTimeline(e) {
        const el = audio.current;
        if (!el || !duration) return;
        const rect = e.currentTarget.getBoundingClientRect();
        el.currentTime = ((e.clientX - rect.left) / rect.width) * duration;
        stopAt.current = null;
    }

    function onTimeUpdate() {
        const el = audio.current;
        setCurrent(el.currentTime);
        if (stopAt.current != null && el.currentTime >= stopAt.current) {
            el.pause();
            stopAt.current = null;
        }
    }

    async function toggleFlag(flag) {
        setBusyFlag(flag.id);
        setActionError("");
        try {
            await updateFlag(token, flag.id, flag.status === "DISMISSED" ? "ACTIVE" : "DISMISSED");
            await load();
        } catch (e) {
            setActionError(e.message);
        } finally {
            setBusyFlag(null);
        }
    }

    async function download(variant) {
        setActionError("");
        try {
            const blob = await getAudioBlob(token, id, variant);
            const base = recording.originalName.replace(/\.[^.]+$/, "");
            saveBlob(blob, variant === "moderated" ? `${base}_zmoderowane.mp3` : recording.originalName);
        } catch (e) {
            setActionError(e.status === 404 ? "Ta wersja pliku nie jest jeszcze dostępna." : e.message);
        }
    }

    async function moderate() {
        setModerating(true);
        setActionError("");
        setNotice("");
        try {
            await moderateRecording(token, id);
            await load();
        } catch (e) {
            setActionError(e.message);
        } finally {
            setModerating(false);
        }
    }

    async function reanalyze() {
        setActionError("");
        try {
            await reanalyzeRecording(token, id);
            setSegments([]);
            await load();
            refreshJobs();
        } catch (e) {
            setActionError(e.message);
        }
    }

    async function remove() {
        if (!window.confirm(`Usunąć nagranie „${recording.originalName}”? Tej operacji nie można cofnąć.`)) return;
        try {
            await deleteRecording(token, id);
            refreshJobs();
            navigate("/recordings");
        } catch (e) {
            setActionError(e.message);
        }
    }

    function toggleOpen(segId) {
        setOpen((prev) => {
            const next = new Set(prev);
            if (next.has(segId)) next.delete(segId); else next.add(segId);
            return next;
        });
    }

    if (loadError) {
        return (
            <EmptyState icon="alert" title={loadError.status === 404 || loadError.status === 403 ? "Nie znaleziono nagrania" : "Nie udało się wczytać nagrania"}
                        action={
                            <div className="row" style={{ justifyContent: "center" }}>
                                <Link to="/recordings" className="btn btn-secondary"><Icon name="arrowLeft" /> Wróć do historii</Link>
                                {loadError.status !== 404 && loadError.status !== 403 && (
                                    <button className="btn btn-primary" onClick={load}><Icon name="refresh" /> Spróbuj ponownie</button>
                                )}
                            </div>
                        }>
                {loadError.status === 404 || loadError.status === 403 ? "Nagranie mogło zostać usunięte albo należy do innego użytkownika." : loadError.message}
            </EmptyState>
        );
    }
    if (!detail) {
        return (
            <div className="stack">
                <div className="skeleton" style={{ height: 48, width: 420 }} />
                <div className="grid-stats">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 118 }} />)}</div>
                <div className="skeleton" style={{ height: 180 }} />
            </div>
        );
    }

    const stats = detail.stats;
    const config = detail.analysisConfig ?? {};
    const processing = processingNow;

    return (
        <>
            <div className="page-header">
                <div className="title">
                    <Link to="/recordings" className="t-small row" style={{ gap: 6, color: "var(--text-muted)" }}><Icon name="arrowLeft" size={14} /> Historia nagrań</Link>
                    <div className="row">
                        <h1 className="t-h1 file-name" style={{ maxWidth: 640 }} title={recording.originalName}>{recording.originalName}</h1>
                        <StatusBadge status={status} progress={recording.progress} />
                    </div>
                    <p>
                        {sourceLabel(recording.source)}
                        {live ? <> · <span className="mono-sm" style={{ overflowWrap: "anywhere" }}>{recording.streamUrl}</span></> : <> · {formatBytes(recording.sizeBytes)}</>}
                        {" "}· {live ? "rozpoczęto" : "dodano"} {formatDate(recording.createdAt)}
                    </p>
                </div>
                <div className="actions">
                    {!noAudio && <button className="btn btn-secondary" onClick={() => download("original")}><Icon name="download" /> Oryginał</button>}
                    {!noAudio && (status === "DONE" || status === "FAILED") && (
                        <button className="btn btn-ghost" onClick={reanalyze} title="Uruchom analizę ponownie"><Icon name="refresh" /> Analizuj ponownie</button>
                    )}
                    <button className="btn btn-danger btn-icon" onClick={remove} disabled={processing} title="Usuń nagranie"><Icon name="trash" /></button>
                </div>
            </div>

            {status === "FAILED" && <Alert title="Analiza nie powiodła się">{recording.errorMessage || "Spróbuj uruchomić analizę ponownie."}</Alert>}
            {live && status === "DONE" && recording.errorMessage && <Alert kind="warning" title="Sesję przerwało źródło">{recording.errorMessage}</Alert>}
            {live && (
                <Alert kind="info" icon="radio" title="Sesja radia na żywo">
                    {processing
                        ? "Sesja wciąż trwa na stronie „Na żywo”. Fragmenty dopisują się na bieżąco."
                        : "Audio z sesji na żywo nie jest zapisywane. Poniżej transkrypcja, oznaczenia i statystyki z czasu emisji."}
                </Alert>
            )}
            {processing && !live && (
                <div className="card stack" style={{ gap: 12 }}>
                    <div className="row">
                        <Icon name="sparkles" size={18} className="secondary" />
                        <span className="t-label">{status === "PROCESSING" ? "Analiza w toku - transkrypcja i klasyfikacja fragmentów" : "Nagranie czeka w kolejce na analizę"}</span>
                        <span className="spacer" />
                        <span className="mono-sm secondary">{formatPercent(recording.progress)}</span>
                    </div>
                    <ProgressBar value={recording.progress} />
                    <span className="t-caption muted">Możesz przejść na inną stronę - analiza trwa na serwerze, a wyniki pojawią się tutaj automatycznie.</span>
                </div>
            )}
            {actionError && <Alert title="Operacja nieudana">{actionError}</Alert>}
            {notice && <Alert kind="info" icon="mute">{notice}</Alert>}

            <div className="grid-stats">
                <StatCard icon="clock" label="Długość" value={formatDuration(duration || null)} sub={detail.sampleRate ? `${detail.sampleRate / 1000} kHz · ${detail.channels === 1 ? "mono" : `${detail.channels} kanały`}` : "—"} />
                <StatCard icon="waveform" label="Fragmenty" value={segments.length} sub={`${flaggedSegments.length} z oznaczeniami`} />
                <StatCard icon="alert" label="Oznaczenia" value={activeFlags.length} sub={flags.length > activeFlags.length ? `${flags.length - activeFlags.length} odrzucone` : "wszystkie aktywne"} />
                <StatCard icon="mute" label={live ? "Wyciszono" : "Do wyciszenia"} value={formatDuration(mutedSeconds)} sub={duration ? `${formatPercent(mutedSeconds / duration)} nagrania` : "—"} />
            </div>

            {!noAudio && <div className="card player">
                <div className="player-controls">
                    <button className="play-btn" onClick={togglePlay} disabled={!audioUrl} title={playing ? "Pauza" : "Odtwórz"}>
                        <Icon name={playing ? "pause" : "play"} size={18} />
                    </button>
                    <div>
                        <div className="mono">{formatTime(current)} / {formatTime(duration)}</div>
                        <div className="t-caption muted">
                            {audioError ? (
                                <>Nie udało się wczytać pliku audio · <button className="btn btn-ghost btn-sm" style={{ padding: "0 6px" }} onClick={() => { setAudioError(false); setAudioAttempt((n) => n + 1); }}>Spróbuj ponownie</button></>
                            ) : !audioUrl ? "Wczytywanie nagrania…" : playingSegment ? `Fragment ${playingSegment.idx + 1}` : "Oryginał"}
                        </div>
                    </div>
                    <span className="spacer" />
                    <div className="legend">
                        {Object.keys(CATEGORIES).filter((c) => flags.some((f) => f.category === c)).map((c) => <CategoryBadge key={c} category={c} />)}
                    </div>
                </div>
                <div className="timeline" onClick={seekFromTimeline} role="slider" aria-label="Pozycja odtwarzania"
                     aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(current)} tabIndex={0}
                     onKeyDown={(e) => {
                         if (!audio.current) return;
                         if (e.key === "ArrowRight") audio.current.currentTime += 5;
                         if (e.key === "ArrowLeft") audio.current.currentTime -= 5;
                         if (e.key === " ") { e.preventDefault(); togglePlay(); }
                     }}>
                    <div className="bars">
                        {(peaks ?? Array(PEAKS).fill(0.08)).map((p, i) => <i key={i} className={p > 0.55 ? "hi" : ""} style={{ height: `${Math.max(6, p * 100)}%` }} />)}
                    </div>
                    {duration > 0 && flags.map((f) => (
                        <div key={f.id} className={`region ${categoryClass(f.category)}${f.status === "DISMISSED" ? " dismissed" : ""}`}
                             title={`${categoryLabel(f.category)}: „${f.text}”`}
                             style={{ left: `${(f.startS / duration) * 100}%`, width: `${Math.max(0.4, ((f.endS - f.startS) / duration) * 100)}%` }} />
                    ))}
                    {processing && duration > 0 && <div className="processed" style={{ left: `${(lastEnd / duration) * 100}%` }} />}
                    {duration > 0 && <div className="cursor" style={{ left: `${(current / duration) * 100}%` }} />}
                </div>
                <div className="time-labels mono-sm muted">
                    <span>00:00</span><span>{formatTime(duration / 2)}</span><span>{formatTime(duration)}</span>
                </div>
                {audioUrl && (
                    <audio ref={audio} src={audioUrl} preload="auto" onTimeUpdate={onTimeUpdate}
                           onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
                           onLoadedMetadata={(e) => Number.isFinite(e.currentTarget.duration) && setMediaDuration(e.currentTarget.duration)} />
                )}
            </div>}

            <div className="layout-2">
                <div className="card">
                    <div className="card-header">
                        <h2>Transkrypcja</h2>
                        <span className="spacer" />
                        <div className="tabs">
                            <button className={`tab${filter === "all" ? " active" : ""}`} onClick={() => setFilter("all")}>Wszystkie <span className="count">{segments.length}</span></button>
                            <button className={`tab${filter === "flagged" ? " active" : ""}`} onClick={() => setFilter("flagged")}>Oznaczone <span className="count">{flaggedSegments.length}</span></button>
                        </div>
                    </div>
                    {shownSegments.length === 0 ? (
                        <EmptyState icon={processing ? "sparkles" : "check"}
                                    title={processing ? "Czekamy na pierwsze fragmenty" : filter === "flagged" ? "Brak treści do wyciszenia" : "Brak rozpoznanej mowy"}>
                            {processing ? "Fragmenty pojawią się tutaj w trakcie analizy." : filter === "flagged" ? "Klasyfikator nie znalazł w nagraniu treści niepożądanych." : "W nagraniu nie wykryto wypowiedzi."}
                        </EmptyState>
                    ) : (
                        <div className="segments">
                            {shownSegments.map((s) => {
                                const isOpen = open.has(s.id);
                                const cats = [...new Set(s.flags.filter((f) => f.status === "ACTIVE").map((f) => f.category))];
                                return (
                                    <div key={s.id} className={`segment${s.flags.length ? " flagged" : ""}${playingSegment?.id === s.id && playing ? " playing" : ""}`}>
                                        <div className="segment-row" onClick={() => toggleOpen(s.id)}>
                                            <span className="seg-time">{formatTime(s.startS)} – {formatTime(s.endS)}</span>
                                            <span className="seg-text"><TranscriptText segment={s} /></span>
                                            <span className="seg-badges">
                                                {cats.map((c) => <CategoryBadge key={c} category={c} />)}
                                                {s.flags.length > 0 && !cats.length && <span className="t-caption muted">odrzucone</span>}
                                                <Icon name={isOpen ? "chevronDown" : "chevronRight"} size={16} className="muted" />
                                            </span>
                                        </div>
                                        {isOpen && (
                                            <div className="seg-details">
                                                <div className="row">
                                                    {!noAudio && <button className="btn btn-secondary btn-sm" onClick={() => playRange(s.startS, s.endS)} disabled={!audioUrl}>
                                                        <Icon name="play" size={13} /> Odtwórz fragment
                                                    </button>}
                                                    <span className="t-caption muted">
                                                        STT {s.sttMs} ms{s.moderationMs != null && ` · moderacja ${s.moderationMs} ms`}
                                                    </span>
                                                </div>
                                                {s.flags.length === 0 && <span className="t-small muted">Fragment bez treści niepożądanych.</span>}
                                                {s.flags.map((f) => (
                                                    <FlagCard key={f.id} flag={f} busy={busyFlag === f.id}
                                                              onPlay={noAudio ? null : playRange} onToggle={toggleFlag} />
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                <div className="stack">
                    {!noAudio && <div className="card stack" style={{ gap: 14 }}>
                        <div className="row"><span className="stat-icon"><Icon name="mute" size={17} /></span><h2 className="t-h3">Moderacja</h2></div>
                        <p className="t-small secondary" style={{ margin: 0 }}>
                            Wyciszenia nakładane są dopiero po kliknięciu „Zmoderuj”. Odrzucone oznaczenia i oznaczenia
                            „tylko do wglądu” (np. samookaleczenie) nie są wyciszane.
                        </p>
                        <div className="t-small">
                            <strong>{muteFlags.length}</strong> <span className="secondary">{muteFlags.length === 1 ? "fragment" : "fragmentów"} do wyciszenia · {formatDuration(mutedSeconds)}</span>
                        </div>
                        <button className="btn btn-primary btn-block" onClick={moderate} disabled={status !== "DONE" || moderating || moderationPending || !muteFlags.length}>
                            <Icon name="mute" /> {moderating ? "Zlecanie…" : moderationPending ? "Moderacja w toku…" : detail.moderatedAvailable ? "Zmoderuj ponownie" : "Zmoderuj nagranie"}
                        </button>
                        <button className="btn btn-secondary btn-block" onClick={() => download("moderated")} disabled={!detail.moderatedAvailable}>
                            <Icon name="download" /> Pobierz zmoderowaną wersję
                        </button>
                        {moderationPending && <span className="t-caption muted">Trwa nakładanie wyciszeń. Przycisk pobierania odblokuje się automatycznie.</span>}
                        {moderationStatus === "FAILED" && <Alert title="Moderacja nieudana">{detail.moderationError || "Nie udało się utworzyć wersji z wyciszeniami."}</Alert>}
                        {status === "DONE" && !muteFlags.length && <span className="t-caption muted">Brak aktywnych oznaczeń do wyciszenia.</span>}
                    </div>}

                    <div className="card">
                        <div className="card-header"><h2>Kategorie</h2></div>
                        {byCategory.length === 0 ? (
                            <span className="t-small muted">{processing ? "Pojawią się w trakcie analizy." : "Nie wykryto treści niepożądanych."}</span>
                        ) : (
                            <div className="cat-list">
                                {byCategory.map(([c, n]) => (
                                    <div key={c} className="cat-row">
                                        <span style={{ width: 120 }}>{categoryLabel(c)}</span>
                                        <span className="bar"><span style={{ width: `${(n / byCategory[0][1]) * 100}%`, background: CATEGORIES[c]?.color ?? "var(--cat-mild)" }} /></span>
                                        <span className="mono-sm" style={{ width: 24, textAlign: "right" }}>{n}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="card">
                        <div className="card-header"><h2>{live ? "Informacje o sesji" : "Informacje o pliku"}</h2></div>
                        <dl className="kv">
                            {live ? (
                                <>
                                    <dt>Źródło</dt><dd className="mono-sm">{recording.streamUrl}</dd>
                                    <dt>Audio</dt><dd>nie zapisano (16 kHz mono)</dd>
                                </>
                            ) : (
                                <>
                                    <dt>Format</dt><dd>{recording.contentType || "—"}</dd>
                                    <dt>Rozmiar</dt><dd>{formatBytes(recording.sizeBytes)}</dd>
                                </>
                            )}
                            <dt>Długość</dt><dd>{formatDuration(duration || null)}</dd>
                            <dt>Dodano</dt><dd>{formatDate(recording.createdAt)}</dd>
                            <dt>{live ? "Zakończono" : "Przeanalizowano"}</dt><dd>{formatDate(recording.analyzedAt)}</dd>
                            {stats && <><dt>Słowa</dt><dd>{stats.wordCount}</dd></>}
                            {stats && <><dt>Czas analizy</dt><dd>{formatDuration(stats.processingS)}</dd></>}
                            {stats?.rtf != null && <><dt>RTF</dt><dd className="mono">{stats.rtf.toFixed(3)}</dd></>}
                            {config.model && <><dt>Model ASR</dt><dd className="mono">{String(config.model)}{config.beamSize ? ` · beam ${config.beamSize}` : ""}</dd></>}
                            {config.vad != null && <><dt>Filtr VAD</dt><dd>{config.vad ? "tak" : "nie"}</dd></>}
                        </dl>
                    </div>
                </div>
            </div>
        </>
    );
}
