import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

const RecorderContext = createContext(null);

const LEVEL_BARS = 32;

function pickMime() {
    for (const t of ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"]) {
        if (window.MediaRecorder?.isTypeSupported?.(t)) return t;
    }
    return "";
}

export function RecorderProvider({ children }) {
    const [state, setState] = useState("idle");
    const [elapsed, setElapsed] = useState(0);
    const [levels, setLevels] = useState(() => Array(LEVEL_BARS).fill(0));
    const [blob, setBlob] = useState(null);
    const [error, setError] = useState(null);
    const refs = useRef({});

    const cleanup = useCallback(() => {
        const r = refs.current;
        clearInterval(r.timer);
        cancelAnimationFrame(r.raf);
        r.stream?.getTracks().forEach((t) => t.stop());
        r.audioCtx?.close().catch(() => {});
        refs.current = {};
    }, []);

    useEffect(() => cleanup, [cleanup]);

    const start = useCallback(async () => {
        setError(null);
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } });
            const mimeType = pickMime();
            const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
            const chunks = [];
            recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
            recorder.onstop = () => {
                setBlob(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
                setState("recorded");
                cleanup();
            };

            const audioCtx = new AudioContext();
            const analyser = audioCtx.createAnalyser();
            analyser.fftSize = 256;
            audioCtx.createMediaStreamSource(stream).connect(analyser);
            const data = new Uint8Array(analyser.frequencyBinCount);
            const draw = () => {
                analyser.getByteTimeDomainData(data);
                let peak = 0;
                for (const v of data) peak = Math.max(peak, Math.abs(v - 128) / 128);
                setLevels((prev) => [...prev.slice(1), Math.min(1, peak * 1.6)]);
                refs.current.raf = requestAnimationFrame(draw);
            };

            const startedAt = Date.now();
            refs.current = { stream, recorder, audioCtx, raf: requestAnimationFrame(draw),
                timer: setInterval(() => setElapsed((Date.now() - startedAt) / 1000), 200) };
            recorder.start(1000);
            setBlob(null);
            setElapsed(0);
            setState("recording");
        } catch (e) {
            cleanup();
            setError(e.name === "NotAllowedError" ? "Brak dostępu do mikrofonu. Zezwól na nagrywanie w przeglądarce." : "Nie udało się uruchomić mikrofonu.");
        }
    }, [cleanup]);

    const stop = useCallback(() => {
        const rec = refs.current.recorder;
        if (rec && rec.state !== "inactive") rec.stop();
    }, []);

    const reset = useCallback(() => {
        cleanup();
        setBlob(null);
        setElapsed(0);
        setLevels(Array(LEVEL_BARS).fill(0));
        setState("idle");
    }, [cleanup]);

    return (
        <RecorderContext.Provider value={{ state, elapsed, levels, blob, error, start, stop, reset }}>
            {children}
        </RecorderContext.Provider>
    );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useRecorder = () => useContext(RecorderContext);
