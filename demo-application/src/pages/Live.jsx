import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import { openLiveSocket } from "../audio/liveSocket";
import { createLivePlayout } from "../audio/playout";
import Icon from "../components/Icon";
import { Alert, CategoryBadge, PageHeader, StatCard, TextField } from "../components/ui";
import { useJobs } from "../context/JobsContext";
import { categoryClass, categoryLabel, formatDuration, formatTime } from "../lib/format";

const EXAMPLE_URL = "https://liveradio.timesa.pl/2380-1.aac/chunklist.m3u8";
const TICK_MS = 250;
const MAX_SEGMENTS = 200;

const STATES = {
    idle: { label: "Gotowe do startu", cls: "status-queued" },
    connecting: { label: "Łączenie ze źródłem", cls: "status-processing" },
    buffering: { label: "Buforowanie", cls: "status-processing" },
    live: { label: "Na żywo", cls: "status-done" },
    stopping: { label: "Zatrzymywanie", cls: "status-queued" },
    ended: { label: "Zakończono", cls: "status-queued" },
    error: { label: "Błąd", cls: "status-failed" },
};

function MarkedText({ text, flags }) {
    const muted = flags.filter((f) => f.action === "MUTE" && f.text);
    if (!muted.length) return <>{text}</>;
    const parts = [];
    let rest = text;
    let key = 0;
    while (rest) {
        let best = null;
        for (const f of muted) {
            const i = rest.toLowerCase().indexOf(f.text.toLowerCase());
            if (i >= 0 && (!best || i < best.i)) best = { i, f };
        }
        if (!best) { parts.push(<span key={key}>{rest}</span>); break; }
        if (best.i) parts.push(<span key={key++}>{rest.slice(0, best.i)}</span>);
        parts.push(
            <mark key={key++} className={categoryClass(best.f.category)} title={`Wyciszono: ${categoryLabel(best.f.category)}`}>
                <Icon name="mute" size={12} /> {rest.slice(best.i, best.i + best.f.text.length)}
            </mark>,
        );
        rest = rest.slice(best.i + best.f.text.length);
    }
    return <>{parts}</>;
}

function emptyCounters() {
    return { segments: 0, muted: 0, flagOnly: 0, mutedS: 0, audioS: 0, latencySum: 0, lastLatency: null, maxLatency: 0, categories: {} };
}

