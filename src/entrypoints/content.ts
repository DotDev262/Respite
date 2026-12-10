export default defineContentScript({
  registration: 'runtime',
  main() {
    const HOST_ID = 'respite-overload-pill-host';
    if (document.getElementById(HOST_ID)) return;

    const host = document.createElement('div');
    host.id = HOST_ID;
    Object.assign(host.style, {
      position: 'fixed',
      bottom: '20px',
      right: '20px',
      zIndex: '2147483647',
    });

    const shadow = host.attachShadow({ mode: 'closed' });

    shadow.innerHTML = `
      <style>
        .pill {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 10px 14px;
          border-radius: 9999px;
          background: #18181b;
          color: #fafafa;
          border: 1px solid #3f3f46;
          box-shadow: 0 10px 25px rgba(0, 0, 0, 0.35);
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          font-size: 13px;
          line-height: 1.2;
        }
        .dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #f43f5e;
          flex-shrink: 0;
        }
        .label {
          font-weight: 500;
          white-space: nowrap;
        }
        button {
          border: none;
          border-radius: 9999px;
          cursor: pointer;
          font-size: 12px;
          font-weight: 600;
          padding: 6px 12px;
          transition: opacity 0.15s ease;
        }
        button:hover { opacity: 0.9; }
        .sweep-btn {
          background: #10b981;
          color: #052e16;
        }
        .close-btn {
          background: transparent;
          color: #a1a1aa;
          padding: 4px 6px;
        }
      </style>
      <div class="pill" role="status" aria-live="polite">
        <span class="dot"></span>
        <span class="label">High tab strain</span>
        <button class="sweep-btn" id="sweep">Sweep &amp; Reset</button>
        <button class="close-btn" id="dismiss" aria-label="Dismiss">✕</button>
      </div>
    `;

    const sweepBtn = shadow.getElementById('sweep') as HTMLButtonElement;
    const dismissBtn = shadow.getElementById('dismiss') as HTMLButtonElement;

    sweepBtn.addEventListener('click', async () => {
      sweepBtn.disabled = true;
      sweepBtn.textContent = 'Sweeping...';
      try {
        const res = await browser.runtime.sendMessage({ type: 'SWEEP_TABS' });
        const count = res?.sweptCount ?? 0;
        sweepBtn.textContent = `Parked ${count} tabs`;
        setTimeout(() => host.remove(), 1400);
      } catch {
        sweepBtn.textContent = 'Done';
        setTimeout(() => host.remove(), 1000);
      }
    });

    dismissBtn.addEventListener('click', () => {
      host.remove();
    });

    document.documentElement.appendChild(host);
  },
});