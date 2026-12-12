
export const CATEGORIES = {
    vulgar: { label: "Wulgaryzm", color: "var(--cat-vulgar)" },
    hate: { label: "Mowa nienawiści", color: "var(--cat-hate)" },
    sex: { label: "Treści seksualne", color: "var(--cat-sex)" },
    "self-harm": { label: "Samookaleczenie", color: "var(--cat-self-harm)" },
    mild: { label: "Łagodne", color: "var(--cat-mild)" },
};

export const categoryLabel = (c) => CATEGORIES[c]?.label ?? c;
export const categoryClass = (c) => (CATEGORIES[c] ? `cat-${c}` : "cat-mild");

export const STATUSES = {
    UPLOADED: { label: "Przesłano", cls: "status-queued" },
    QUEUED: { label: "W kolejce", cls: "status-queued" },
    PROCESSING: { label: "Analiza", cls: "status-processing" },
    DONE: { label: "Gotowe", cls: "status-done" },
    FAILED: { label: "Błąd", cls: "status-failed" },
};

export const SOURCES = {
    UPLOAD: { label: "Wgrany plik", icon: "file" },
    STREAM: { label: "Nagranie z mikrofonu", icon: "mic" },
    LIVE: { label: "Radio na żywo", icon: "radio" },
};
export const sourceLabel = (s) => SOURCES[s]?.label ?? "Wgrany plik";
export const sourceIcon = (s) => SOURCES[s]?.icon ?? "file";

export const isActive = (status) => status === "UPLOADED" || status === "QUEUED" || status === "PROCESSING";

export function formatTime(seconds, withTenths = false) {
    if (seconds == null || Number.isNaN(seconds)) return "--:--";
    const s = Math.max(0, seconds);
    const m = Math.floor(s / 60);
    const rest = s - m * 60;
    const sec = withTenths ? rest.toFixed(1).padStart(4, "0") : String(Math.floor(rest)).padStart(2, "0");
    return `${String(m).padStart(2, "0")}:${sec}`;
}

export function formatDuration(seconds) {
    if (seconds == null) return "—";
    if (seconds < 60) return `${seconds.toFixed(1).replace(".", ",")} s`;
    const total = Math.round(seconds);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return h ? `${h} h ${m} min` : `${m} min ${s} s`;
}

export function formatBytes(bytes) {
    if (bytes == null) return "—";
    const units = ["B", "KB", "MB", "GB"];
    let v = bytes, i = 0;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    return `${v.toFixed(i ? 1 : 0).replace(".", ",")} ${units[i]}`;
}

const dateFmt = new Intl.DateTimeFormat("pl-PL", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
export const formatDate = (iso) => (iso ? dateFmt.format(new Date(iso)) : "—");

export const formatPercent = (v) => (v == null ? "—" : `${Math.round(v * 100)}%`);
