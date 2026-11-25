import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import * as authApi from "../api/auth";
import Icon from "../components/Icon";

export default function Verify() {
    const [searchParams] = useSearchParams();
    const token = searchParams.get("token");
    const [status, setStatus] = useState("loading");
    const called = useRef(false);

    useEffect(() => {
        if (called.current) return;
        called.current = true;
        authApi.verify(token).then(() => setStatus("ok")).catch(() => setStatus("error"));
    }, [token]);

    const view = {
        loading: ["clock", "Weryfikujemy konto…", "To potrwa tylko chwilę."],
        ok: ["check", "Konto aktywne", "Adres e-mail został potwierdzony. Możesz się zalogować."],
        error: ["alert", "Link jest nieważny", "Link aktywacyjny wygasł albo został już użyty. Załóż konto ponownie lub skontaktuj się z administratorem."],
    }[status];

    return (
        <div className="auth-form">
            <span className="dropzone-icon" style={status === "error" ? { color: "var(--danger)", background: "var(--danger-tint)", borderColor: "var(--danger-line)" } : undefined}>
                <Icon name={view[0]} size={24} />
            </span>
            <div className="title">
                <h1 className="t-h1">{view[1]}</h1>
                <p>{view[2]}</p>
            </div>
            {status !== "loading" && <Link to="/login" className="btn btn-primary btn-block">Przejdź do logowania</Link>}
        </div>
    );
}
