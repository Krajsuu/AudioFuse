import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { uploadRecording } from "../api/recordings";
import { useAuth } from "../auth/useAuth";
import Icon from "../components/Icon";
import { Alert, PageHeader, ProgressBar } from "../components/ui";
import { useJobs } from "../context/JobsContext";
import { useRecorder } from "../context/RecorderContext";
import { formatBytes, formatTime } from "../lib/format";

const EXTENSIONS = ["mp3", "wav", "m4a", "ogg", "flac", "webm"];
const MAX_BYTES = 50 * 1024 * 1024;

function validate(file) {
    const ext = file.name.includes(".") ? file.name.split(".").pop().toLowerCase() : "";
    if (!EXTENSIONS.includes(ext)) return `Nieobsługiwany format „.${ext || "?"}”. Dozwolone: ${EXTENSIONS.join(", ")}.`;
    if (file.size > MAX_BYTES) return `Plik ma ${formatBytes(file.size)}, a limit to ${formatBytes(MAX_BYTES)}.`;
    if (file.size === 0) return "Plik jest pusty.";
    return null;
}

function useUpload() {
    const { token } = useAuth();
    const { refresh } = useJobs();
    const navigate = useNavigate();
    const [progress, setProgress] = useState(null);
    const [error, setError] = useState("");

    async function send(file, fileName) {
        setError("");
        setProgress(0);
        try {
            const rec = await uploadRecording(token, file, setProgress, fileName);
            refresh();
            navigate(`/recordings/${rec.id}`);
        } catch (e) {
            setProgress(null);
            setError(e.status === 415 ? "Serwer odrzucił format pliku." : e.message || "Nie udało się wysłać pliku.");
        }
    }
    return { send, progress, error, setError, busy: progress !== null };
}

function UploadTab() {
    const [file, setFile] = useState(null);
    const [dragging, setDragging] = useState(false);
    const input = useRef(null);
    const { send, progress, error, setError, busy } = useUpload();

    function choose(f) {
        if (!f) return;
        const problem = validate(f);
        setError(problem ?? "");
        setFile(problem ? null : f);
    }

    return (
        <div className="stack">
            {!file ? (
                <div className={`dropzone${dragging ? " dragging" : ""}`} role="button" tabIndex={0}
                     onClick={() => input.current.click()}
                     onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current.click()}
                     onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                     onDragLeave={() => setDragging(false)}
                     onDrop={(e) => { e.preventDefault(); setDragging(false); choose(e.dataTransfer.files[0]); }}>
                    <span className="dropzone-icon"><Icon name="upload" size={26} /></span>
                    <div className="t-h3">Przeciągnij plik audio tutaj</div>
                    <div className="secondary">albo <span style={{ color: "var(--accent-soft)" }}>wybierz z dysku</span> · maks. {formatBytes(MAX_BYTES)}</div>
                    <div className="formats">{EXTENSIONS.map((e) => <span key={e}>{e.toUpperCase()}</span>)}</div>
                    <input ref={input} type="file" hidden accept={EXTENSIONS.map((e) => "." + e).join(",") + ",audio/*"}
                           onChange={(e) => { choose(e.target.files[0]); e.target.value = ""; }} />
                </div>
            ) : (
                <div className="card stack">
                    <div className="selected-file">
                        <span className="file-icon"><Icon name="file" /></span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                            <div className="file-name" style={{ maxWidth: "100%", fontWeight: 500 }}>{file.name}</div>
                            <div className="t-caption muted">{formatBytes(file.size)} · {file.type || "audio"}</div>
                        </div>
                        {!busy && <button className="btn btn-ghost btn-icon" onClick={() => setFile(null)} title="Usuń"><Icon name="x" /></button>}
                    </div>
                    {busy && (
                        <div className="stack" style={{ gap: 8 }}>
                            <ProgressBar value={progress} />
                            <span className="t-caption muted">Wysyłanie… {Math.round(progress * 100)}%</span>
                        </div>
                    )}
                    <div className="row">
                        <span className="t-small muted">Oryginał zostanie zapisany, a analiza uruchomi się w tle.</span>
                        <span className="spacer" />
                        <button className="btn btn-primary" disabled={busy} onClick={() => send(file)}>
                            <Icon name="sparkles" /> {busy ? "Wysyłanie…" : "Analizuj nagranie"}
                        </button>
                    </div>
                </div>
            )}
            {error && <Alert title="Nie można wysłać pliku">{error}</Alert>}
        </div>
    );
}

