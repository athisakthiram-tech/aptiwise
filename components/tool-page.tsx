import Link from 'next/link';
import { AdSlot } from '@/components/ad-slot';
import { tools } from '@/lib/tools';

export type Faq = { q: string; a: string };

/**
 * Shared layout for every tool: title, the tool itself, an ad, a helpful guide
 * (the text Google ranks), FAQs with FAQ structured data, and links to other tools.
 */
export function ToolPage({
  slug,
  title,
  intro,
  children,
  guide,
  faqs,
}: {
  slug: string;
  title: string;
  intro: string;
  children: React.ReactNode;
  guide: React.ReactNode;
  faqs: Faq[];
}) {
  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
  const others = tools.filter((t) => t.slug !== slug);

  return (
    <main className="mx-auto max-w-3xl px-4 pt-8">
      <nav className="text-xs text-slate-500">
        <Link href="/" className="hover:text-teal-700">Home</Link> <span aria-hidden>›</span> {title}
      </nav>
      <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{title}</h1>
      <p className="mt-2 text-slate-600">{intro}</p>

      <section className="surface mt-6 p-4 sm:p-6">{children}</section>

      <AdSlot className="mt-8" />

      <article className="prose-tool mt-10">{guide}</article>

      <section className="mt-10">
        <h2 className="text-xl font-semibold text-slate-900">Frequently asked questions</h2>
        <div className="mt-4 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
          {faqs.map((f) => (
            <details key={f.q} className="group p-4">
              <summary className="cursor-pointer list-none font-medium text-slate-800 marker:hidden">
                {f.q}
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {others.length > 0 && (
        <section className="mt-10">
          <h2 className="text-xl font-semibold text-slate-900">More free tools</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {others.map((t) => (
              <Link key={t.slug} href={`/${t.slug}`} className="surface block p-4 hover:border-teal-300">
                <p className="font-semibold text-slate-900">{t.name}</p>
                <p className="mt-1 text-sm text-slate-500">{t.short}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
    </main>
  );
}
