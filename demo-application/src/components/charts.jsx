import { categoryLabel } from "../lib/format";
import { fmtNum } from "../lib/chartTheme";

export function ChartTooltip({ active, payload, label, title, format = fmtNum, names = categoryLabel, footer }) {
    if (!active || !payload?.length) return null;
    const rows = payload.filter((p) => p.value != null);
    return (
        <div className="chart-tooltip">
            <div className="tt-title">{title ? title(label, payload) : label}</div>
            {rows.map((p) => (
                <div key={p.dataKey ?? p.name} className="tt-row">
                    <span className="swatch" style={{ background: p.color ?? p.payload?.fill }} />
                    <span>{names(p.name ?? p.dataKey)}</span>
                    <span className="v">{format(p.value, p)}</span>
                </div>
            ))}
            {footer && footer(payload)}
        </div>
    );
}

export function Legend({ items }) {
    return (
        <div className="legend">
            {items.map((it) => (
                <span key={it.key} className="legend-item">
                    <span className="swatch" style={{ background: it.color }} />
                    {it.label}
                    {it.value != null && <span className="val">{it.value}</span>}
                </span>
            ))}
        </div>
    );
}

export function ChartCard({ title, sub, right, stale, children, className = "" }) {
    return (
        <div className={`card chart-card${stale ? " stale" : ""} ${className}`}>
            <div className="card-header">
                <div style={{ flex: 1, minWidth: 0 }}>
                    <h2>{title}</h2>
                    {sub && <div className="chart-sub">{sub}</div>}
                </div>
                {right}
            </div>
            {children}
        </div>
    );
}
