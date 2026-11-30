import type { Metadata } from 'next';
import Link from 'next/link';
import { PlainPage } from '@/components/plain-page';

export const metadata: Metadata = { title: 'About', alternates: { canonical: '/about' } };

export default function Page() {
  return (
    <PlainPage title="About AptiWise Tools">
      <p>
        AptiWise Tools is a small collection of free online tools built by Nilavarasan, a software developer in
        Bengaluru. Many simple tasks online, like resizing a photo for a form or working out
        a loan EMI, sit behind sign-ups, watermarks or paid plans. This site does them for free.
      </p>
      <h2>What makes it different</h2>
      <ul>
        <li><strong>No login.</strong> You never need an account.</li>
        <li><strong>No payment.</strong> Every tool is fully free. The site is supported by advertising.</li>
        <li><strong>Private.</strong> Tools run in your browser, so your files are not uploaded to any server.</li>
      </ul>
      <p>
        New tools are added regularly. If there is a tool you need, <Link href="/contact">tell us</Link>.
      </p>
    </PlainPage>
  );
}
