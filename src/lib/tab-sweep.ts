import { storage } from 'wxt/utils/storage';

export interface ParkedTab {
    id: string;
    url: string;
    title: string;
    favIconUrl?: string;
    domain: string;
    parkedAt: number;
}

export const parkedTabsItem = storage.defineItem<ParkedTab[]>('local:respite_parked_tabs', {
    fallback: [],
});

const INTERNAL_PREFIXES = [
    'chrome://',
    'chrome-extension://',
    'helium://',
    'edge://',
    'brave://',
    'about:',
    'moz-extension://',
    'view-source:',
    'devtools://',
];

export function isSweepableTab(tab: Browser.tabs.Tab): boolean {
    if (tab.id === undefined) return false;
    if (tab.active) return false;
    if (tab.pinned) return false;
    if (tab.audible) return false;
    if (!tab.url) return false;

    const lowerUrl = tab.url.toLowerCase();
    if (INTERNAL_PREFIXES.some((prefix) => lowerUrl.startsWith(prefix))) {
        return false;
    }

    return lowerUrl.startsWith('http://') || lowerUrl.startsWith('https://');
}

function extractDomain(url: string): string {
    try {
        return new URL(url).hostname.replace(/^www\./, '');
    } catch {
        return 'unknown';
    }
}

export async function sweepNonEssentialTabs(): Promise<{
    sweptCount: number;
    parkedTabs: ParkedTab[];
}> {
    const allTabs = await browser.tabs.query({ currentWindow: true });
    const candidates = allTabs.filter(isSweepableTab);

    if (candidates.length === 0) {
        const existing = await parkedTabsItem.getValue();
        return { sweptCount: 0, parkedTabs: existing };
    }

    const now = Date.now();
    const newlyParked: ParkedTab[] = candidates.map((tab, idx) => ({
        id: `${now}-${tab.id}-${idx}`,
        url: tab.url!,
        title: tab.title?.trim() || tab.url!,
        favIconUrl: tab.favIconUrl,
        domain: extractDomain(tab.url!),
        parkedAt: now,
    }));

    const existing = await parkedTabsItem.getValue();
    const updated = [...newlyParked, ...existing];
    await parkedTabsItem.setValue(updated);

    const tabIdsToClose = candidates
        .map((t) => t.id)
        .filter((id): id is number => id !== undefined);

    await browser.tabs.remove(tabIdsToClose);

    return { sweptCount: newlyParked.length, parkedTabs: updated };
}