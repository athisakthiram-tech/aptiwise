import type { Metadata } from 'next';
import { PaymentReturnStatus } from '@/components/payment-return-status';
import { requireAdvisor } from '@/lib/auth';

export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function PaymentReturnPage() {
  await requireAdvisor();
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-16 sm:px-6">
      <PaymentReturnStatus />
    </main>
  );
}
