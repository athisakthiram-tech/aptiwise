import Link from 'next/link';
import { AdSlot } from '@/components/ad-slot';
import { tools, type Tool } from '@/lib/tools';

const categories: Tool['category'][] = ['Money', 'Business', 'Photo & documents'];

export default function Home() {
  return (
    <main className="mx-auto max-w-5xl px-4">
      <section className="py-12 text-center sm:py-16">
        <p className="eyebrow">Free · No login · No payment</p>
        <h1 className="mx-auto mt-3 max-w-2xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Simple online tools that just work
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-slate-600">
          Calculators and photo tools for everyday work in India. Everything runs in your browser, so your files
          and numbers never leave your device.
        </p>
      </section>

      <div id="tools" className="scroll-mt-6 space-y-10">
        {categories.map((cat) => {
          const list = tools.filter((t) => t.category === cat);
          if (!list.length) return null;
          return (
            <section key={cat}>
              <h2 className="text-lg font-semibold text-slate-900">{cat}</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((t) => (
                  <Link key={t.slug} href={`/${t.slug}`} className="surface block p-5 transition-colors hover:border-teal-300">
                    <p className="font-semibold text-slate-900">{t.name}</p>
                    <p className="mt-1.5 text-sm text-slate-500">{t.short}</p>
                    <p className="mt-3 text-sm font-semibold text-teal-700">Open tool →</p>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <AdSlot className="mt-12" />

      <section className="mt-12 grid gap-4 sm:grid-cols-3">
        {[
          ['No sign-up', 'Open a tool and use it. No account, no email, no OTP.'],
          ['Always free', 'No trial, no watermark, no "pay to download". The site is supported by ads.'],
          ['Private', 'Photos and documents are processed on your own device, not uploaded.'],
        ].map(([h, p]) => (
          <div key={h} className="rounded-2xl bg-teal-50/60 p-5">
            <p className="font-semibold text-teal-900">{h}</p>
            <p className="mt-1 text-sm text-teal-900/70">{p}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
