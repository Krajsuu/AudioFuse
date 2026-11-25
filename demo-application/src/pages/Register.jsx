import { useState } from "react";
import { Link } from "react-router-dom";
import * as authApi from "../api/auth";
import Icon from "../components/Icon";
import { Alert, TextField } from "../components/ui";

export default function Register() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [success, setSuccess] = useState(false);
    const [busy, setBusy] = useState(false);

    async function handleSubmit(e) {
        e.preventDefault();
        setError("");
        setBusy(true);
        try {
            await authApi.register(email, password);
            setSuccess(true);
        } catch {
            setError("Nie udało się założyć konta. Sprawdź adres e-mail lub użyj innego.");
        } finally {
            setBusy(false);
        }
    }

    if (success) {
        return (
            <div className="auth-form">
                <span className="dropzone-icon"><Icon name="mail" size={24} /></span>
                <div className="title">
                    <h1 className="t-h1">Sprawdź skrzynkę</h1>
                    <p>Wysłaliśmy link aktywacyjny na <strong>{email}</strong>. Kliknij go, aby potwierdzić konto.</p>
                </div>
                <Link to="/login" className="btn btn-secondary btn-block">Przejdź do logowania</Link>
            </div>
        );
    }

    return (
        <form onSubmit={handleSubmit} className="auth-form">
            <div className="title">
                <h1 className="t-h1">Załóż konto</h1>
                <p>Wgrywaj nagrania, przeglądaj oznaczenia i pobieraj zmoderowane pliki.</p>
            </div>
            {error && <Alert title="Rejestracja nieudana">{error}</Alert>}
            <TextField label="Adres e-mail" icon="mail" type="email" autoComplete="email" required
                       value={email} onChange={(e) => setEmail(e.target.value)} placeholder="jan.kowalski@email.com"
                       hint="Użyjemy go do potwierdzenia konta" />
            <TextField label="Hasło" icon="lock" type="password" autoComplete="new-password" required
                       value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
            <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
                {busy ? "Zakładanie konta…" : "Załóż konto"}
            </button>
            <p className="foot">Masz już konto? <Link to="/login">Zaloguj się</Link></p>
        </form>
    );
}
