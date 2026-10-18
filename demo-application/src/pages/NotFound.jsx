import { NavLink } from 'react-router-dom'

export default function NotFound() {
    return (
    <div>
        <h1 className="error">Nie ma takiej strony (404)</h1>
        <NavLink to="/">Wróć na start</NavLink>
    </div>
    );
}