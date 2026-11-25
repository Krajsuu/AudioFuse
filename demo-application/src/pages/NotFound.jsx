import { Link } from "react-router-dom";
import { EmptyState } from "../components/ui";

export default function NotFound() {
    return (
        <div className="public" style={{ display: "grid", placeItems: "center" }}>
            <EmptyState icon="alert" title="Nie ma takiej strony (404)"
                        action={<Link to="/" className="btn btn-secondary">Wróć na start</Link>}>
                Adres mógł się zmienić albo nagranie zostało usunięte.
            </EmptyState>
        </div>
    );
}
