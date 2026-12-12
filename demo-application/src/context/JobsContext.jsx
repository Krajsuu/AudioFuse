import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { listRecordings } from "../api/recordings";
import { useAuth } from "../auth/useAuth";
import { isActive } from "../lib/format";

const JobsContext = createContext(null);

const FAST = 3000;
const SLOW = 20000;
const EMPTY = { owner: null, recordings: [], total: 0, error: null };

export function JobsProvider({ children }) {
    const { token, user } = useAuth();
    const { pathname } = useLocation();
    const me = token && user ? user.sub : null;
    const [data, setData] = useState(EMPTY);

    const refresh = useCallback(async () => {
        if (!me) return;
        try {
            const page = await listRecordings(token, { size: 100 });
            setData({ owner: me, recordings: page.content ?? [], total: page.totalElements ?? page.content?.length ?? 0, error: null });
        } catch (e) {
            setData((prev) => ({ ...prev, owner: me, error: e }));
        }
    }, [token, me]);

    const mine = data.owner === me && me !== null;
    const recordings = mine ? data.recordings : [];
    const active = recordings.filter((r) => isActive(r.status) && r.source !== "LIVE");
    const hasActive = active.length > 0;

    useEffect(() => {
        if (!me) return undefined;
        let cancelled = false;
        let timer;
        const tick = async () => {
            await refresh();
            if (!cancelled) timer = setTimeout(tick, hasActive ? FAST : SLOW);
        };
        timer = setTimeout(tick, 0);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [me, refresh, hasActive, pathname]);

    return (
        <JobsContext.Provider value={{
            recordings, active, refresh,
            total: mine ? data.total : 0,
            loaded: mine,
            error: mine ? data.error : null,
        }}>
            {children}
        </JobsContext.Provider>
    );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useJobs = () => useContext(JobsContext);
