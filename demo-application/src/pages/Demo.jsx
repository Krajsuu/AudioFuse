import { useEffect, useRef, useState } from "react";
import { useAuth } from "../auth/useAuth";
import { startMic } from "../audio/micStreamer";
import { openAudioSocket } from "../audio/audioSocket";
import { pcmToWavBlob } from "../audio/wav";

export default function Demo() {
    const { token } = useAuth();
    const socketRef = useRef(null);
    const [processing, setProcessing] = useState(false);
    const [seconds, setSeconds] = useState(0);
    const stopRef = useRef(null);
    const [recording, setRecording] = useState(false);
    const [error, setError] = useState("");
    const sentRef = useRef([]);
    const receivedRef = useRef([]);
    const [result, setResult] = useState(null);
    const timeoutRef = useRef(null);
    const cancelledRef = useRef(false);

    function reset(){
        cancelledRef.current = true;
        clearTimeout(timeoutRef.current);
        stopRef.current?.();
        stopRef.current = null;
        socketRef.current?.close();
        socketRef.current = null;
        setRecording(false);
        setProcessing(false);
    }

    async function handleStart(){
        sentRef.current = [];
        receivedRef.current = [];
        cancelledRef.current = false;
        setError("");
        setSeconds(0);
        let sentBytes = 0;
        let receivedBytes = 0;

        if (result) {
            URL.revokeObjectURL(result.original);
            URL.revokeObjectURL(result.censored);
        }

        try{
            socketRef.current = await openAudioSocket(token, {
                onAudio: (buf) => {
                    receivedRef.current.push(buf);
                    console.log("Odpowiedz", buf.byteLength);
                    receivedBytes += buf.byteLength;
                },
                onClose: () => {
                    clearTimeout(timeoutRef.current);
                    if (cancelledRef.current) return;
                    console.log(`Wyslano lacznie ${sentBytes} bytow ; otrzymano z powrotem ${receivedBytes} bytow`)

                    setResult({
                        original: URL.createObjectURL(pcmToWavBlob(sentRef.current)),
                        censored: URL.createObjectURL(pcmToWavBlob(receivedRef.current))
                    });
                    stopRef.current?.();
                    stopRef.current = null;
                    socketRef.current = null;
                    setRecording(false);
                    setProcessing(false);
                }
            });
            stopRef.current = await startMic((chunk) => {
                sentBytes += chunk.byteLength;
                socketRef.current?.send(chunk);
                sentRef.current.push(chunk);
            });
            setRecording(true);
        } catch (e) {
            console.error(e);
            reset();
            setError(e.message === "Nie udalo sie polaczyc"
                ? "Nie udalo sie polaczyc z serwerem. Sesja mogla wygasnac, zaloguj sie ponownie."
                : "Nie udalo sie wlaczyc mikrofonu (sprawdz zgode w przegladarce)");
        }
    }

    async function handleStop(){
        setProcessing(true);
        setRecording(false);
        stopRef.current?.();
        stopRef.current = null;
        socketRef.current?.end();
        timeoutRef.current = setTimeout(() => {
            reset();
            setError("Serwer nie odpowiedzial na czas. Sprobuj ponownie.");
        }, 30000);
    }

    useEffect(() => () => {
        cancelledRef.current = true;
        clearTimeout(timeoutRef.current);
        stopRef.current?.();
        socketRef.current?.close();
    }, []);

    useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
    }, [recording]);

    function formatTime(s) {
        return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    }

    return(
        <div>
            <h1>Demo</h1>
            <p className="muted">
                Nagraj 15–30 sekund mowy. Wynik pojawi się kilkanaście sekund po zatrzymaniu.
            </p>

            <div className="card recorder">
                {recording && (
                    <div className="rec">
                        <span className="rec-dot" /> {formatTime(seconds)}
                    </div>
                )}
                {processing && <p className="muted">Przetwarzanie nagrania… (do kilkunastu sekund)</p>}
                {!recording
                    ? <button className="btn btn-primary btn-lg" onClick={handleStart} disabled={processing}>Start</button>
                    : <button className="btn btn-danger btn-lg" onClick={handleStop}>Stop</button>
                }
                {processing && <button className="btn" onClick={reset}>Anuluj</button>}
                {error && <p className="error">{error}</p>}
            </div>

            {result && (
                <div className="results">
                    <div className="card">
                        <h2>Oryginał</h2>
                        <audio controls src={result.original} />
                    </div>
                    <div className="card">
                        <h2>Po cenzurze</h2>
                        <audio controls src={result.censored} />
                        <a className="btn" href={result.censored} download="ocenzurowane.wav">Pobierz</a>
                    </div>
                </div>
            )}
        </div>
    );
}