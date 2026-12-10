import { storage } from 'wxt/utils/storage';
import { SHORT_DWELL_MS, STRAIN_WINDOW_MS, type SwitchRecord } from './strain';

export interface SessionLog {
    activeTabId: number | null;
    activeTabSince: number | null;
    switches: SwitchRecord[];
    demoOverload: boolean;
}

const DEFAULT_SESSION: SessionLog = {
    activeTabId: null,
    activeTabSince: null,
    switches: [],
    demoOverload: false,
};

export const sessionLogItem = storage.defineItem<SessionLog>('session:respite_session_log', {
    fallback: DEFAULT_SESSION,
});

function pruneSwitches(switches: SwitchRecord[], nowMs: number): SwitchRecord[] {
    const cutoff = nowMs - STRAIN_WINDOW_MS;
    return switches.filter((s) => s.timestamp >= cutoff);
}

export async function loadSessionLog(nowMs = Date.now()): Promise<SessionLog> {
    const raw = await sessionLogItem.getValue();
    return {
        activeTabId: raw.activeTabId ?? null,
        activeTabSince: raw.activeTabSince ?? null,
        switches: Array.isArray(raw.switches) ? pruneSwitches(raw.switches, nowMs) : [],
        demoOverload: Boolean(raw.demoOverload),
    };
}

export async function saveSessionLog(session: SessionLog, nowMs = Date.now()): Promise<void> {
    await sessionLogItem.setValue({
        ...session,
        switches: pruneSwitches(session.switches, nowMs),
    });
}

export async function recordTabActivation(tabId: number, nowMs = Date.now()): Promise<SessionLog> {
    const session = await loadSessionLog(nowMs);

    if (session.activeTabId !== null && session.activeTabId !== tabId) {
        const dwellMs =
            session.activeTabSince !== null ? Math.max(0, nowMs - session.activeTabSince) : 0;

        session.switches.push({
            timestamp: nowMs,
            fromTabId: session.activeTabId,
            toTabId: tabId,
            dwellMs,
            isShortDwell: dwellMs < SHORT_DWELL_MS,
        });
    }

    session.activeTabId = tabId;
    session.activeTabSince = nowMs;
    await saveSessionLog(session, nowMs);
    return session;
}

export async function clearActiveTabIfMatches(tabId: number): Promise<SessionLog> {
    const session = await loadSessionLog();
    if (session.activeTabId === tabId) {
        session.activeTabId = null;
        session.activeTabSince = null;
        await saveSessionLog(session);
    }
    return session;
}

export async function setDemoOverloadFlag(enabled: boolean): Promise<SessionLog> {
    const session = await loadSessionLog();
    session.demoOverload = enabled;
    await saveSessionLog(session);
    return session;
}