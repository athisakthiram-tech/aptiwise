'use client';

import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { BrandMark } from '@/components/brand-mark';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

const DISMISS_KEY = 'aptiwise-install-dismissed';

/** Registers the service worker once per page load. Renders nothing. */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* Install support is optional; the site works without it. */
    });
  }, []);
  return null;
}

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIosSafari() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
}

function readDismissed() {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

/** "Install AptiWise" card for the dashboard. Hidden once installed or dismissed. */
export function InstallAppCard() {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [mode, setMode] = useState<'hidden' | 'android' | 'ios'>('hidden');

  useEffect(() => {
    if (isStandalone() || readDismissed()) return;
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as InstallPromptEvent);
      setMode('android');
    };
    const onInstalled = () => setMode('hidden');
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    // Deferred so the card appears after hydration without a synchronous re-render.
    const iosTimer = isIosSafari() ? window.setTimeout(() => setMode('ios'), 0) : undefined;
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      if (iosTimer) window.clearTimeout(iosTimer);
    };
  }, []);

  if (mode === 'hidden') return null;

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* Private mode: the card simply shows again next time. */
    }
    setMode('hidden');
  };

  const install = async () => {
    if (!promptEvent) return;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    setPromptEvent(null);
    if (choice.outcome === 'accepted') setMode('hidden');
  };

  return (
    <section
      aria-label="Install AptiWise"
      className="surface mb-5 flex items-start gap-3 border-teal-200 bg-teal-50/60 p-4"
    >
      <BrandMark className="shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-slate-950">
          Add AptiWise to your home screen
        </p>
        {mode === 'android' ? (
          <>
            <p className="mt-1 text-sm text-slate-600">
              Open your leads in one tap, full screen, like any other app.
            </p>
            <button
              type="button"
              onClick={() => void install()}
              className="primary-button mt-3 flex w-full sm:w-auto"
            >
              <Download className="size-4" />
              Install app
            </button>
          </>
        ) : (
          <p className="mt-1 text-sm text-slate-600">
            Tap <Share className="inline size-4 align-[-3px]" aria-label="Share" />{' '}
            <b>Share</b> at the bottom of Safari, then <b>Add to Home Screen</b>.
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Hide install suggestion"
        className="-m-1 flex size-11 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-white"
      >
        <X className="size-4" />
      </button>
    </section>
  );
}
