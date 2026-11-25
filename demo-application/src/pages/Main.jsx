import { Link } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import { StaticWave } from "../components/AuthLayout";
import Icon from "../components/Icon";
import { CategoryBadge, Logo } from "../components/ui";

const FEATURES = [
    ["upload", "Wgraj lub nagraj", "Pliki MP3, WAV, M4A, OGG, FLAC i WebM albo nagranie prosto z mikrofonu. Oryginał zawsze zostaje zapisany."],
    ["sparkles", "Analiza w tle", "Whisper przepisuje wypowiedź, Bielik-Guard ocenia każdy fragment. Możesz w tym czasie korzystać z aplikacji."],
    ["mute", "Moderacja na żądanie", "Przejrzyj oznaczenia, odsłuchaj fragmenty i dopiero wtedy wygeneruj wyciszoną wersję do pobrania."],
];

export default function Main() {
    const { user } = useAuth();
    return (
        <div className="public">
            <nav className="public-nav">
                <Logo />
                <div className="links">
                    <a href="#funkcje">Funkcje</a>
                </div>
                {user ? (
                    <Link to="/dashboard" className="btn btn-primary">Przejdź do aplikacji</Link>
                ) : (
                    <div className="row">
                        <Link to="/login" className="btn btn-ghost">Zaloguj się</Link>
                        <Link to="/register" className="btn btn-primary">Załóż konto</Link>
                    </div>
                )}
            </nav>

            <section className="hero">
                <span className="chip"><Icon name="sparkles" size={14} /> Analiza nagrań wspierana sieciami neuronowymi</span>
                <h1>Automatyczna moderacja treści dźwiękowych</h1>
                <p className="t-body-lg">
                    Wgraj plik lub nagraj głos. AudioFuse przepisze wypowiedź, wskaże wulgaryzmy, mowę nienawiści i inne
                    niepożądane treści, a wyciszoną wersję przygotuje dopiero wtedy, gdy zdecydujesz.
                </p>
                <div className="row">
                    <Link to={user ? "/analysis/new" : "/register"} className="btn btn-primary"><Icon name="upload" /> Rozpocznij analizę</Link>
                    <a href="#funkcje" className="btn btn-secondary">Jak to działa</a>
                </div>
                <div className="preview-card" style={{ width: "100%", maxWidth: 720, textAlign: "left" }}>
                    <div className="row">
                        <span className="mono-sm secondary">podcast_odcinek_12.mp3</span>
                        <span className="spacer" />
                        <CategoryBadge category="vulgar" count={3} />
                        <CategoryBadge category="hate" count={1} />
                    </div>
                    <StaticWave bars={96} flag={[52, 58]} />
                </div>
            </section>

            <section className="features" id="funkcje">
                {FEATURES.map(([icon, title, text]) => (
                    <div className="card" key={title}>
                        <span className="stat-icon"><Icon name={icon} size={17} /></span>
                        <h3 className="t-h3">{title}</h3>
                        <p>{text}</p>
                    </div>
                ))}
            </section>
        </div>
    );
}
