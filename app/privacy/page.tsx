import type { Metadata } from 'next';
import { PlainPage } from '@/components/plain-page';

export const metadata: Metadata = { title: 'Privacy policy', alternates: { canonical: '/privacy' } };

export default function Page() {
  return (
    <PlainPage title="Privacy policy">
      <p>Last updated: 30 November 2026</p>
      <h2>Your files and numbers</h2>
      <p>
        The tools on AptiWise Tools run inside your web browser. Photos, signatures, documents and the numbers you
        type are processed on your own device and are not uploaded to or stored on our servers.
      </p>
      <h2>No accounts</h2>
      <p>We do not ask you to sign up, and we do not collect your name, email address or phone number.</p>
      <h2>Advertising and cookies</h2>
      <p>
        This site shows ads served by Google AdSense. Third-party vendors, including Google, use cookies to serve
        ads based on your previous visits to this and other websites. Google&apos;s use of advertising cookies
        enables it and its partners to serve ads to you based on your visits to this site and/or other sites on
        the internet.
      </p>
      <p>
        You can opt out of personalised advertising by visiting{' '}
        <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Google Ads Settings</a>, or
        opt out of some third-party vendors&apos; cookies at{' '}
        <a href="https://www.aboutads.info/choices" target="_blank" rel="noopener noreferrer">www.aboutads.info</a>.
        Learn more in{' '}
        <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">
          how Google uses information from sites that use its services
        </a>.
      </p>
      <h2>Server logs</h2>
      <p>
        Like most websites, our hosting provider may keep basic technical logs (such as IP address, browser type
        and pages visited) for security and to keep the site running. These are not used to identify you.
      </p>
      <h2>Contact</h2>
      <p>For any privacy question, use the contact page.</p>
    </PlainPage>
  );
}