export default function Live() {
    const { token } = useAuth();
    const { refresh: refreshJobs } = useJobs();
    const [url, setUrl] = useState("");
    const [state, setState] = useState("idle");
    const [error, setError] = useState("");
    const [endReason, setEndReason] = useState("");
    const [recordingId, setRecordingId] = useState(null);
    const [segments, setSegments] = useState([]);
    const [counters, setCounters] = useState(emptyCounters);
    const [clock, setClock] = useState({ streamTime: null, buffered: 0, delay: 0, underruns: 0 });
    const [muted, setMuted] = useState(false);
    const [startedAt, setStartedAt] = useState(null);
    const [now, setNow] = useState(() => Date.now());

    const socket = useRef(null);
    const player = useRef(null);
    const stateRef = useRef(state);
    useEffect(() => { stateRef.current = state; }, [state]);

    const running = ["connecting", "buffering", "live", "stopping"].includes(state);

    const cleanup = useCallback(() => {
        socket.current?.close();
        socket.current = null;
        player.current?.close();
        player.current = null;
    }, []);

    useEffect(() => cleanup, [cleanup]);

    useEffect(() => {
        if (!running) return undefined;
        const t = setInterval(() => {
            setNow(Date.now());
            const p = player.current;
            if (!p) return;
            const st = p.streamTime();
            const { delay, underruns } = p.stats();
            setClock({ streamTime: st, buffered: p.buffered(), delay, underruns });
            if (stateRef.current === "buffering" && st != null && st >= 0 && p.buffered() > 0) setState("live");
        }, TICK_MS);
        return () => clearInterval(t);
    }, [running]);

    function start(e) {
        e?.preventDefault();
        const target = url.trim();
        if (!/^https?:\/\//i.test(target)) {
            setError("Podaj adres zaczynający się od http:// lub https://");
            setState("error");
            return;
        }
        cleanup();
        setError("");
        setEndReason("");
        setSegments([]);
        setCounters(emptyCounters());
        setRecordingId(null);
        setClock({ streamTime: null, buffered: 0, delay: 0, underruns: 0 });
        setStartedAt(Date.now());
        setState("connecting");

        const p = createLivePlayout();
        p.setMuted(muted);
        p.resume();
        player.current = p;

        socket.current = openLiveSocket(token, target, {
            onStatus(msg) {
                if (msg.recordingId) setRecordingId(msg.recordingId);
                if (msg.status === "live" && stateRef.current === "connecting") setState(stateRef.current = "buffering");
                if (msg.status === "error") {
                    setError(msg.error || "Nieznany błąd");
                    setState(stateRef.current = "error");
                }
                if (msg.status === "ended" && stateRef.current !== "error") {
                    setEndReason(msg.reason || "");
                    setState(stateRef.current = "ended");
                }
            },
            onSegment(meta, pcm) {
                if (pcm && player.current) {
                    player.current.push(pcm, {
                        start: meta.segmentStart, end: meta.segmentEnd, latencyMs: meta.latencyMs,
                        sampleRate: meta.sampleRate, channels: meta.channels,
                    });
                }
                if (stateRef.current === "connecting") setState(stateRef.current = "buffering");
                const flags = meta.flags ?? [];
                const mute = flags.filter((f) => f.action === "MUTE");
                setCounters((c) => {
                    const categories = { ...c.categories };
                    flags.forEach((f) => { categories[f.category] = (categories[f.category] ?? 0) + 1; });
                    return {
                        segments: c.segments + 1,
                        muted: c.muted + mute.length,
                        flagOnly: c.flagOnly + flags.length - mute.length,
                        mutedS: c.mutedS + mute.reduce((s, f) => s + Math.max(0, f.endS - f.startS), 0),
                        audioS: Math.max(c.audioS, meta.segmentEnd),
                        latencySum: c.latencySum + meta.latencyMs,
                        lastLatency: meta.latencyMs,
                        maxLatency: Math.max(c.maxLatency, meta.latencyMs),
                        categories,
                    };
                });
                if (meta.transcript?.trim()) {
                    setSegments((list) => [...list, {
                        start: meta.segmentStart, end: meta.segmentEnd, text: meta.transcript.trim(), flags, latencyMs: meta.latencyMs,
                    }].slice(-MAX_SEGMENTS));
                }
            },
            onClose({ expected, reason }) {
                socket.current = null;
                const s = stateRef.current;
                if (s !== "error" && s !== "ended") {
                    if (expected || s === "stopping") {
                        setState("ended");
                    } else {
                        setError(reason || "Połączenie z serwerem zostało przerwane");
                        setState("error");
                    }
                }
                const p = player.current;
                if (p) setTimeout(() => { if (player.current === p) { p.close(); player.current = null; } }, (p.buffered() + 0.5) * 1000);
                setTimeout(refreshJobs, 4000);
            },
        });
    }

    function stop() {
        setState(stateRef.current = "stopping");
        socket.current?.stop();
        player.current?.close();
        player.current = null;
    }

    function toggleMute() {
        setMuted((m) => {
            player.current?.setMuted(!m);
            return !m;
        });
    }

    const st = STATES[state];
    const avgLatency = counters.segments ? counters.latencySum / counters.segments / 1000 : null;
    const playingIdx = clock.streamTime == null ? -1 : segments.findIndex((s) => clock.streamTime >= s.start && clock.streamTime < s.end);
    const elapsed = startedAt ? (now - startedAt) / 1000 : 0;
    const categories = Object.entries(counters.categories).sort((a, b) => b[1] - a[1]);

    return (
        <>
            <PageHeader title="Na żywo" subtitle="Podaj adres radia internetowego - serwer pobiera strumień, wycisza niepożądane treści i odtwarza ocenzurowane audio z niewielkim opóźnieniem." />

            <form className="card stack" style={{ gap: 16 }} onSubmit={start}>
                <div className="row" style={{ alignItems: "flex-end" }}>
                    <div style={{ flex: 1, minWidth: 280 }}>
                        <TextField label="Adres strumienia (HLS .m3u8, Icecast/Shoutcast, http/https)" icon="radio"
                                   placeholder={EXAMPLE_URL} value={url} disabled={running} spellCheck={false}
                                   onChange={(e) => setUrl(e.target.value)} />
                    </div>
                    {running ? (
                        <button type="button" className="btn btn-danger" onClick={stop} disabled={state === "stopping"}>
                            <Icon name="stop" /> Stop
                        </button>
                    ) : (
                        <button type="submit" className="btn btn-primary" disabled={!url.trim()}>
                            <Icon name="play" /> Start
                        </button>
                    )}
                    <button type="button" className="btn btn-ghost btn-icon" onClick={toggleMute} title={muted ? "Włącz dźwięk" : "Wycisz odtwarzanie"}>
                        <Icon name={muted ? "mute" : "volume"} />
                    </button>
                </div>
                <div className="row t-small">
                    <span className={`status ${st.cls}`}><span className="badge-dot" />{st.label}</span>
                    {running && <span className="mono-sm secondary">{formatTime(elapsed)}</span>}
                    <span className="spacer" />
                    {!running && (
                        <span className="muted">
                            Przykład: <button type="button" className="btn btn-ghost btn-sm" style={{ padding: "0 6px" }} onClick={() => setUrl(EXAMPLE_URL)}>
                                <span className="mono-sm">{EXAMPLE_URL}</span>
                            </button>
                        </span>
                    )}
                    {recordingId && <Link to={`/recordings/${recordingId}`} className="t-small">Wpis w historii <Icon name="chevronRight" size={13} /></Link>}
                </div>
                {state === "connecting" && <span className="t-caption muted">Serwer sprawdza adres i łączy się ze źródłem. Pierwszy fragment pojawi się po kilku sekundach (zdanie albo maks. 10 s audio).</span>}
                {state === "buffering" && <span className="t-caption muted">Wypełnianie bufora: odtwarzanie ruszy z opóźnieniem ok. {clock.delay ? clock.delay.toFixed(1) : "…"} s, żeby kolejne fragmenty zdążyły się przetworzyć.</span>}
            </form>

            {state === "error" && <Alert title="Sesja przerwana">{error}</Alert>}
            {state === "ended" && (
                <Alert kind="info" icon="check" title="Sesja zakończona">
                    {endReason ? `${endReason}. ` : ""}Transkrypcja i oznaczenia zostały zapisane w historii{recordingId ? "" : " (jeśli serwer zdążył je utworzyć)"}.
                </Alert>
            )}

            <div className="grid-stats">
                <StatCard icon="clock" label="Opóźnienie" value={clock.delay ? `${clock.delay.toFixed(1).replace(".", ",")} s` : "—"}
                          sub={`bufor ${clock.buffered.toFixed(1).replace(".", ",")} s${clock.underruns ? ` · przerwy: ${clock.underruns}` : ""}`} />
                <StatCard icon="sparkles" label="Przetwarzanie" value={counters.lastLatency != null ? `${(counters.lastLatency / 1000).toFixed(2).replace(".", ",")} s` : "—"}
                          sub={avgLatency != null ? `śr. ${avgLatency.toFixed(2).replace(".", ",")} s · maks. ${(counters.maxLatency / 1000).toFixed(2).replace(".", ",")} s` : "od końca fragmentu do wysłania"} />
                <StatCard icon="waveform" label="Fragmenty" value={counters.segments} sub={`${formatDuration(counters.audioS || null)} audio`} />
                <StatCard icon="mute" label="Wyciszenia" value={counters.muted}
                          sub={`${formatDuration(counters.mutedS)}${counters.flagOnly ? ` · ${counters.flagOnly} tylko oznaczeń` : ""}`} />
            </div>

            <div className="layout-2">
                <div className="card">
                    <div className="card-header">
                        <h2>Transkrypcja na żywo</h2>
                        <span className="spacer" />
                        {clock.streamTime != null && clock.streamTime >= 0 && <span className="mono-sm muted">gra {formatTime(clock.streamTime)}</span>}
                    </div>
                    {segments.length === 0 ? (
                        <div className="empty">
                            <span className="dropzone-icon"><Icon name="radio" size={24} /></span>
                            <div className="t-h3">{running ? "Czekamy na pierwsze słowa" : "Brak transkrypcji"}</div>
                            <div className="t-small secondary">
                                {running ? "Fragmenty pojawią się tutaj, gdy serwer rozpozna mowę. Sama muzyka zwykle nie daje transkrypcji."
                                    : "Uruchom strumień, aby zobaczyć transkrypcję z zaznaczonymi wyciszeniami."}
                            </div>
                        </div>
                    ) : (
                        <div className="segments live-segments">
                            {segments.map((s, i) => {
                                const cats = [...new Set(s.flags.map((f) => f.category))];
                                const upcoming = clock.streamTime != null && s.start > clock.streamTime;
                                return (
                                    <div key={`${s.start}-${i}`} className={`segment${s.flags.length ? " flagged" : ""}${i === playingIdx ? " playing" : ""}${upcoming ? " upcoming" : ""}`}>
                                        <div className="segment-row" style={{ cursor: "default" }}>
                                            <span className="seg-time">{formatTime(s.start)} – {formatTime(s.end)}</span>
                                            <span className="seg-text"><MarkedText text={s.text} flags={s.flags} /></span>
                                            <span className="seg-badges">
                                                {cats.map((c) => <CategoryBadge key={c} category={c} />)}
                                                {upcoming && <span className="t-caption muted">w buforze</span>}
                                            </span>
                                        </div>
                                    </div>
                                );
                            }).reverse()}
                        </div>
                    )}
                </div>

                <div className="stack">
                    <div className="card">
                        <div className="card-header"><h2>Kategorie</h2></div>
                        {categories.length === 0 ? (
                            <span className="t-small muted">{running ? "Na razie bez treści niepożądanych." : "Pojawią się w trakcie sesji."}</span>
                        ) : (
                            <div className="row">{categories.map(([c, n]) => <CategoryBadge key={c} category={c} count={n} />)}</div>
                        )}
                    </div>
                    <div className="card stack" style={{ gap: 10 }}>
                        <div className="card-header" style={{ marginBottom: 0 }}><h2>Jak to działa</h2></div>
                        <p className="t-small secondary" style={{ margin: 0 }}>
                            Serwer pobiera strumień (ffmpeg), dzieli go na zdania detektorem mowy, rozpoznaje tekst (Whisper)
                            i ocenia go klasyfikatorem Bielik-Guard. Wulgaryzmy są wyciszane, zanim audio trafi do przeglądarki.
                        </p>
                        <p className="t-small secondary" style={{ margin: 0 }}>
                            Odsłuch ma jakość 48 kHz stereo, a model analizuje kopię 16 kHz mono. Sesja trwa maks. 30 minut i kończy się
                            po wyjściu z tej strony. Audio nie jest zapisywane - w historii zostaje transkrypcja i oznaczenia.
                        </p>
                    </div>
                </div>
            </div>
        </>
    );
}
