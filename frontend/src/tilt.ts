// Mouse-follow 3D tilt for KPI cards (delegated, so it works for cards rendered later)
const SELECTOR = '.kpi-card, .impact-kpi';
const MAX = 9; // degrees

export function installTilt() {
  document.addEventListener('pointermove', (e) => {
    const el = (e.target as HTMLElement | null)?.closest?.(SELECTOR) as HTMLElement | null;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `rotateX(${(-py * MAX).toFixed(2)}deg) rotateY(${(px * MAX).toFixed(2)}deg) translateY(-4px)`;
  });
  document.addEventListener('pointerout', (e) => {
    const el = (e.target as HTMLElement | null)?.closest?.(SELECTOR) as HTMLElement | null;
    const to = (e.relatedTarget as HTMLElement | null)?.closest?.(SELECTOR);
    if (el && to !== el) el.style.transform = '';
  });
}
