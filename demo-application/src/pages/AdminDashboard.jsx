import { useEffect, useMemo, useState } from "react";
import {
    Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, Pie, PieChart, ReferenceLine,
    ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis,
} from "recharts";
import { getAdminDistributions, getAdminStats, getAdminTimeline, getSystemStatus } from "../api/admin";
import { useAuth } from "../auth/useAuth";
import { ChartCard, ChartTooltip, Legend } from "../components/charts";
import Icon from "../components/Icon";
import { Alert, PageHeader, StatCard } from "../components/ui";
import {
    AXIS, categoryColor, chartCategoryLabel as categoryLabel, fmtDay, fmtDayLong, fmtInt, fmtNum, fmtPct, orderCategories, token,
} from "../lib/chartTheme";
import { formatDuration } from "../lib/format";

const RANGES = [7, 30, 90];
const SYSTEM_REFRESH_MS = 30_000;
const SOURCE_LABELS = { UPLOAD: "Przesłane pliki", STREAM: "Nagranie z mikrofonu", LIVE: "Radio na żywo" };
const sourceLabel = (s) => SOURCE_LABELS[s] ?? s;

const errorText = (e, what) => (e?.status === 403 ? "Brak uprawnień administratora." : `Nie udało się pobrać: ${what}.`);
const timeFmt = new Intl.DateTimeFormat("pl-PL", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

export default function AdminDashboard() {
    const { token: auth } = useAuth();
    const [days, setDays] = useState(30);
    const [stats, setStats] = useState(null);
    const [dist, setDist] = useState(null);
    const [timeline, setTimeline] = useState(null);
    const [system, setSystem] = useState(null);
    const [error, setError] = useState("");
    const [systemError, setSystemError] = useState("");

    useEffect(() => {
        let cancelled = false;
        Promise.all([getAdminStats(auth), getAdminDistributions(auth)])
            .then(([s, d]) => { if (!cancelled) { setStats(s); setDist(d); } })
            .catch((e) => { if (!cancelled) setError(errorText(e, "statystyki")); });
        return () => { cancelled = true; };
    }, [auth]);

    useEffect(() => {
        let cancelled = false;
        getAdminTimeline(auth, days)
            .then((t) => { if (!cancelled) setTimeline(t); })
            .catch((e) => { if (!cancelled) setError(errorText(e, "dane w czasie")); });
        return () => { cancelled = true; };
    }, [auth, days]);

    useEffect(() => {
        let cancelled = false;
        const load = () => {
            if (document.hidden) return;
            getSystemStatus(auth)
                .then((s) => { if (!cancelled) { setSystem(s); setSystemError(""); } })
                .catch((e) => { if (!cancelled) setSystemError(errorText(e, "stan systemu")); });
        };
        load();
        const id = setInterval(load, SYSTEM_REFRESH_MS);
        return () => { cancelled = true; clearInterval(id); };
    }, [auth]);

    const timelineStale = timeline != null && timeline.days !== days;

    return (
        <>
            <PageHeader
                title="Panel administratora"
                subtitle="Zbiorcze statystyki i stan systemu. Pojedyncze nagrania użytkowników nie są tu dostępne."
            />
            {error && <Alert title="Błąd">{error}</Alert>}

            <Kpis stats={stats} />

            <div className="admin-section-title">
                <h2>Aktywność w czasie</h2>
                <div className="tabs" role="tablist" aria-label="Zakres dni">
                    {RANGES.map((r) => (
                        <button key={r} type="button" role="tab" aria-selected={days === r}
                                className={`tab${days === r ? " active" : ""}`} onClick={() => setDays(r)}>
                            {r} dni
                        </button>
                    ))}
                </div>
            </div>
            <TimelineSection timeline={timeline} stale={timelineStale} />

            <div className="admin-section-title"><h2>Struktura oznaczeń i nagrań</h2></div>
            <StructureSection stats={stats} />

            <div className="admin-section-title"><h2>Wydajność i klasyfikator</h2></div>
            <PerformanceSection dist={dist} />

            <div className="admin-section-title">
                <h2>Stan systemu</h2>
                <span className="refresh-note">
                    <Icon name="refresh" size={14} />
                    odświeżanie co 30 s{system && ` · ostatnio ${timeFmt.format(new Date(system.checkedAt))}`}
                </span>
            </div>
            {systemError && <Alert kind="warning" title="Stan systemu">{systemError}</Alert>}
            <SystemSection system={system} />
        </>
    );
}


function Kpis({ stats }) {
    if (!stats) {
        return <div className="grid-stats grid-kpi">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton" style={{ height: 118 }} />)}</div>;
    }
    const review = stats.flagReview;
    const mutedShare = stats.totalDurationS > 0 ? stats.totalMutedS / stats.totalDurationS : null;
    return (
        <div className="grid-stats grid-kpi">
            <StatCard icon="file" label="Nagrania" value={fmtInt(stats.recordings)}
                      sub={`${fmtInt(stats.recordingsByStatus?.DONE ?? 0)} przeanalizowanych · ${fmtInt(stats.recordingsByStatus?.FAILED ?? 0)} błędów`} />
            <StatCard icon="clock" label="Czas audio" value={formatDuration(stats.totalDurationS)} sub="łącznie, wszyscy użytkownicy" />
            <StatCard icon="mute" label="Wyciszony czas" value={formatDuration(stats.totalMutedS)}
                      sub={mutedShare == null ? "—" : `${fmtPct(mutedShare, 1)} całego audio · ${fmtInt(stats.recordingsWithMutes)} nagrań`} />
            <StatCard icon="download" label="Zmoderowane pliki" value={fmtInt(stats.moderatedFiles)}
                      sub={`dla ${fmtInt(stats.moderatedRecordings)} nagrań`} />
            <StatCard icon="x" label="Odrzucone oznaczenia" value={fmtPct(review.dismissedRate, 1)}
                      sub={`${fmtInt(review.dismissed)} z ${fmtInt(review.total)} · miara fałszywych alarmów`} />
            <StatCard icon="sparkles" label="Średni RTF" value={stats.avgRtf ? fmtNum(stats.avgRtf, 3) : "—"}
                      sub="czas analizy / długość nagrania" />
        </div>
    );
}


function TimelineSection({ timeline, stale }) {
    const rows = useMemo(() => (timeline?.timeline ?? []).map((d) => ({ ...d, ...d.flagsByCategory })), [timeline]);
    const categories = useMemo(() => orderCategories(timeline?.categories ?? []), [timeline]);

    if (!timeline) {
        return <div className="chart-grid-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 260 }} />)}</div>;
    }
    const totals = {
        recordings: rows.reduce((a, d) => a + d.recordings, 0),
        hours: rows.reduce((a, d) => a + d.audioHours, 0),
        muted: rows.reduce((a, d) => a + d.mutedS, 0),
        flags: rows.reduce((a, d) => a + d.flags, 0),
    };
    const tickGap = timeline.days > 30 ? 28 : 16;

    return (
        <>
            <div className="chart-grid-3">
                <TrendCard title="Nagrania" total={fmtInt(totals.recordings)} rows={rows} dataKey="recordings"
                           format={fmtInt} stale={stale} tickGap={tickGap} allowDecimals={false} />
                <TrendCard title="Godziny audio" total={`${fmtNum(totals.hours, 2)} h`} rows={rows} dataKey="audioHours"
                           format={(v) => `${fmtNum(v, 2)} h`} stale={stale} tickGap={tickGap} />
                <TrendCard title="Wyciszone sekundy" total={formatDuration(totals.muted)} rows={rows} dataKey="mutedS"
                           format={(v) => `${fmtNum(v, 1)} s`} stale={stale} tickGap={tickGap} />
            </div>

            <div style={{ marginTop: 20 }}>
                <ChartCard
                    title="Oznaczenia według kategorii"
                    sub={`${fmtInt(totals.flags)} oznaczeń w ostatnich ${timeline.days} dniach (dzień utworzenia oznaczenia)`}
                    stale={stale}
                    right={<Legend items={categories.map((c) => ({ key: c, label: categoryLabel(c), color: categoryColor(c) }))} />}
                >
                    <ResponsiveContainer width="100%" height={260}>
                        <BarChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barCategoryGap="20%">
                            <CartesianGrid vertical={false} stroke={token("--chart-grid")} />
                            <XAxis dataKey="date" tickFormatter={fmtDay} minTickGap={tickGap} {...AXIS()} />
                            <YAxis allowDecimals={false} width={44} {...AXIS()} axisLine={false} />
                            <Tooltip
                                cursor={{ fill: "rgba(255,255,255,.04)" }}
                                content={<ChartTooltip title={(l) => fmtDayLong(l)} format={fmtInt}
                                                       footer={(p) => <div className="tt-row" style={{ marginTop: 4 }}><span>Razem</span><span className="v">{fmtInt(p[0]?.payload?.flags)}</span></div>} />}
                            />
                            {categories.map((c, i) => (
                                <Bar key={c} dataKey={c} name={c} stackId="flags" fill={categoryColor(c)} maxBarSize={24}
                                     stroke={token("--bg-surface")} strokeWidth={1}
                                     radius={i === categories.length - 1 ? [4, 4, 0, 0] : 0} isAnimationActive={false} />
                            ))}
                        </BarChart>
                    </ResponsiveContainer>
                    <TimelineTable rows={rows} categories={categories} />
                </ChartCard>
            </div>
        </>
    );
}

function TrendCard({ title, total, rows, dataKey, format, stale, tickGap, allowDecimals = true }) {
    const color = token("--chart-series-1");
    const id = `grad-${dataKey}`;
    return (
        <ChartCard title={title} sub={<>razem w zakresie: <strong style={{ color: "var(--text-primary)" }}>{total}</strong></>} stale={stale}>
            <ResponsiveContainer width="100%" height={180}>
                <AreaChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <defs>
                        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={color} stopOpacity={0.28} />
                            <stop offset="100%" stopColor={color} stopOpacity={0.02} />
                        </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke={token("--chart-grid")} />
                    <XAxis dataKey="date" tickFormatter={fmtDay} minTickGap={tickGap} {...AXIS()} />
                    <YAxis width={44} allowDecimals={allowDecimals} tickFormatter={(v) => fmtNum(v, 2)} {...AXIS()} axisLine={false} />
                    <Tooltip
                        cursor={{ stroke: token("--text-muted"), strokeWidth: 1 }}
                        content={<ChartTooltip title={(l) => fmtDayLong(l)} format={format} names={() => title} />}
                    />
                    <Area type="linear" dataKey={dataKey} name={title} stroke={color} strokeWidth={2} fill={`url(#${id})`}
                          activeDot={{ r: 5, stroke: token("--bg-surface"), strokeWidth: 2, fill: color }} dot={false}
                          isAnimationActive={false} />
                </AreaChart>
            </ResponsiveContainer>
        </ChartCard>
    );
}

function TimelineTable({ rows, categories }) {
    return (
        <details className="data-table">
            <summary>Pokaż dane w tabeli</summary>
            <div className="table-wrap">
                <table className="table">
                    <thead>
                        <tr>
                            <th>Dzień</th><th>Nagrania</th><th>Audio [h]</th><th>Wyciszone [s]</th>
                            {categories.map((c) => <th key={c}>{categoryLabel(c)}</th>)}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((d) => (
                            <tr key={d.date}>
                                <td>{d.date}</td><td>{d.recordings}</td><td>{fmtNum(d.audioHours, 3)}</td><td>{fmtNum(d.mutedS, 1)}</td>
                                {categories.map((c) => <td key={c}>{d[c] ?? 0}</td>)}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </details>
    );
}


function StructureSection({ stats }) {
    if (!stats) {
        return <div className="chart-grid-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 260 }} />)}</div>;
    }
    const catData = orderCategories(Object.keys(stats.activeFlagsByCategory ?? {}))
        .map((c) => ({ key: c, label: categoryLabel(c), value: stats.activeFlagsByCategory[c], color: categoryColor(c) }))
        .filter((d) => d.value > 0);
    const sourceColors = { UPLOAD: token("--chart-series-1"), STREAM: token("--chart-series-2"), LIVE: token("--chart-series-3") };
    const sourceData = Object.entries(stats.recordingsBySource ?? {})
        .map(([k, v]) => ({ key: k, label: sourceLabel(k), value: v, color: sourceColors[k] ?? token("--chart-cat-other") }));

    const review = stats.flagReview;
    const reviewData = orderCategories(review.byCategory.map((r) => r.category))
        .map((c) => review.byCategory.find((r) => r.category === c))
        .map((r) => ({ ...r, label: categoryLabel(r.category) }));

    return (
        <>
        <div className="chart-grid">
            <ChartCard title="Aktywne oznaczenia" sub="według kategorii, wszystkie nagrania">
                <Donut data={catData} centerLabel="oznaczeń" empty="Brak aktywnych oznaczeń." />
            </ChartCard>
            <ChartCard title="Źródło nagrań" sub="plik przesłany lub strumień na żywo">
                <Donut data={sourceData} centerLabel="nagrań" empty="Brak nagrań." />
            </ChartCard>
        </div>
        <div style={{ marginTop: 20 }}>
            <ChartCard
                title="Oznaczenia aktywne a odrzucone przez użytkowników"
                sub={`odrzucono ${fmtPct(review.dismissedRate, 1)} oznaczeń klasyfikatora (bez dodanych ręcznie); pośrednia miara fałszywych alarmów`}
                right={<Legend items={[
                    { key: "a", label: "Aktywne", color: token("--chart-series-1") },
                    { key: "d", label: "Odrzucone", color: token("--chart-muted") },
                ]} />}
            >
                {reviewData.length === 0 ? <div className="chart-empty">Brak oznaczeń klasyfikatora.</div> : (
                    <ResponsiveContainer width="100%" height={Math.max(140, reviewData.length * 44 + 40)}>
                        <BarChart data={reviewData} layout="vertical" margin={{ top: 4, right: 56, left: 0, bottom: 0 }}>
                            <CartesianGrid horizontal={false} stroke={token("--chart-grid")} />
                            <XAxis type="number" allowDecimals={false} {...AXIS()} />
                            <YAxis type="category" dataKey="label" width={118} {...AXIS()} axisLine={false}
                                   tick={{ fill: token("--text-secondary"), fontSize: 12 }} />
                            <Tooltip
                                cursor={{ fill: "rgba(255,255,255,.04)" }}
                                content={<ChartTooltip format={fmtInt} names={(n) => (n === "active" ? "Aktywne" : "Odrzucone")}
                                                       footer={(p) => <div className="tt-row" style={{ marginTop: 4 }}><span>Odsetek odrzuconych</span><span className="v">{fmtPct(p[0]?.payload?.dismissedRate, 1)}</span></div>} />}
                            />
                            <Bar dataKey="active" name="active" stackId="r" fill={token("--chart-series-1")} maxBarSize={20}
                                 stroke={token("--bg-surface")} strokeWidth={1} isAnimationActive={false} />
                            <Bar dataKey="dismissed" name="dismissed" stackId="r" fill={token("--chart-muted")} maxBarSize={20}
                                 stroke={token("--bg-surface")} strokeWidth={1} radius={[0, 4, 4, 0]} isAnimationActive={false}>
                                <LabelList dataKey="dismissedRate" position="right" fill={token("--text-secondary")} fontSize={11}
                                           formatter={(v) => `${fmtPct(v, 0)} odrz.`} />
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                )}
            </ChartCard>
        </div>
        </>
    );
}

function Donut({ data, centerLabel, empty }) {
    const total = data.reduce((a, d) => a + d.value, 0);
    if (total === 0) return <div className="chart-empty">{empty}</div>;
    return (
        <div className="donut-wrap">
            <div style={{ position: "relative", width: 170, height: 170 }}>
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie data={data} dataKey="value" nameKey="label" innerRadius={56} outerRadius={80}
                             paddingAngle={data.length > 1 ? 2 : 0} cornerRadius={4} stroke="none" isAnimationActive={false}>
                            {data.map((d) => <Cell key={d.key} fill={d.color} />)}
                        </Pie>
                        <Tooltip content={<ChartTooltip names={(n) => n} format={(v) => `${fmtInt(v)} (${fmtPct(v / total, 0)})`}
                                                        title={() => centerLabel === "nagrań" ? "Nagrania" : "Oznaczenia"} />} />
                    </PieChart>
                </ResponsiveContainer>
                <div style={{ position: "absolute", inset: 0, display: "grid", placeContent: "center", textAlign: "center", pointerEvents: "none" }}>
                    <div style={{ fontSize: 24, lineHeight: "28px", fontWeight: 600 }}>{fmtInt(total)}</div>
                    <div className="t-small muted" style={{ fontSize: 12 }}>{centerLabel}</div>
                </div>
            </div>
            <div className="donut-legend">
                {data.map((d) => (
                    <div key={d.key} className="row">
                        <span className="swatch" style={{ width: 10, height: 10, borderRadius: 3, background: d.color }} />
                        <span>{d.label}</span>
                        <span className="num">{fmtInt(d.value)}</span>
                        <span className="pct">{fmtPct(d.value / total, 0)}</span>
                    </div>
                ))}
            </div>
        </div>
    );
}


function PerformanceSection({ dist }) {
    if (!dist) {
        return <div className="chart-grid">{[0, 1].map((i) => <div key={i} className="skeleton" style={{ height: 300 }} />)}</div>;
    }
    const points = dist.processing;
    const maxDuration = Math.max(1, ...points.map((p) => p.durationS));
    const series1 = token("--chart-series-1");
    const rtfBins = dist.rtfHistogram.map((b) => ({ ...b, label: `${fmtNum(b.from, 1)}–${fmtNum(b.to, 1)}` }));

    return (
        <>
            <div className="chart-grid">
                <ChartCard title="Czas analizy a długość nagrania"
                           sub={`${points.length} ostatnich przeanalizowanych nagrań · linia: czas rzeczywisty (RTF = 1)`}>
                    {points.length === 0 ? <div className="chart-empty">Brak przeanalizowanych nagrań.</div> : (
                        <ResponsiveContainer width="100%" height={260}>
                            <ScatterChart margin={{ top: 8, right: 16, left: -8, bottom: 16 }}>
                                <CartesianGrid stroke={token("--chart-grid")} />
                                <XAxis type="number" dataKey="durationS" name="Długość" unit=" s" {...AXIS()}
                                       label={{ value: "długość nagrania [s]", position: "insideBottom", offset: -10, fill: token("--text-muted"), fontSize: 11 }} />
                                <YAxis type="number" dataKey="processingS" name="Czas analizy" unit=" s" width={56} {...AXIS()} axisLine={false} />
                                <ZAxis range={[70, 70]} />
                                <ReferenceLine segment={[{ x: 0, y: 0 }, { x: maxDuration, y: maxDuration }]} ifOverflow="hidden"
                                               stroke={token("--text-muted")} strokeWidth={1} />
                                <Tooltip
                                    cursor={{ stroke: token("--text-muted"), strokeWidth: 1 }}
                                    content={({ active, payload }) => {
                                        const p = active && payload?.[0]?.payload;
                                        if (!p) return null;
                                        return (
                                            <div className="chart-tooltip">
                                                <div className="tt-title">Nagranie {formatDuration(p.durationS)}</div>
                                                <div className="tt-row"><span>Czas analizy</span><span className="v">{fmtNum(p.processingS, 2)} s</span></div>
                                                <div className="tt-row"><span>RTF</span><span className="v">{fmtNum(p.rtf, 3)}</span></div>
                                            </div>
                                        );
                                    }}
                                />
                                <Scatter data={points} fill={series1} stroke={token("--bg-surface")} strokeWidth={2} isAnimationActive={false} />
                            </ScatterChart>
                        </ResponsiveContainer>
                    )}
                </ChartCard>

                <ChartCard title="Rozkład RTF" sub="czas analizy / długość nagrania; poniżej 1 = szybciej niż czas rzeczywisty">
                    {rtfBins.length === 0 ? <div className="chart-empty">Brak danych.</div> : (
                        <ResponsiveContainer width="100%" height={260}>
                            <BarChart data={rtfBins} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barCategoryGap={2}>
                                <CartesianGrid vertical={false} stroke={token("--chart-grid")} />
                                <XAxis dataKey="label" {...AXIS()} interval="preserveStartEnd" minTickGap={12} />
                                <YAxis allowDecimals={false} width={44} {...AXIS()} axisLine={false} />
                                <Tooltip cursor={{ fill: "rgba(255,255,255,.04)" }}
                                         content={<ChartTooltip title={(l) => `RTF ${l}`} names={() => "Nagrania"} format={fmtInt} />} />
                                <Bar dataKey="count" fill={series1} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                            </BarChart>
                        </ResponsiveContainer>
                    )}
                </ChartCard>
            </div>

            <div style={{ marginTop: 20 }}>
                <ChartCard title="Wyniki klasyfikatora Bielik-Guard"
                           sub="rozkład wyniku (0–1) we wszystkich segmentach, także poniżej progu; oś pionowa w skali pierwiastkowej">
                    {dist.scoreHistograms.length === 0 ? <div className="chart-empty">Brak segmentów.</div> : (
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 16 }}>
                            {orderCategories(dist.scoreHistograms.map((h) => h.category)).map((c) => {
                                const h = dist.scoreHistograms.find((x) => x.category === c);
                                const bins = h.bins.map((b) => ({ ...b, label: `${fmtNum(b.from, 1)}–${fmtNum(b.to, 1)}` }));
                                const max = Math.max(1, ...h.bins.map((b) => b.count));
                                return (
                                    <div key={c}>
                                        <div className="t-small" style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                                            <span style={{ width: 10, height: 10, borderRadius: 3, background: categoryColor(c) }} />
                                            <span style={{ color: "var(--text-primary)" }}>{categoryLabel(c)}</span>
                                            <span className="muted" style={{ marginLeft: "auto", fontSize: 12 }}>{fmtInt(h.total)} segm.</span>
                                        </div>
                                        <ResponsiveContainer width="100%" height={120}>
                                            <BarChart data={bins} margin={{ top: 4, right: 4, left: -16, bottom: 0 }} barCategoryGap={2}>
                                                <XAxis dataKey="from" {...AXIS()} tickFormatter={(v) => fmtNum(v, 1)} ticks={[0, 0.5, 0.9]} />
                                                <YAxis scale="sqrt" domain={[0, max]} ticks={[0, max]} allowDecimals={false} width={44} {...AXIS()} axisLine={false} />
                                                <Tooltip cursor={{ fill: "rgba(255,255,255,.04)" }}
                                                         content={<ChartTooltip title={(_l, p) => `Wynik ${p[0]?.payload?.label}`} names={() => "Segmenty"} format={fmtInt} />} />
                                                <Bar dataKey="count" fill={categoryColor(c)} maxBarSize={24} radius={[3, 3, 0, 0]} isAnimationActive={false} />
                                            </BarChart>
                                        </ResponsiveContainer>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </ChartCard>
            </div>
        </>
    );
}


const HEALTH = {
    UP: ["health-ok", "check", "Działa"],
    DEGRADED: ["health-warn", "alert", "Częściowo"],
    DOWN: ["health-bad", "x", "Niedostępna"],
};

function Health({ status }) {
    const [cls, icon, label] = HEALTH[status] ?? ["health-off", "alert", status];
    return <span className={`health ${cls}`}><Icon name={icon} size={12} />{label}</span>;
}

function SystemSection({ system }) {
    if (!system) {
        return <div className="chart-grid-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 240 }} />)}</div>;
    }
    const ai = system.ai;
    const sec = (v) => (v == null ? "—" : v < 1 ? `${fmtInt(v * 1000)} ms` : `${fmtNum(v, 2)} s`);
    return (
        <div className="chart-grid-3">
            <ChartCard title="Usługi" sub="rejestr Eureka">
                <div className="sys-list">
                    {system.services.map((s) => (
                        <div key={s.name} className="sys-row">
                            <span className="name">{s.name}</span>
                            <span className="num" title="instancje UP / wszystkie">{s.up}/{s.instances}</span>
                            <Health status={s.status} />
                        </div>
                    ))}
                </div>
            </ChartCard>

            <ChartCard title="Kolejki RabbitMQ" sub="wiadomości oczekujące · konsumenci">
                {!system.rabbitAvailable ? <div className="chart-empty">RabbitMQ niedostępny.</div> : (
                    <div className="sys-list">
                        {system.queues.map((q) => {
                            const warn = q.deadLetter ? q.messages > 0 : q.messages > 0 && q.consumers === 0;
                            return (
                                <div key={q.name} className="sys-row">
                                    <span className="name" style={q.deadLetter ? { color: "var(--text-secondary)" } : undefined}>{q.name}</span>
                                    <span className="num">{q.messages ?? "—"}</span>
                                    {q.deadLetter
                                        ? <span className={`health ${warn ? "health-bad" : "health-off"}`}>{warn ? <><Icon name="alert" size={12} />DLQ</> : "DLQ"}</span>
                                        : <span className={`health ${warn ? "health-warn" : "health-ok"}`}><Icon name={warn ? "alert" : "server"} size={12} />{q.consumers ?? "—"} kons.</span>}
                                </div>
                            );
                        })}
                    </div>
                )}
            </ChartCard>

            <ChartCard title="Analiza AI" sub="Prometheus, ostatnie 24 h">
                {!ai?.available ? (
                    <div className="chart-empty" style={{ textAlign: "center", padding: "0 16px" }}>
                        <div>
                            <Health status="DOWN" />
                            <p className="t-small muted" style={{ marginTop: 12 }}>Prometheus jest niedostępny, metryki ai-service nie są teraz zbierane.</p>
                        </div>
                    </div>
                ) : (
                    <div className="metric-grid">
                        <Metric label="STT p50 (segment)" value={sec(ai.sttP50S)} />
                        <Metric label="STT p95 (segment)" value={sec(ai.sttP95S)} />
                        <Metric label="Moderacja p95" value={sec(ai.moderationP95S)} />
                        <Metric label="RTF segmentu p50" value={ai.rtfP50 == null ? "—" : fmtNum(ai.rtfP50, 3)} />
                        <Metric label="Aktywne sesje" value={ai.activeSessions == null ? "—" : fmtInt(ai.activeSessions)} />
                        <Metric label="Segmenty / błędy" value={`${ai.segmentsLast24h == null ? "—" : fmtInt(ai.segmentsLast24h)} / ${ai.errorsLast24h == null ? "—" : fmtInt(ai.errorsLast24h)}`} />
                    </div>
                )}
            </ChartCard>
        </div>
    );
}

function Metric({ label, value }) {
    return <div className="metric"><div className="label">{label}</div><div className="value">{value}</div></div>;
}
