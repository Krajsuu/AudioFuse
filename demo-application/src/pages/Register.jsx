import { useState } from "react";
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
        <form onSubmit={handleSubmit}>
            <h1>Rejestracja konta</h1>
            <input value={email} placeholder="E-mail" onChange={(e) => setEmail(e.target.value)}/>
            <input type="password" value={password} placeholder="Hasło" onChange={(e) => setPassword(e.target.value)} />
            <button type="submit">Rejestruj</button>
            {error && <p>{error}</p>}
            {success && <p>Rejestracja udana! Potwierdz zalozenie konta na podanym emailu</p>}
        </form>
    )
}