import React from 'react';
import { createRoot } from 'react-dom/client';
import type { ImmutableDocumentSnapshot } from '../types/documentManagement';
import { ReferenceDocumentRenderer } from '../components/ReferenceDocumentRenderer';

/**
 * High-resolution Unicode Bengali A4 PDF / Print engine.
 * Mounts an isolated print portal outside #root, applies exact A4 portrait or landscape
 * @page rules, waits for fonts & QR images to decode, triggers native Print / Save as PDF,
 * and cleans up cleanly. Native vector print preserves 100% accurate Bengali conjuncts/matras
 * and selectable text (far superior to canvas raster PDF generators).
 */
export async function printOrExportReferenceDocumentsPdf(
  snapshots: ImmutableDocumentSnapshot[],
  documentTitle?: string
): Promise<{ ok: boolean; error?: string }> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { ok: false, error: 'Print is only available in browser environment.' };
  }
  if (!snapshots || snapshots.length === 0) {
    return { ok: false, error: 'প্রিন্ট করার মতো কোনো ডকুমেন্ট নির্বাচন করা হয়নি।' };
  }

  const orientation = snapshots[0].orientation === 'portrait' ? 'portrait' : 'landscape';
  const prevTitle = document.title;
  if (documentTitle) {
    document.title = documentTitle;
  }

  const portalEl = document.createElement('div');
  portalEl.className = 'official-ref-doc-print-portal';
  portalEl.style.display = 'none';
  document.body.appendChild(portalEl);

  const root = createRoot(portalEl);
  root.render(
    <React.StrictMode>
      {snapshots.map((snap, idx) => (
        <ReferenceDocumentRenderer
          key={`${snap.serialNumber}-${idx}`}
          snapshot={snap}
          mode="print"
        />
      ))}
    </React.StrictMode>
  );

  // Give React + QRCode data URLs + Google Fonts a moment to render & decode
  await new Promise((resolve) => setTimeout(resolve, 260));
  if (document.fonts && typeof document.fonts.ready?.then === 'function') {
    await document.fonts.ready.catch(() => {});
  }
  const imgs = Array.from(portalEl.querySelectorAll('img'));
  await Promise.all(
    imgs.map((img) => {
      if (img.complete && img.naturalWidth > 0) return Promise.resolve();
      return new Promise<void>((resolve) => {
        const done = () => resolve();
        const timer = setTimeout(done, 2500);
        img.addEventListener('load', () => { clearTimeout(timer); done(); }, { once: true });
        img.addEventListener('error', () => { clearTimeout(timer); done(); }, { once: true });
      });
    })
  );
  await new Promise((resolve) => setTimeout(resolve, 120));

  document.body.classList.add('printing-official-ref-doc');
  document.body.classList.add(
    orientation === 'portrait' ? 'doc-orient-portrait' : 'doc-orient-landscape'
  );

  let cleaned = false;
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (fallbackTimer) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
    window.removeEventListener('afterprint', cleanup);
    document.body.classList.remove(
      'printing-official-ref-doc',
      'doc-orient-portrait',
      'doc-orient-landscape'
    );
    document.title = prevTitle;
    try {
      root.unmount();
    } catch {
      // ignore
    }
    portalEl.remove();
  };

  window.addEventListener('afterprint', cleanup, { once: true });
  fallbackTimer = setTimeout(cleanup, 15000);

  try {
    window.print();
  } catch (err) {
    cleanup();
    return { ok: false, error: err instanceof Error ? err.message : 'Print dialog failed.' };
  }

  return { ok: true };
}
