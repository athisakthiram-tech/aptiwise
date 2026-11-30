import type { Metadata } from 'next';
import { ToolPage } from '@/components/tool-page';
import { GstCalculator } from '@/components/tools/gst-calculator';

export const metadata: Metadata = {
  title: 'GST Calculator – Add or Remove GST (New 5%, 18%, 40% Rates)',
  description:
    'Free GST calculator for India. Add GST to a price or remove it from a GST-inclusive amount, with the CGST, SGST and IGST split at the new GST 2.0 rates.',
  alternates: { canonical: '/gst-calculator' },
};

const faqs = [
  { q: 'What are the GST rates now?', a: 'Since 22 September 2025 (GST 2.0), most goods and services fall in two main slabs, 5% and 18%, with a special 40% rate for luxury and sin goods. Some items are nil-rated, and gold and jewellery use 3%. Always check the rate for your exact item or HSN code.' },
  { q: 'How do I remove GST from a total price?', a: 'Divide the total by (1 + rate ÷ 100). For ₹1,180 at 18%, the price before GST is 1,180 ÷ 1.18 = ₹1,000 and the GST is ₹180.' },
  { q: 'When do I charge CGST and SGST instead of IGST?', a: 'When the seller and buyer are in the same state, the GST is split equally into CGST and SGST. When the sale goes to another state, the full rate is charged as IGST.' },
  { q: 'Is this calculator valid for filing returns?', a: 'It is accurate for working out amounts, but it is not tax advice. For filing, confirm the rate and rules with your accountant or the GST portal.' },
];

export default function Page() {
  return (
    <ToolPage
      slug="gst-calculator"
      title="GST Calculator"
      intro="Add GST to a price or take it out of a GST-inclusive bill. See the CGST, SGST or IGST split instantly."
      faqs={faqs}
      guide={
        <>
          <h2>How to use the GST calculator</h2>
          <ol>
            <li>Choose <strong>Add GST</strong> if your price does not include tax yet, or <strong>Remove GST</strong> if you have a final bill amount.</li>
            <li>Enter the amount and tap the GST rate.</li>
            <li>Pick whether the sale is within your state or to another state.</li>
            <li>Read the price before GST, the tax split and the final price.</li>
          </ol>
          <h2>GST formulas</h2>
          <table>
            <thead><tr><th>You want to</th><th>Formula</th><th>Example at 18%</th></tr></thead>
            <tbody>
              <tr><td>Add GST</td><td>GST = price × rate ÷ 100</td><td>₹1,000 + ₹180 = ₹1,180</td></tr>
              <tr><td>Remove GST</td><td>Base = total ÷ (1 + rate ÷ 100)</td><td>₹1,180 ÷ 1.18 = ₹1,000</td></tr>
            </tbody>
          </table>
          <h2>GST rate slabs after GST 2.0</h2>
          <p>
            From 22 September 2025, the GST Council replaced the old 5%, 12%, 18% and 28% slabs with a simpler
            structure. Most everyday goods moved to <strong>5%</strong>, most other goods and services are at
            <strong> 18%</strong>, and a special <strong>40%</strong> rate applies to items such as tobacco
            products and luxury cars. A few items are nil-rated, and gold and jewellery stay at 3%.
          </p>
          <h2>CGST, SGST and IGST in simple words</h2>
          <p>
            For a sale inside one state, half of the GST goes to the central government (CGST) and half to the state
            (SGST). At 18%, that is 9% + 9%. For a sale to a customer in another state, the full 18% is charged as
            IGST. The customer pays the same total either way.
          </p>
        </>
      }
    >
      <GstCalculator />
    </ToolPage>
  );
}
