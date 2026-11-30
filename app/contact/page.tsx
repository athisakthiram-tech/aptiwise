import type { Metadata } from 'next';
import { PlainPage } from '@/components/plain-page';
import { contactPhone, contactWhatsApp } from '@/lib/site';

export const metadata: Metadata = { title: 'Contact', alternates: { canonical: '/contact' } };

export default function Page() {
  return (
    <PlainPage title="Contact">
      <p>Found a bug, want a new tool, or have a question? Send a message on WhatsApp.</p>
      <p>
        <a href={contactWhatsApp} className="primary-button inline-flex no-underline" target="_blank" rel="noopener noreferrer">
          WhatsApp {contactPhone}
        </a>
      </p>
      <p>We usually reply within a day.</p>
    </PlainPage>
  );
}
