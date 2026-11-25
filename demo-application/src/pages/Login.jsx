import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import * as authApi from "../api/auth";
import { Alert, TextField } from "../components/ui";

export default function Login() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    const auth = useAuth();
    const navigate = useNavigate();

    async function handleSubmit(e) {
        e.preventDefault();
        setError("");
        setBusy(true);
        try {
            const data = await authApi.login(email, password);
            auth.login(data.token);
            navigate("/dashboard");
        } catch {
            setError("Nieprawidłowy e-mail lub hasło albo konto nie zostało jeszcze potwierdzone.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <form onSubmit={handleSubmit} className="auth-form">
            <div className="title">
                <h1 className="t-h1">Zaloguj się</h1>
                <p>Wróć do swoich nagrań i analiz.</p>
            </div>
            {error && <Alert title="Nie udało się zalogować">{error}</Alert>}
            <TextField label="Adres e-mail" icon="mail" type="email" autoComplete="email" required
                       value={email} onChange={(e) => setEmail(e.target.value)} placeholder="jan.kowalski@email.com" />
            <TextField label="Hasło" icon="lock" type="password" autoComplete="current-password" required
                       value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
            <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
                {busy ? "Logowanie…" : "Zaloguj się"}
            </button>
            <p className="foot">Nie masz konta? <Link to="/register">Załóż konto</Link></p>
        </form>
    );
}
