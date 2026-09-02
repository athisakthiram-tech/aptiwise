'use client';

import Link from 'next/link';
import { Bell, CalendarClock, LogOut, UserRound } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { logout } from '@/app/actions/auth';
import type { HeaderNotification } from '@/lib/header-notifications';

type OpenMenu = 'notifications' | 'profile' | null;

export function HeaderMenus({
  advisorName,
  advisorEmail,
  notifications,
}: {
  advisorName: string;
  advisorEmail: string;
  notifications: HeaderNotification[];
}) {
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const initials =
    advisorName
      .split(/\s+/)
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'AD';

  useEffect(() => {
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node))
        setOpenMenu(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  return (
    <div ref={containerRef} className="relative flex items-center gap-2">
      <button
        type="button"
        className="relative flex size-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
        aria-label={`Notifications${notifications.length ? `, ${notifications.length} items` : ''}`}
        aria-expanded={openMenu === 'notifications'}
        aria-haspopup="dialog"
        onClick={() =>
          setOpenMenu((current) =>
            current === 'notifications' ? null : 'notifications',
          )
        }
      >
        <Bell className="size-[18px]" />
        {notifications.length > 0 && (
          <span
            className="absolute -right-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-teal-700 px-1 text-[10px] font-semibold leading-5 text-white"
            aria-hidden="true"
          >
            {notifications.length > 9 ? '9+' : notifications.length}
          </span>
        )}
      </button>
      <button
        type="button"
        className="flex size-10 items-center justify-center rounded-full bg-teal-100 text-xs font-semibold text-teal-800 hover:bg-teal-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
        aria-label="Open advisor profile menu"
        aria-expanded={openMenu === 'profile'}
        aria-haspopup="menu"
        onClick={() =>
          setOpenMenu((current) => (current === 'profile' ? null : 'profile'))
        }
      >
        {initials}
      </button>

      {openMenu === 'notifications' && (
        <section
          aria-label="Follow-up notifications"
          className="absolute right-0 top-12 z-50 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10"
        >
          <div className="border-b border-slate-100 px-4 py-3">
            <h3 className="text-sm font-semibold text-slate-950">
              Follow-up notifications
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Based on your follow-up schedule
            </p>
          </div>
          {notifications.length ? (
            <div className="max-h-[min(26rem,65vh)] divide-y divide-slate-100 overflow-y-auto">
              {notifications.map((notification) => (
                <Link
                  key={notification.id}
                  href={`/leads/${notification.leadId}`}
                  onClick={() => setOpenMenu(null)}
                  className="flex gap-3 px-4 py-3 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600"
                >
                  <span
                    className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full ${notification.kind === 'overdue' ? 'bg-rose-50 text-rose-600' : notification.kind === 'today' ? 'bg-amber-50 text-amber-700' : 'bg-teal-50 text-teal-700'}`}
                  >
                    <CalendarClock className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-slate-900">
                      {notification.leadName}
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-500">
                      <span className="font-medium capitalize">
                        {notification.kind}
                      </span>{' '}
                      · {notification.timeLabel}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="px-6 py-8 text-center">
              <span className="mx-auto flex size-10 items-center justify-center rounded-full bg-teal-50 text-teal-700">
                <Bell className="size-5" />
              </span>
              <p className="mt-3 text-sm font-semibold text-slate-900">
                You’re all caught up
              </p>
              <p className="mt-1 text-xs text-slate-500">
                No follow-ups need your attention.
              </p>
            </div>
          )}
        </section>
      )}

      {openMenu === 'profile' && (
        <div
          role="menu"
          className="absolute right-0 top-12 z-50 w-[min(18rem,calc(100vw-2rem))] rounded-2xl border border-slate-200 bg-white p-2 shadow-xl shadow-slate-900/10"
        >
          <div className="flex items-center gap-3 px-3 py-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-teal-100 text-sm font-semibold text-teal-800">
              <UserRound className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-slate-950">
                {advisorName}
              </span>
              <span className="block truncate text-xs text-slate-500">
                {advisorEmail}
              </span>
            </span>
          </div>
          <div className="border-t border-slate-100 pt-2">
            <form action={logout} onSubmit={() => setOpenMenu(null)}>
              <button
                role="menuitem"
                className="flex h-10 w-full items-center gap-2 rounded-xl px-3 text-sm font-medium text-rose-600 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                <LogOut className="size-4" />
                Log out
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
