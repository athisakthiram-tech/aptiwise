import Link from 'next/link';
import {
  CalendarDays,
  Clapperboard,
  LayoutDashboard,
  LogOut,
  Plus,
  Search,
  Settings,
  Users,
  Wallet,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { logout } from '@/app/actions/auth';
import { HeaderMenus } from '@/components/header-menus';
import type { HeaderNotification } from '@/lib/header-notifications';
import { BrandMark } from '@/components/brand-mark';

const nav = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    href: '/dashboard',
    icon: LayoutDashboard,
  },
  { key: 'leads', label: 'Leads', href: '/leads', icon: Users },
  { key: 'add', label: 'Add Lead', href: '/leads/new', icon: Plus },
  {
    key: 'followups',
    label: 'Follow-ups',
    href: '/follow-ups',
    icon: CalendarDays,
  },
  // Static page in public/story, so it is a plain link, not a Next route.
  {
    key: 'story',
    label: 'Story',
    href: '/story/maker',
    icon: Clapperboard,
    isStatic: true,
  },
];

export function AppShell({
  children,
  title,
  active,
  advisorName,
  advisorEmail,
  notifications = [],
}: {
  children: ReactNode;
  title: string;
  active: string;
  advisorName: string;
  advisorEmail: string;
  notifications?: HeaderNotification[];
}) {
  const initials =
    advisorName
      .split(/\s+/)
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'AD';
  return (
    <div className="min-h-screen bg-slate-50">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-slate-200 bg-white p-5 md:flex">
        <Link
          href="/dashboard"
          className="mb-9 flex items-center gap-3 px-2"
          aria-label="AptiWise dashboard"
        >
          <BrandMark />
          <span className="text-lg font-semibold tracking-[-0.03em] text-slate-950">
            AptiWise
          </span>
        </Link>
        <nav aria-label="Primary navigation" className="space-y-1">
          {nav
            .filter((item) => item.key !== 'add')
            .map((item) => {
              const Icon = item.icon;
              const className = `side-link ${active === item.key ? 'side-link-active' : ''}`;
              return item.isStatic ? (
                <a key={item.key} href={item.href} className={className}>
                  <Icon className="size-[18px]" />
                  Policy Story
                </a>
              ) : (
                <Link key={item.key} href={item.href} className={className}>
                  <Icon className="size-[18px]" />
                  {item.label}
                </Link>
              );
            })}
        </nav>
        <div className="mt-auto border-t border-slate-100 pt-4">
          <Link href="/expenses" className="side-link">
            <Wallet className="size-[18px]" />
            My expenses
          </Link>
          <Link href="#" className="side-link">
            <Settings className="size-[18px]" />
            Settings
          </Link>
          <form action={logout}>
            <button className="side-link w-full">
              <LogOut className="size-[18px]" />
              Sign out
            </button>
          </form>
          <div className="mt-4 flex items-center gap-3 rounded-xl bg-slate-50 p-3">
            <span className="flex size-9 items-center justify-center rounded-full bg-teal-100 text-sm font-semibold text-teal-800">
              {initials}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-slate-900">
                {advisorName}
              </span>
              <span className="block truncate text-xs text-slate-500">
                {advisorEmail}
              </span>
            </span>
          </div>
        </div>
      </aside>
      <div className="md:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur sm:px-7">
          <div className="flex items-center gap-3 md:hidden">
            <BrandMark className="size-8" />
            <span className="font-semibold text-slate-950">AptiWise</span>
          </div>
          <h2 className="hidden text-sm font-semibold text-slate-900 md:block">
            {title}
          </h2>
          <div className="flex items-center gap-2">
            <label className="relative hidden lg:block">
              <span className="sr-only">Search leads</span>
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input
                className="h-9 w-56 rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                placeholder="Search leads..."
              />
            </label>
            <HeaderMenus
              advisorName={advisorName}
              advisorEmail={advisorEmail}
              notifications={notifications}
            />
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-6 sm:px-7 sm:pt-8 md:pb-10">
          {children}
        </main>
      </div>
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white px-2 pb-[max(.5rem,env(safe-area-inset-bottom))] pt-2 md:hidden"
      >
        {nav.map((item) => {
          const Icon = item.icon;
          const className = `mobile-link ${active === item.key ? 'text-teal-700' : 'text-slate-400'}`;
          return item.isStatic ? (
            <a key={item.key} href={item.href} className={className}>
              <Icon className="size-5" />
              <span>{item.label}</span>
            </a>
          ) : (
            <Link key={item.key} href={item.href} className={className}>
              <Icon className="size-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
