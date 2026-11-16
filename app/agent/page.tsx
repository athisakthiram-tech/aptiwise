import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, CalendarCheck, FileText, History, ShieldCheck, Users } from 'lucide-react';
import { StoryDemo } from '@/components/story-demo';
import { agentDescription as siteDescription, siteName, siteUrl } from '@/lib/site';
import { BrandMark } from '@/components/brand-mark';

export const metadata: Metadata = {
  title: 'Insurance Follow-Up App for Advisors',
  description: siteDescription,
  alternates: { canonical: '/agent' },
  openGraph: {
    type: 'website',
    url: '/agent',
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

export default function AgentHomePage() {
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: siteName,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    url: new URL('/agent', siteUrl).toString(),
    description: siteDescription,
  };
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }} />
    <header className="border-b border-slate-200/80 bg-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-7">
        <Link href="/agent" className="flex items-center gap-3" aria-label="AptiWise for insurance agents"><BrandMark /><span className="text-lg font-semibold tracking-[-0.03em] text-slate-950">AptiWise</span></Link>
        <nav aria-label="Account navigation" className="flex items-center gap-2"><Link href="/login?next=/dashboard" className="hidden rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 sm:inline-flex">Log in</Link><Link href="/signup?next=/dashboard" className="primary-button flex">Create account</Link></nav>
      </div>
    </header>
    <main>
      <section className="relative overflow-hidden border-b border-slate-200 bg-[radial-gradient(circle_at_top_right,rgba(13,148,136,0.10),transparent_42%)]">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-7 sm:py-24 lg:grid-cols-[1.1fr_.9fr] lg:py-28">
          <div className="max-w-3xl"><p className="eyebrow">Free for insurance advisors</p><h1 className="mt-4 text-4xl font-semibold tracking-[-0.045em] text-slate-950 sm:text-5xl lg:text-6xl">Explain any policy as a 35-second story</h1><p className="mt-6 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">Enter the customer&apos;s name, sum assured, monthly premium and goal. AptiWise turns it into a short animated video of their family&apos;s future, in Tamil or English, with music, ready to send on WhatsApp.</p><div className="mt-8 flex flex-col gap-3 sm:flex-row">{/* oxlint-disable-next-line next/no-html-link-for-pages -- /story/maker is a static page in public/, not a Next route */}<a href="/story/maker" className="primary-button flex sm:w-auto">Make a free story video <ArrowRight className="size-4" /></a><Link href="/signup?next=/dashboard" className="secondary-button">Create free account</Link></div><p className="mt-4 flex items-center gap-2 text-xs text-slate-500"><ShieldCheck className="size-4 text-teal-700" /> No signup needed for story videos. Nothing about your customer leaves your phone.</p></div>
          <div className="w-full"><StoryDemo /></div>
        </div>
      </section>
      <section aria-labelledby="workflow-heading" className="bg-white py-16 sm:py-24"><div className="mx-auto max-w-7xl px-4 sm:px-7"><div className="max-w-2xl"><p className="eyebrow">Then follow up on every customer</p><h2 id="workflow-heading" className="mt-3 text-3xl font-semibold tracking-[-0.035em] text-slate-950 sm:text-4xl">A simple follow-up app for your leads</h2><p className="mt-4 leading-7 text-slate-600">Save the customers you send stories to, get reminders for every follow-up, and call or WhatsApp them in one tap. Free for up to 10 clients, then ₹49 a month.</p></div><div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{features.map(({icon:Icon,title,text})=><article key={title} className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5 sm:p-6"><span className="icon-tile"><Icon className="size-4" /></span><h3 className="mt-5 text-lg font-semibold text-slate-950">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{text}</p></article>)}</div></div></section>
      <section aria-labelledby="cta-heading" className="border-t border-slate-200 bg-slate-50 py-16 sm:py-20"><div className="mx-auto max-w-3xl px-4 text-center sm:px-7"><h2 id="cta-heading" className="text-3xl font-semibold tracking-[-0.035em] text-slate-950">Make the next follow-up clear</h2><p className="mx-auto mt-4 max-w-2xl leading-7 text-slate-600">Create an AptiWise account to start organizing your insurance leads and follow-up schedule.</p><div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row"><Link href="/signup?next=/dashboard" className="primary-button flex">Create account</Link><Link href="/login?next=/dashboard" className="secondary-button">Log in</Link></div></div></section>
    </main>
    <footer className="border-t border-slate-200 bg-white"><div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-7 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-7"><p>© {new Date().getFullYear()} AptiWise</p><p>Insurance follow-up software for focused advisor workflows.</p></div></footer>
  </>;
}
