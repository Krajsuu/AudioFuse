import { Outlet } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import Icon from "./Icon";
import { CategoryBadge, Logo } from "./ui";

export function StaticWave({ bars = 70, flag = [38, 45] }) {
    return (
        <div className="wave-static">
            {Array.from({ length: bars }, (_, i) => {
                const v = 0.2 + 0.8 * Math.abs(Math.sin(i * 0.37) * Math.cos(i * 0.13 + 1));
                const cls = i >= flag[0] && i <= flag[1] ? "flag" : v > 0.55 ? "hi" : "";
                return <i key={i} className={cls} style={{ height: `${Math.max(8, v * 100)}%` }} />;
            })}
        </div>
    );
}

export default function AuthLayout() {
    const { expired } = useAuth();
    return (
        <div className="auth">
            <section className="brand-panel">
                <Logo />
                <div className="fill" />
                <span className="chip"><Icon name="sparkles" size={14} /> System analizy i moderacji</span>
                <h1 className="t-display" style={{ marginTop: 24, maxWidth: 520 }}>Słuchamy, zanim ktoś usłyszy.</h1>
                <p className="t-body-lg secondary" style={{ marginTop: 16, maxWidth: 480 }}>
                    Transkrypcja, wykrywanie treści niepożądanych i moderacja nagrań w jednym miejscu.
                </p>
                <div className="preview-card">
                    <div className="row">
                        <span className="mono-sm secondary">wywiad_studio_03.mp3</span>
                        <span className="spacer" />
                        <CategoryBadge category="vulgar" />
                    </div>
                    <StaticWave />
                    <div className="row t-small secondary">
                        <span className="mono-sm muted">00:41</span>
                        Fragment oznaczony do wyciszenia
                    </div>
                </div>
            </section>
            <section className="auth-form-wrap">
                <div className="auth-form">
                    {expired && (
                        <div className="alert alert-warning">
                            <Icon name="clock" size={18} />
                            <div><strong>Sesja wygasła</strong><p>Zaloguj się ponownie, aby kontynuować.</p></div>
                        </div>
                    )}
                    <Outlet />
                </div>
            </section>
        </div>
    );
}
