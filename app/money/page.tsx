import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, BriefcaseBusiness, Camera, MessageSquareText, PieChart, ShieldCheck, Split } from 'lucide-react';
import { BrandMark } from '@/components/brand-mark';
import { expenseDescription as siteDescription, siteName, siteUrl } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Expense Tracker Chat',
  description: siteDescription,
  alternates: { canonical: '/money' },
  openGraph: { type: 'website', url: '/money', siteName, title: 'Expense Tracker Chat | AptiWise', description: siteDescription },
  twitter: { card: 'summary', title: 'Expense Tracker Chat | AptiWise', description: siteDescription },
};

const features = [
  { icon: MessageSquareText, title: 'Just send a message', text: '"tea 20", "petrol 500 card", "salary 45000 credited". No forms, no buttons to hunt for.' },
  { icon: Split, title: 'Paste a whole bill', text: 'Paste a shop bill or a bank / UPI SMS. Every item, tax and discount is split out and checked against the total.' },
  { icon: Camera, title: 'Or snap the bill', text: 'Take a photo of a paper bill and the items are read for you. The photo itself is never stored.' },
  { icon: PieChart, title: 'See where it goes', text: 'Ask "this month" or "food this week" to see spent, received and a category breakdown.' },
];

const demo: { me?: string; bot?: string; items?: [string, string, string][] }[] = [
  { me: 'tea 20, snacks 40' },
  { bot: 'Saved 2 items: ₹60.', items: [['tea', 'Food', '₹20'], ['snacks', 'Food', '₹40']] },
  { me: 'salary 45000 credited' },
  { bot: 'Added ₹45,000 received: salary (Salary).' },
  { me: 'this month' },
  { bot: 'This month: spent ₹12,340, received ₹45,000. Balance ₹32,660.\nGroceries ₹4,210 · Transport ₹2,900 · Food ₹2,150' },
];

export default function MoneyHomePage() {
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: `${siteName} Expenses`,
    applicationCategory: 'FinanceApplication',
    operatingSystem: 'Web',
    url: new URL('/money', siteUrl).toString(),
    description: siteDescription,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
  };
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }} />
    <header className="border-b border-slate-200/80 bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-7">
        <Link href="/money" className="flex items-center gap-3" aria-label="AptiWise expense tracker"><BrandMark /><span className="text-lg font-semibold tracking-[-0.03em] text-slate-950">AptiWise</span></Link>
        <nav aria-label="Account navigation" className="flex items-center gap-2">
          <Link href="/login?next=/expenses" className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Log in</Link>
          <Link href="/signup?next=/expenses" className="primary-button flex">Start free</Link>
        </nav>
      </div>
    </header>
    <main>
      <section className="border-b border-slate-200 bg-[radial-gradient(circle_at_top_right,rgba(13,148,136,0.10),transparent_42%)]">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 sm:px-7 sm:py-20 lg:grid-cols-[1.05fr_.95fr]">
          <div className="max-w-2xl">
            <p className="eyebrow">Free expense tracker</p>
            <h1 className="mt-4 text-4xl font-semibold tracking-[-0.045em] text-slate-950 sm:text-5xl">Track every rupee by just sending a message</h1>
            <p className="mt-6 text-base leading-7 text-slate-600 sm:text-lg">Type what you spent, paste a bill or a bank SMS, or snap a bill photo. AptiWise splits it into items, sorts them into categories, records money you receive, and tells you where your money went.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/signup?next=/expenses" className="primary-button flex sm:w-auto">Start free <ArrowRight className="size-4" /></Link>
              <Link href="/login?next=/expenses" className="secondary-button">I have an account</Link>
            </div>
            <p className="mt-4 flex items-center gap-2 text-xs text-slate-500"><ShieldCheck className="size-4 text-teal-700" /> Your entries are private to your account. Bill photos are read, never kept.</p>
          </div>
          <div aria-label="Example chat" className="mx-auto w-full max-w-sm rounded-[2rem] border border-slate-200 bg-slate-100 p-3 shadow-xl shadow-slate-200/60">
            <div className="flex flex-col gap-2.5 rounded-[1.5rem] bg-slate-100 p-1">
              {demo.map((m, i) => m.me ? (
                <p key={i} className="ml-auto max-w-[80%] rounded-2xl rounded-br-md bg-teal-700 px-3.5 py-2 text-sm text-white">{m.me}</p>
              ) : (
                <div key={i} className="max-w-[90%] rounded-2xl rounded-bl-md border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-sm">
                  <p className="whitespace-pre-line">{m.bot}</p>
                  {m.items ? <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">{m.items.map(([n, c, a]) => <li key={n} className="flex items-center justify-between px-2.5 py-1.5"><span>{n} <span className="ml-1 rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-800">{c}</span></span><span className="font-semibold">{a}</span></li>)}</ul> : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
      <section aria-labelledby="how-heading" className="bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-7">
          <h2 id="how-heading" className="text-3xl font-semibold tracking-[-0.035em] text-slate-950">As easy as texting a friend</h2>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map(({ icon: Icon, title, text }) => <article key={title} className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5 sm:p-6"><span className="icon-tile"><Icon className="size-4" /></span><h3 className="mt-5 text-lg font-semibold text-slate-950">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{text}</p></article>)}
          </div>
        </div>
      </section>
      <section aria-labelledby="agent-heading" className="border-t border-slate-200 bg-slate-50 py-12">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <div className="flex items-start gap-4">
            <span className="icon-tile"><BriefcaseBusiness className="size-4" /></span>
            <div><h2 id="agent-heading" className="text-lg font-semibold text-slate-950">Are you an insurance agent?</h2><p className="mt-1 text-sm text-slate-600">Policy Story videos and the lead follow-up app are still here for you.</p></div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            {/* oxlint-disable-next-line next/no-html-link-for-pages -- /story/maker is a static page in public/, not a Next route */}
            <a href="/story/maker" className="secondary-button">Make a story video</a>
            <Link href="/agent" className="secondary-button">Agent app</Link>
          </div>
        </div>
      </section>
    </main>
    <footer className="border-t border-slate-200 bg-white"><div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-7 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-7"><p>© {new Date().getFullYear()} AptiWise</p><p>Expense tracking by chat · <Link href="/agent" className="underline">For insurance agents</Link></p></div></footer>
  </>;
}
