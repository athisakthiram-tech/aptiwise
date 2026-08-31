import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, CalendarCheck, FileText, History, ShieldCheck, Users } from 'lucide-react';
import { siteDescription, siteName, siteUrl } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Insurance Follow-Up App for Advisors',
  description: siteDescription,
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    url: '/',
    siteName,
    title: 'Insurance Follow-Up App for Advisors | AptiWise',
    description: siteDescription,
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'AptiWise — Insurance Follow-Up App for Advisors' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Insurance Follow-Up App for Advisors | AptiWise',
    description: siteDescription,
    images: ['/og.png'],
  },
};

const features = [
  { icon: Users, title: 'Track leads', text: 'Keep every prospect, phone number, stage, and next step in one focused insurance lead tracker.' },
  { icon: CalendarCheck, title: 'Never miss follow-ups', text: 'Schedule the next conversation while it is fresh and see what is due today or this week.' },
  { icon: FileText, title: 'Manage quotations', text: 'Move leads through quotation and decision stages so pending opportunities stay visible.' },
  { icon: History, title: 'Keep conversation history', text: 'Record notes and important changes so you can continue each conversation with context.' },
];

export default function PublicHomePage() {
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: siteName,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    url: siteUrl.toString(),
    description: siteDescription,
  };
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }} />
    <header className="border-b border-slate-200/80 bg-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-7">
        <Link href="/" className="flex items-center gap-3" aria-label="AptiWise homepage"><span className="brand-mark">A</span><span className="text-lg font-semibold tracking-[-0.03em] text-slate-950">AptiWise</span></Link>
        <nav aria-label="Account navigation" className="flex items-center gap-2"><Link href="/login" className="hidden rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 sm:inline-flex">Log in</Link><Link href="/signup" className="primary-button flex">Create account</Link></nav>
      </div>
    </header>
    <main>
      <section className="relative overflow-hidden border-b border-slate-200 bg-[radial-gradient(circle_at_top_right,rgba(13,148,136,0.10),transparent_42%)]">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-7 sm:py-24 lg:grid-cols-[1.1fr_.9fr] lg:py-28">
          <div className="max-w-3xl"><p className="eyebrow">Built for insurance advisors</p><h1 className="mt-4 text-4xl font-semibold tracking-[-0.045em] text-slate-950 sm:text-5xl lg:text-6xl">Insurance Follow-Up App for Advisors</h1><p className="mt-6 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">AptiWise is a straightforward insurance advisor CRM that helps you organize leads, plan the next follow-up, and keep every conversation moving.</p><div className="mt-8 flex flex-col gap-3 sm:flex-row"><Link href="/signup" className="primary-button flex sm:w-auto">Create your account <ArrowRight className="size-4" /></Link><Link href="/login" className="secondary-button">Log in to AptiWise</Link></div><p className="mt-4 flex items-center gap-2 text-xs text-slate-500"><ShieldCheck className="size-4 text-teal-700" /> Each advisor sees only their own leads.</p></div>
          <div className="surface mx-auto w-full max-w-lg p-4 sm:p-6" aria-label="AptiWise workflow preview"><div className="flex items-center justify-between border-b border-slate-100 pb-4"><div><p className="text-xs font-semibold uppercase tracking-wider text-teal-700">Today</p><p className="mt-1 font-semibold text-slate-950">Follow-up workspace</p></div><span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">Due today</span></div><div className="space-y-3 pt-4">{['Quotation review · 10:30 AM','Health plan follow-up · 1:00 PM','Decision check-in · 4:15 PM'].map((item,index)=><div key={item} className="flex items-center gap-3 rounded-xl bg-slate-50 p-3"><span className="flex size-9 items-center justify-center rounded-full bg-white text-xs font-semibold text-slate-600">{index+1}</span><span className="text-sm font-medium text-slate-700">{item}</span></div>)}</div></div>
        </div>
      </section>
      <section aria-labelledby="workflow-heading" className="bg-white py-16 sm:py-24"><div className="mx-auto max-w-7xl px-4 sm:px-7"><div className="max-w-2xl"><p className="eyebrow">A calmer daily workflow</p><h2 id="workflow-heading" className="mt-3 text-3xl font-semibold tracking-[-0.035em] text-slate-950 sm:text-4xl">Everything needed to move a lead forward</h2><p className="mt-4 leading-7 text-slate-600">AptiWise keeps the essentials close without turning your workday into a complicated CRM project.</p></div><div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{features.map(({icon:Icon,title,text})=><article key={title} className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5 sm:p-6"><span className="icon-tile"><Icon className="size-4" /></span><h3 className="mt-5 text-lg font-semibold text-slate-950">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{text}</p></article>)}</div></div></section>
      <section aria-labelledby="cta-heading" className="border-t border-slate-200 bg-slate-50 py-16 sm:py-20"><div className="mx-auto max-w-3xl px-4 text-center sm:px-7"><h2 id="cta-heading" className="text-3xl font-semibold tracking-[-0.035em] text-slate-950">Make the next follow-up clear</h2><p className="mx-auto mt-4 max-w-2xl leading-7 text-slate-600">Create an AptiWise account to start organizing your insurance leads and follow-up schedule.</p><div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row"><Link href="/signup" className="primary-button flex">Create account</Link><Link href="/login" className="secondary-button">Log in</Link></div></div></section>
    </main>
    <footer className="border-t border-slate-200 bg-white"><div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-7 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-7"><p>© {new Date().getFullYear()} AptiWise</p><p>Insurance follow-up software for focused advisor workflows.</p></div></footer>
  </>;
}