function RecordTab() {
    const rec = useRecorder();
    const { send, progress, error, busy } = useUpload();
    const previewUrl = useMemo(() => (rec.blob ? URL.createObjectURL(rec.blob) : null), [rec.blob]);
    useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

    function stop() {
        rec.stop();
    }

    function analyze() {
        const ext = rec.blob.type.includes("ogg") ? "ogg" : "webm";
        const stamp = new Date().toISOString().slice(0, 19).replace("T", "_").replaceAll(":", "-");
        send(rec.blob, `nagranie_${stamp}.${ext}`);
    }

    return (
        <div className="card recorder">
            {rec.state !== "recorded" ? (
                <>
                    <button className={`rec-button${rec.state === "recording" ? " recording" : ""}`}
                            onClick={rec.state === "recording" ? stop : rec.start}
                            title={rec.state === "recording" ? "Zakończ nagrywanie" : "Rozpocznij nagrywanie"}>
                        <Icon name={rec.state === "recording" ? "stop" : "mic"} size={34} />
                    </button>
                    <div className="rec-time">{formatTime(rec.elapsed)}</div>
                    <div className="level" aria-hidden>
                        {rec.levels.map((v, i) => <span key={i} style={{ height: `${8 + v * 92}%`, opacity: rec.state === "recording" ? 1 : 0.3 }} />)}
                    </div>
                    <div className="secondary" style={{ maxWidth: 440 }}>
                        {rec.state === "recording"
                            ? "Nagrywanie trwa. Możesz przejść na inną stronę - nagranie nie zostanie przerwane."
                            : "Kliknij, aby nagrać wypowiedź z mikrofonu. Po zakończeniu nagranie przejdzie tę samą analizę co wgrany plik."}
                    </div>
                </>
            ) : (
                <>
                    <span className="dropzone-icon"><Icon name="check" size={26} /></span>
                    <div className="t-h3">Nagranie gotowe · {formatTime(rec.elapsed)}</div>
                    {previewUrl && <audio src={previewUrl} controls style={{ width: "100%", maxWidth: 480 }} />}
                    {busy && <div style={{ width: "100%", maxWidth: 480 }}><ProgressBar value={progress} /></div>}
                    <div className="row" style={{ justifyContent: "center" }}>
                        <button className="btn btn-secondary" disabled={busy} onClick={rec.reset}><Icon name="rotateCcw" /> Nagraj ponownie</button>
                        <button className="btn btn-primary" disabled={busy} onClick={analyze}><Icon name="sparkles" /> {busy ? "Wysyłanie…" : "Analizuj nagranie"}</button>
                    </div>
                </>
            )}
            {(rec.error || error) && <div style={{ width: "100%", textAlign: "left" }}><Alert title="Nagrywanie nieudane">{rec.error || error}</Alert></div>}
        </div>
    );
}

export default function NewAnalysis() {
    const [params, setParams] = useSearchParams();
    const tab = params.get("tab") === "record" ? "record" : "file";

    return (
        <>
            <PageHeader title="Nowa analiza" subtitle="Wgraj plik audio albo nagraj wypowiedź. Analiza odbywa się w tle - wyniki zobaczysz w Panelu analizy." />
            <div className="tabs" role="tablist">
                <button className={`tab${tab === "file" ? " active" : ""}`} onClick={() => setParams({})}><Icon name="upload" size={16} /> Wgraj plik</button>
                <button className={`tab${tab === "record" ? " active" : ""}`} onClick={() => setParams({ tab: "record" })}><Icon name="mic" size={16} /> Nagraj</button>
            </div>
            <div className="split">
                {tab === "file" ? <UploadTab /> : <RecordTab />}
                <aside className="card">
                    <div className="card-header"><h2>Co się stanie dalej</h2></div>
                    <ol className="steps">
                        {[
                            "Oryginalne nagranie trafia do magazynu (MinIO) i pozostaje bez zmian.",
                            "Whisper przepisuje wypowiedź z dokładnością do pojedynczych słów.",
                            "Bielik-Guard ocenia każdy fragment i oznacza treści niepożądane.",
                            "Przeglądasz oznaczenia w Panelu analizy i odsłuchujesz fragmenty.",
                            "Klikasz „Zmoderuj” - dopiero wtedy powstaje wersja z wyciszeniami.",
                        ].map((s, i) => <li key={i}><span className="step-no">{i + 1}</span><span>{s}</span></li>)}
                    </ol>
                </aside>
            </div>
        </>
    );
}
