import Link from 'next/link';
import { tools } from '@/lib/tools';
import { siteName } from '@/lib/site';

export function SiteHeader() {
  return (
    <header className="border-b border-slate-200/80 bg-white">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2 font-semibold text-slate-900">
          <span className="brand-mark size-8 text-sm">A</span>
          {siteName}
        </Link>
        <nav className="flex items-center gap-4 text-sm font-medium text-slate-600">
          <Link href="/#tools" className="hover:text-teal-700">All tools</Link>
          <Link href="/about" className="hidden hover:text-teal-700 sm:inline">About</Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-slate-200/80 bg-white">
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 text-sm sm:grid-cols-3">
        <div>
          <p className="font-semibold text-slate-900">{siteName}</p>
          <p className="mt-2 text-slate-500">
            Free tools that run in your browser. No login, no payment, no uploads to any server.
          </p>
        </div>
        <div>
          <p className="font-semibold text-slate-900">Tools</p>
          <ul className="mt-2 space-y-1.5">
            {tools.map((t) => (
              <li key={t.slug}>
                <Link href={`/${t.slug}`} className="text-slate-500 hover:text-teal-700">{t.name}</Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="font-semibold text-slate-900">Site</p>
          <ul className="mt-2 space-y-1.5">
            <li><Link href="/about" className="text-slate-500 hover:text-teal-700">About</Link></li>
            <li><Link href="/contact" className="text-slate-500 hover:text-teal-700">Contact</Link></li>
            <li><Link href="/privacy" className="text-slate-500 hover:text-teal-700">Privacy policy</Link></li>
            <li><Link href="/terms" className="text-slate-500 hover:text-teal-700">Terms of use</Link></li>
          </ul>
        </div>
      </div>
      <p className="pb-8 text-center text-xs text-slate-400">© {new Date().getFullYear()} {siteName}</p>
    </footer>
  );
}
