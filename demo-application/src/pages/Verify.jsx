import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import * as authApi from "../api/auth";

export default function Verify() {
    const [searchParams] = useSearchParams();
    const token = searchParams.get("token");
    const [status, setStatus] = useState("loading"); 
    const called = useRef(false);

    useEffect(() => {
        if(called.current) return;
        called.current = true;
        authApi.verify(token).then(() => setStatus("ok")).catch(() => setStatus("error"));
    }, [token]);
    
    return (
        <div>
            {status === "loading" && <p className="card form-card">Weryfikuje konto...</p>}
            {status === "ok" && <p className="card form-card">Konto aktywne! <Link to="/login">Zaloguj sie</Link></p>}
            {status === "error" && <p className=" card form-card error" >Nie udało się zweryfikować konta (link nieważny lub wygasł).</p>}
        </div>
    )
}