import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import * as authApi from "../api/auth";

export default function Login() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");

    const auth = useAuth();
    const navigate = useNavigate();

    async function handleSubmit(e) {
        e.preventDefault();
        setError("");
        try{
            const data = await authApi.login(email, password);
            auth.login(data.token);
            navigate("/demo");
        } catch {
            setError("Nie udało się zalogować.");
        }
    }

    return (
        <div className="card form-card">
            <form className="form" onSubmit={handleSubmit}>
                <h1>Logowanie</h1>
                <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-mail"/>
                <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Hasło"/>
                <button className="btn btn-primary" type="submit">Zaloguj</button>
                {error && <p className="error">{error}</p>}
                <p className="muted form-link">Nie masz konta? <Link to="/register">Zarejestruj się</Link></p>
            </form>
        </div>
    );
}