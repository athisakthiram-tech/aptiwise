/**
 * aptiwise.org has two apps on one account:
 *   /dashboard the insurance agent app (leads, follow-ups, Policy Story) — the homepage app
 *   /expenses  the expense tracker chatbot (landing page at /money)
 * After logging in, people return to the app they used last (remembered in a cookie).
 */
export const EXPENSES_HOME = '/expenses';
export const AGENT_HOME = '/dashboard';
export const LAST_APP_COOKIE = 'aw_app';
export type AppHome = typeof EXPENSES_HOME | typeof AGENT_HOME;

/** Only these two destinations are allowed after login (no open redirects). */
export function safeNext(value: unknown): AppHome | null {
  return value === EXPENSES_HOME || value === AGENT_HOME ? value : null;
}

export function homeFromCookie(value: string | undefined): AppHome | null {
  return value === 'agent' ? AGENT_HOME : value === 'money' ? EXPENSES_HOME : null;
}

/** Which app a path belongs to, for the "last used app" cookie. */
export function appForPath(pathname: string): 'agent' | 'money' | null {
  if (pathname === '/expenses' || pathname.startsWith('/expenses/')) return 'money';
  if (/^\/(dashboard|leads|follow-ups)(\/|$)/.test(pathname)) return 'agent';
  return null;
}

export function afterLogin(next: unknown, cookie: string | undefined): AppHome {
  return safeNext(next) ?? homeFromCookie(cookie) ?? AGENT_HOME;
}
