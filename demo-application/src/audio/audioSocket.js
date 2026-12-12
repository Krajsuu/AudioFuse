const WS_URL = (import.meta.env.VITE_API_URL || window.location.origin).replace(/^http/, "ws");

export function openAudioSocket(token, {onAudio, onClose}){
    return new Promise((resolve, reject) => {
        const ws = new WebSocket(`${WS_URL}/ws/audio?token=${encodeURIComponent(token)}`);
        ws.binaryType = "arraybuffer";
        ws.onopen = () => resolve({
            send(chunk) { if (ws.readyState === WebSocket.OPEN) ws.send(chunk);},
            end() { if (ws.readyState === WebSocket.OPEN) ws.send("EOS");},
            close() {ws.close();}
        })
        ws.onerror = () => {
            reject(new Error("Nie udalo sie polaczyc"));
        }
        ws.onmessage = (e) => onAudio(e.data);
        ws.onclose = () => onClose();
    })
}