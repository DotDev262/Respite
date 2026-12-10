export type StrainState = 'Flow' | 'Drifting' | 'Overloaded';

export interface SwitchRecord {
    timestamp: number;
    fromTabId: number;
    toTabId: number;
    dwellMs: number;
    isShortDwell: boolean; // true when dwellMs < 8000ms
}

export interface StrainSnapshot {
    score: number; // 0–100
    state: StrainState; // 'Flow' (0–44), 'Drifting' (45–74), 'Overloaded' (75–100)
    switchCount5m: number;
    shortDwellCount5m: number;
    openTabCount: number;
    isLateNight: boolean; // 23:30–04:30
    demoOverload: boolean;
    updatedAt: number;
}

export const STRAIN_WINDOW_MS = 5 * 60 * 1000; // 5-minute rolling window
export const SHORT_DWELL_MS = 8_000; // 8-second bounce threshold

export function isLateNightWindow(nowMs: number): boolean {
    const d = new Date(nowMs);
    const mins = d.getHours() * 60 + d.getMinutes();
    // 23:30 (1410) through 04:30 (270)
    return mins >= 23 * 60 + 30 || mins <= 4 * 60 + 30;
}

export function scoreToState(score: number): StrainState {
    if (score >= 75) return 'Overloaded';
    if (score >= 45) return 'Drifting';
    return 'Flow';
}

export function calculateStrainSnapshot(params: {
    switches: SwitchRecord[];
    openTabCount: number;
    demoOverload: boolean;
    nowMs?: number;
}): StrainSnapshot {
    const nowMs = params.nowMs ?? Date.now();
    const cutoff = nowMs - STRAIN_WINDOW_MS;
    const recentSwitches = params.switches.filter((s) => s.timestamp >= cutoff);
    const switchCount5m = recentSwitches.length;
    const shortDwellCount5m = recentSwitches.filter((s) => s.isShortDwell).length;
    const isLateNight = isLateNightWindow(nowMs);

    // 1. Tab-switching velocity (0–35 pts): saturates at 15 switches / 5 min
    const velocityPoints = Math.min(35, Math.round((switchCount5m / 15) * 35));

    // 2. Sub-8s short-dwell bounces (0–30 pts): saturates at 6 bounces / 5 min
    const bouncePoints = Math.min(30, Math.round((shortDwellCount5m / 6) * 30));

    // 3. Open-tab bloat (0–20 pts): starts above 6 tabs, saturates at 22+ tabs
    const excessTabs = Math.max(0, params.openTabCount - 6);
    const bloatPoints = Math.min(20, Math.round((excessTabs / 16) * 20));

    // 4. Late-night drift (0–15 pts): active between 23:30 and 04:30
    const lateNightPoints = isLateNight ? 15 : 0;

    let score = velocityPoints + bouncePoints + bloatPoints + lateNightPoints;

    if (params.demoOverload) {
        score = Math.max(82, Math.min(100, score + 40));
    } else {
        score = Math.max(0, Math.min(100, score));
    }

    return {
        score,
        state: scoreToState(score),
        switchCount5m,
        shortDwellCount5m,
        openTabCount: params.openTabCount,
        isLateNight,
        demoOverload: params.demoOverload,
        updatedAt: nowMs,
    };
}