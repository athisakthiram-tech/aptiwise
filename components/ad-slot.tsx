'use client';

import { useEffect, useRef } from 'react';
import { adsenseClient } from '@/lib/site';

declare global {
  interface Window { adsbygoogle?: unknown[] }
}

/**
 * One Google AdSense ad unit. Renders nothing until NEXT_PUBLIC_ADSENSE_CLIENT is set,
 * so the site looks clean while waiting for AdSense approval.
 * `slot` is the ad unit id from the AdSense dashboard.
 */
export function AdSlot({ slot, className }: { slot?: string; className?: string }) {
  const pushed = useRef(false);
  useEffect(() => {
    if (!adsenseClient || pushed.current) return;
    pushed.current = true;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      /* ad blocked or script not loaded yet */
    }
  }, []);

  if (!adsenseClient) return null;
  return (
    <div className={className}>
      <p className="mb-1 text-center text-[10px] uppercase tracking-wider text-slate-400">Advertisement</p>
      <ins
        className="adsbygoogle block"
        style={{ display: 'block' }}
        data-ad-client={adsenseClient}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </div>
  );
}
