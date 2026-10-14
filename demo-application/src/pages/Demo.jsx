import { useEffect, useRef, useState } from "react";
import { useAuth } from "../auth/useAuth";
import { startMic } from "../audio/micStreamer";
import { openAudioSocket } from "../audio/audioSocket";

export default function Demo() {
    const { token } = useAuth();
    const socketRef = useRef(null);
    const stopRef = useRef(null);
    const [recording, setRecording] = useState(false);
    const [error, setError] = useState("");

    async function handleStart(){
        setError("");
        let sentBytes = 0;
        let receivedBytes = 0;
        try{
            socketRef.current = await openAudioSocket(token, {
                onAudio: (buf) => {
                    console.log("Odpowiedz", buf.byteLength);
                    receivedBytes += buf.byteLength;
                },
                onClose: () => {
                    console.log(`Wyslano lacznie ${sentBytes} bytow ; otrzymano z powrotem ${receivedBytes} bytow`)
                    stopRef.current?.();
                    stopRef.current = null;
                    socketRef.current = null;
                    setRecording(false);
                }
            });
            stopRef.current = await startMic((chunk) => {
                sentBytes += chunk.byteLength;
                socketRef.current?.send(chunk)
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
        </div>
    );
}