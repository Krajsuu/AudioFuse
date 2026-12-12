import { categoryLabel } from "./format";

export const CHART_CATEGORIES = ["vulgar", "self-harm", "sex", "hate"];

const FALLBACK = {
    "--chart-cat-vulgar": "#e11d48",
    "--chart-cat-self-harm": "#d97706",
    "--chart-cat-sex": "#c026d3",
    "--chart-cat-hate": "#00a888",
    "--chart-cat-other": "#64748b",
    "--chart-series-1": "#9333ea",
    "--chart-series-2": "#0891b2",
    "--chart-series-3": "#c2410c",
    "--chart-muted": "#4b4e5c",
    "--chart-grid": "#262833",
    "--bg-surface": "#13141a",
    "--text-muted": "#6b6e7e",
    "--text-secondary": "#a1a3b1",
};

export function token(name) {
    if (typeof document !== "undefined") {
        const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
        if (v) return v;
    }
    return FALLBACK[name] ?? "#888";
}

const EXTRA_LABELS = { crime: "Przestępczość" };
export const chartCategoryLabel = (c) => EXTRA_LABELS[c] ?? categoryLabel(c);

export const categoryColor = (c) => token(CHART_CATEGORIES.includes(c) ? `--chart-cat-${c}` : "--chart-cat-other");

export function orderCategories(list) {
    const known = CHART_CATEGORIES.filter((c) => list.includes(c));
    return [...known, ...list.filter((c) => !CHART_CATEGORIES.includes(c))];
}

export const AXIS = () => ({
    stroke: token("--chart-grid"),
    tick: { fill: token("--text-muted"), fontSize: 11 },
    tickLine: false,
    axisLine: { stroke: token("--chart-grid") },
});

const nf = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 2 });
export const fmtNum = (v, digits = 2) =>
    v == null ? "—" : new Intl.NumberFormat("pl-PL", { maximumFractionDigits: digits }).format(v);
export const fmtInt = (v) => (v == null ? "—" : nf.format(Math.round(v)));
export const fmtPct = (v, digits = 0) => (v == null ? "—" : `${fmtNum(v * 100, digits)}%`);

const dayFmt = new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: "short" });
const dayLongFmt = new Intl.DateTimeFormat("pl-PL", { weekday: "short", day: "numeric", month: "long" });
export const fmtDay = (iso) => dayFmt.format(new Date(`${iso}T12:00:00`));
export const fmtDayLong = (iso) => dayLongFmt.format(new Date(`${iso}T12:00:00`));
