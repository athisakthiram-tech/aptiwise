import type { Metadata } from 'next';
import { PlainPage } from '@/components/plain-page';

export const metadata: Metadata = { title: 'Terms of use', alternates: { canonical: '/terms' } };

export default function Page() {
  return (
    <PlainPage title="Terms of use">
      <p>Last updated: 30 November 2026</p>
      <p>
        The tools on this site are free to use for personal and business purposes. They are provided &quot;as
        is&quot;, without any warranty.
      </p>
      <p>
        Calculators give estimates based on standard formulas. They are not financial, tax or legal advice.
        Before taking a loan, filing GST or submitting an official form, confirm the figures and rules with your
        bank, accountant or the official source.
      </p>
      <p>
        You are responsible for the files you process and for checking that the output meets the requirements of
        the form or service where you use it.
      </p>
    </PlainPage>
  );
}
