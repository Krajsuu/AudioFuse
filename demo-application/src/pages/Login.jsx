import { useState } from "react";
import { useNavigate } from "react-router-dom";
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
        <form onSubmit={handleSubmit}>
            <h1>logowanie</h1>
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-mail"/>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Hasło"/>
            <button type="submit">Zaloguj</button>
            {error && <p>{error}</p>}
        </form>
    );
}