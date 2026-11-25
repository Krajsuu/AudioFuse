import { Link } from "react-router-dom";
import Icon from "./Icon";
import { categoryClass, categoryLabel, STATUSES } from "../lib/format";

export function Logo({ to = "/" }) {
    return (
        <Link to={to} className="logo">
            <span className="logo-mark"><Icon name="waveform" size={18} /></span>
            AudioFuse
        </Link>
    );
}

export function StatusBadge({ status, progress }) {
    const s = STATUSES[status] ?? { label: status, cls: "status-queued" };
    const pct = status === "PROCESSING" && progress != null ? ` ${Math.round(progress * 100)}%` : "";
    return <span className={`status ${s.cls}`}><span className="badge-dot" />{s.label}{pct}</span>;
}

export function CategoryBadge({ category, count, dismissed }) {
    return (
        <span className={`badge ${categoryClass(category)}${dismissed ? " dismissed" : ""}`}>
            <span className="badge-dot" />{categoryLabel(category)}{count != null && ` · ${count}`}
        </span>
    );
}

export function ProgressBar({ value }) {
    return <div className="progress"><span style={{ width: `${Math.round(Math.min(1, Math.max(0, value ?? 0)) * 100)}%` }} /></div>;
}

export function StatCard({ icon, label, value, sub }) {
    return (
        <div className="card stat-card">
            <div className="stat-top">
                <span className="t-label">{label}</span>
                <span className="stat-icon"><Icon name={icon} size={17} /></span>
            </div>
            <div className="stat-value">{value}</div>
            {sub && <div className="stat-sub">{sub}</div>}
        </div>
    );
}

export function PageHeader({ title, subtitle, children }) {
    return (
        <div className="page-header">
            <div className="title">
                <h1 className="t-h1">{title}</h1>
                {subtitle && <p>{subtitle}</p>}
            </div>
            {children && <div className="actions">{children}</div>}
        </div>
    );
}

export function EmptyState({ icon = "file", title, children, action }) {
    return (
        <div className="empty">
            <span className="dropzone-icon"><Icon name={icon} size={24} /></span>
            <div className="t-h3">{title}</div>
            {children && <div className="t-small secondary">{children}</div>}
            {action}
        </div>
    );
}

export function Alert({ kind = "danger", icon = "alert", title, children }) {
    return (
        <div className={`alert alert-${kind}`}>
            <Icon name={icon} size={18} />
            <div>{title && <strong>{title}</strong>}{children && <p>{children}</p>}</div>
        </div>
    );
}

export function TextField({ label, icon, hint, error, ...props }) {
    return (
        <label className="field">
            {label && <span className="field-label">{label}</span>}
            <span className={`input-wrap${error ? " has-error" : ""}`}>
                {icon && <Icon name={icon} size={18} />}
                <input {...props} />
            </span>
            {(error || hint) && <span className={`field-hint${error ? " error" : ""}`}>{error || hint}</span>}
        </label>
    );
}
