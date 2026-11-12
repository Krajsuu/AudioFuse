import { useState } from "react";
import { Link } from "react-router-dom";
import * as authApi from "../api/auth";

export default function Register() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [success, setSuccess] = useState(false);

    async function handleSubmit(e) {
        e.preventDefault();
        setError("");
        try{
            await authApi.register(email, password);
            setSuccess(true);
        } catch {
            setError("Nie udalo sie zarejestrowac");
        }
    }

    return (
        <div className="card form-card">
            <form className="form" onSubmit={handleSubmit}>
                <h1>Rejestracja konta</h1>
                <input className="input" value={email} placeholder="E-mail" onChange={(e) => setEmail(e.target.value)}/>
                <input className="input" type="password" value={password} placeholder="Hasło" onChange={(e) => setPassword(e.target.value)} />
                <button className="btn btn-primary" type="submit">Zarejestruj</button>
                {error && <p className="error">{error}</p>}
                {success && <p className="muted">Rejestracja udana! Potwierdź założenie konta na podanym adresie e-mail.</p>}
                <p className="muted form-link">Masz już konto? <Link to="/login">Zaloguj się</Link></p>
            </form>
        </div>
    )
}