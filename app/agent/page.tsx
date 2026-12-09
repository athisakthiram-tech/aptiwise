import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, CalendarCheck, FileText, History, MessageCircle, Phone, ShieldCheck, Users } from 'lucide-react';
import { agentDescription as siteDescription, siteName, siteUrl } from '@/lib/site';
import { BrandMark } from '@/components/brand-mark';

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

// Example follow-ups for the homepage picture. Made-up names, not real customers.
const demoFollowUps = [
  { name: 'Ravi Kumar', stage: 'Quotation sent', when: 'Today, 11:00 AM' },
  { name: 'Lakshmi S', stage: 'New lead', when: 'Today, 4:30 PM' },
  { name: 'Arun Prakash', stage: 'Thinking it over', when: 'Tomorrow, 10:00 AM' },
];

export default function AgentHomePage() {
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
        <Link href="/" className="flex items-center gap-3" aria-label="AptiWise for insurance agents"><BrandMark /><span className="text-lg font-semibold tracking-[-0.03em] text-slate-950">AptiWise</span></Link>
        <nav aria-label="Account navigation" className="flex items-center gap-2"><Link href="/login?next=/dashboard" className="hidden rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 sm:inline-flex">Log in</Link><Link href="/signup?next=/dashboard" className="primary-button flex">Create account</Link></nav>
      </div>
    </header>
    <main>
      <section className="relative overflow-hidden border-b border-slate-200 bg-[radial-gradient(circle_at_top_right,rgba(13,148,136,0.10),transparent_42%)]">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-7 sm:py-24 lg:grid-cols-[1.1fr_.9fr] lg:py-28">
          <div className="max-w-3xl">
            <p className="eyebrow">Free for insurance advisors</p>
            <h1 className="mt-4 text-4xl font-semibold tracking-[-0.045em] text-slate-950 sm:text-5xl lg:text-6xl">Never miss a follow-up with your customers</h1>
            <p className="mt-6 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">Save every lead with their name and phone number, set the next follow-up date, and see exactly who to call today. Call or WhatsApp them in one tap.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/signup?next=/dashboard" className="primary-button flex sm:w-auto">Create free account <ArrowRight className="size-4" /></Link>
              <Link href="/login?next=/dashboard" className="secondary-button">Log in</Link>
            </div>
            <p className="mt-4 flex items-center gap-2 text-xs text-slate-500"><ShieldCheck className="size-4 text-teal-700" /> Free for up to 10 clients, then ₹49 a month. Your leads are private to your account.</p>
          </div>
          <div aria-label="Example of today's follow-ups" className="mx-auto w-full max-w-md rounded-[2rem] border border-slate-200 bg-white p-5 shadow-xl shadow-slate-200/60">
            <p className="flex items-center gap-2 text-sm font-semibold text-slate-950"><CalendarCheck className="size-4 text-teal-700" /> Follow-ups due</p>
            <ul className="mt-4 divide-y divide-slate-100">
              {demoFollowUps.map((f) => (
                <li key={f.name} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-950">{f.name}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{f.when} · <span className="rounded-full bg-teal-50 px-2 py-0.5 font-medium text-teal-800">{f.stage}</span></p>
                  </div>
                  <div className="flex shrink-0 gap-2" aria-hidden="true">
                    <span className="flex size-9 items-center justify-center rounded-full bg-teal-700 text-white"><Phone className="size-4" /></span>
                    <span className="flex size-9 items-center justify-center rounded-full bg-emerald-600 text-white"><MessageCircle className="size-4" /></span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      <section aria-labelledby="workflow-heading" className="bg-white py-16 sm:py-24"><div className="mx-auto max-w-7xl px-4 sm:px-7"><div className="max-w-2xl"><p className="eyebrow">Everything for your follow-ups</p><h2 id="workflow-heading" className="mt-3 text-3xl font-semibold tracking-[-0.035em] text-slate-950 sm:text-4xl">A simple follow-up app for your leads</h2><p className="mt-4 leading-7 text-slate-600">Add your leads, get reminders for every follow-up, and keep notes of each conversation. Free for up to 10 clients, then ₹49 a month.</p></div><div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{features.map(({icon:Icon,title,text})=><article key={title} className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5 sm:p-6"><span className="icon-tile"><Icon className="size-4" /></span><h3 className="mt-5 text-lg font-semibold text-slate-950">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{text}</p></article>)}</div></div></section>
      <section aria-labelledby="cta-heading" className="border-t border-slate-200 bg-slate-50 py-16 sm:py-20"><div className="mx-auto max-w-3xl px-4 text-center sm:px-7"><h2 id="cta-heading" className="text-3xl font-semibold tracking-[-0.035em] text-slate-950">Make the next follow-up clear</h2><p className="mx-auto mt-4 max-w-2xl leading-7 text-slate-600">Create an AptiWise account to start organizing your insurance leads and follow-up schedule.</p><div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row"><Link href="/signup?next=/dashboard" className="primary-button flex">Create account</Link><Link href="/login?next=/dashboard" className="secondary-button">Log in</Link></div></div></section>
    </main>
    <footer className="border-t border-slate-200 bg-white"><div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-7 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-7"><p>© {new Date().getFullYear()} AptiWise</p><p>Insurance follow-up software for focused advisor workflows.</p></div></footer>
  </>;
}
