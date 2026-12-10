import { storage } from 'wxt/utils/storage';
import {
  clearActiveTabIfMatches,
  loadSessionLog,
  recordTabActivation,
  saveSessionLog,
  setDemoOverloadFlag,
} from '../lib/session-store';
import { calculateStrainSnapshot, type StrainSnapshot } from '../lib/strain';
import { sweepNonEssentialTabs } from '../lib/tab-sweep';

export const strainSnapshotItem = storage.defineItem<StrainSnapshot | null>(
  'local:respite_strain_snapshot',
  { fallback: null }
);

let lastPillInjectedAt = 0;
const PILL_COOLDOWN_MS = 2 * 60 * 1000; // 2-minute cooldown

function isInjectableUrl(url?: string): boolean {
  if (!url) return false;
  return url.startsWith('http://') || url.startsWith('https://');
}

async function injectResetPillOrFallback(): Promise<void> {
  const [activeTab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!activeTab?.id) return;

  if (!isInjectableUrl(activeTab.url)) {
    // Fallback for chrome://, about:, or new tab pages
    if (browser.sidePanel?.open && activeTab.windowId) {
      await browser.sidePanel.open({ windowId: activeTab.windowId }).catch(() => { });
    }
    return;
  }

  try {
    await browser.scripting.executeScript({
      target: { tabId: activeTab.id },
      files: ['/content-scripts/content.js'],
    });
  } catch {
    // Fallback if tab predates extension install or blocks script injection
    if (browser.sidePanel?.open && activeTab.windowId) {
      await browser.sidePanel.open({ windowId: activeTab.windowId }).catch(() => { });
    }
  }
}

async function refreshStrainSnapshot(nowMs = Date.now()): Promise<StrainSnapshot> {
  const session = await loadSessionLog(nowMs);
  const tabs = await browser.tabs.query({});
  const snapshot = calculateStrainSnapshot({
    switches: session.switches,
    openTabCount: tabs.length,
    demoOverload: session.demoOverload,
    nowMs,
  });

  await strainSnapshotItem.setValue(snapshot);

  const cooldownReady = nowMs - lastPillInjectedAt > PILL_COOLDOWN_MS;
  if (snapshot.state === 'Overloaded' && (cooldownReady || session.demoOverload)) {
    lastPillInjectedAt = nowMs;
    await injectResetPillOrFallback();
  }

  return snapshot;
}

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(async () => {
    const nowMs = Date.now();
    const session = await loadSessionLog(nowMs);

    if (session.activeTabId === null) {
      const [activeTab] = await browser.tabs.query({ active: true, currentWindow: true });
      if (activeTab?.id !== undefined) {
        session.activeTabId = activeTab.id;
        session.activeTabSince = nowMs;
        await saveSessionLog(session, nowMs);
      }
    }

    await refreshStrainSnapshot(nowMs);
  });

  browser.tabs.onActivated.addListener(async ({ tabId }) => {
    const nowMs = Date.now();
    await recordTabActivation(tabId, nowMs);
    await refreshStrainSnapshot(nowMs);
  });

  browser.tabs.onCreated.addListener(async () => {
    await refreshStrainSnapshot();
  });

  browser.tabs.onRemoved.addListener(async (tabId) => {
    await clearActiveTabIfMatches(tabId);
    await refreshStrainSnapshot();
  });

  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message !== 'object') return;

    if (message.type === 'GET_STRAIN_SNAPSHOT') {
      refreshStrainSnapshot()
        .then((snapshot) => sendResponse({ snapshot }))
        .catch((err) => sendResponse({ error: String(err) }));
      return true;
    }

    if (message.type === 'SET_DEMO_OVERLOAD') {
      if (message.enabled) lastPillInjectedAt = 0;
      setDemoOverloadFlag(Boolean(message.enabled))
        .then(() => refreshStrainSnapshot())
        .then((snapshot) => sendResponse({ snapshot }))
        .catch((err) => sendResponse({ error: String(err) }));
      return true;
    }

    if (message.type === 'SWEEP_TABS') {
      sweepNonEssentialTabs()
        .then(async (result) => {
          const snapshot = await refreshStrainSnapshot();
          sendResponse({ ...result, snapshot });
        })
        .catch((err) => sendResponse({ error: String(err) }));
      return true;
    }
  });
});