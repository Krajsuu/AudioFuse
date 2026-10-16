import { useEffect, useRef, useState } from "react";
import { useAuth } from "../auth/useAuth";
import { startMic } from "../audio/micStreamer";
import { openAudioSocket } from "../audio/audioSocket";
import { pcmToWavBlob } from "../audio/wav";

export default function Demo() {
    const { token } = useAuth();
    const socketRef = useRef(null);
    const stopRef = useRef(null);
    const [recording, setRecording] = useState(false);
    const [error, setError] = useState("");
    const sentRef = useRef([]);
    const receivedRef = useRef([]);
    const [result, setResult] = useState(null);

    async function handleStart(){
        sentRef.current = [];
        receivedRef.current = [];
        setError("");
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
                    console.log(`Wyslano lacznie ${sentBytes} bytow ; otrzymano z powrotem ${receivedBytes} bytow`)
                    
                    setResult({
                        original: URL.createObjectURL(pcmToWavBlob(sentRef.current)),
                        censored: URL.createObjectURL(pcmToWavBlob(receivedRef.current))
                    });
                    stopRef.current?.();
                    stopRef.current = null;
                    socketRef.current = null;
                    setRecording(false);
                }
            });
            stopRef.current = await startMic((chunk) => {
                sentBytes += chunk.byteLength;
                socketRef.current?.send(chunk);
                sentRef.current.push(chunk);
            });
            setRecording(true);
        } catch {
            setError("Nie udalo sie wlaczyc mikrofonu (sprawdz zgode w przegladarce)");
        }
    }

    async function handleStop(){
        stopRef.current?.();
        stopRef.current = null;
        socketRef.current?.end();
    }

    useEffect(() => () => {
        stopRef.current?.();
        socketRef.current?.close();
    }, []);

    return(
        <div>
            <h1>DEMO</h1>
            {!recording
                ? <button onClick={handleStart}>Start</button>
                : <button onClick={handleStop}>Stop</button>
            }
            {error && <p>{error}</p>}
            {result && (
                <div>
                    <h2>Oryginał</h2>
                    <audio controls src={result.original} />
                    <h2>Po cenzurze</h2>
                    <audio controls src={result.censored} />
                    <a href={result.censored} download="ocenzurowane.wav">Pobierz</a>
                </div>
            )}
        </div>
        
    );
}