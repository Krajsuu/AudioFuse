export function wsUrl(path, params = {}) {
    const base = new URL(import.meta.env.VITE_API_URL || window.location.origin, window.location.href);
    base.protocol = base.protocol === "https:" ? "wss:" : "ws:";
    const url = new URL(path, base);
    Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
    return url.toString();
}

export function openLiveSocket(token, streamUrl, { onStatus, onSegment, onClose }) {
    const ws = new WebSocket(wsUrl("/ws/live", { url: streamUrl, token }));
    ws.binaryType = "arraybuffer";
    let pending = null;
    let closedByUs = false;

    ws.onmessage = (e) => {
        if (typeof e.data !== "string") {
            if (pending) onSegment(pending, e.data);
            pending = null;
            return;
        }
        let msg;
        try { msg = JSON.parse(e.data); } catch { return; }
        if (msg.transcript !== undefined && msg.segmentEnd !== undefined) {
            if (msg.audioBytes > 0) pending = msg;
            else onSegment(msg, null);
        } else {
            onStatus(msg);
        }
    };
    ws.onclose = (e) => onClose({ code: e.code, reason: e.reason, expected: closedByUs });

    return {
        stop() {
            closedByUs = true;
            if (ws.readyState === WebSocket.OPEN) ws.send("STOP");
            else ws.close();
        },
        close() {
            closedByUs = true;
            ws.close();
        },
    };
}
