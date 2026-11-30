import type { Metadata } from 'next';
import { ToolPage } from '@/components/tool-page';
import { EmiCalculator } from '@/components/tools/emi-calculator';

export const metadata: Metadata = {
  title: 'EMI Calculator – Home, Car & Personal Loan EMI (Free)',
  description:
    'Free EMI calculator for India. Find your monthly EMI, total interest and a year-by-year repayment schedule for home, car and personal loans. No login needed.',
  alternates: { canonical: '/emi-calculator' },
};

const faqs = [
  { q: 'How is EMI calculated?', a: 'EMI = P × r × (1 + r)^n ÷ ((1 + r)^n − 1), where P is the loan amount, r is the monthly interest rate (yearly rate ÷ 12 ÷ 100) and n is the number of monthly instalments.' },
  { q: 'Does a longer tenure reduce my EMI?', a: 'Yes, the monthly EMI goes down, but you pay much more interest in total because you borrow the money for longer. Compare the total interest figure before choosing.' },
  { q: 'Is this calculator accurate for my bank?', a: 'It uses the standard reducing-balance formula that Indian banks use. Your actual EMI can differ slightly because of processing fees, insurance added to the loan, or the exact date of the first instalment.' },
  { q: 'Does part-prepayment help?', a: 'Paying extra towards the principal early in the loan cuts the interest the most, because in the first years most of each EMI goes to interest.' },
];

export default function Page() {
  return (
    <ToolPage
      slug="emi-calculator"
      title="EMI Calculator"
      intro="Enter the loan amount, interest rate and tenure to see your monthly EMI, the total interest you will pay, and how the balance falls each year."
      faqs={faqs}
      guide={
        <>
          <h2>What is an EMI?</h2>
          <p>
            An EMI (Equated Monthly Instalment) is the fixed amount you pay your bank every month until a loan is
            closed. Each EMI has two parts: interest on the money you still owe, and a repayment of the principal.
            In the early years most of the EMI goes to interest; towards the end, most of it reduces the principal.
            The schedule above shows exactly how that changes year by year.
          </p>
          <h2>The EMI formula</h2>
          <p>
            Banks in India use the reducing-balance method: <code>EMI = P × r × (1+r)^n ÷ ((1+r)^n − 1)</code>.
            Here <strong>P</strong> is the loan amount, <strong>r</strong> is the monthly rate (for 9% a year,
            r = 9 ÷ 12 ÷ 100 = 0.0075) and <strong>n</strong> is the number of months. For a ₹10 lakh loan at 9% for
            10 years, the EMI comes to about ₹12,668.
          </p>
          <h2>How to use this calculator</h2>
          <ol>
            <li>Type the amount you plan to borrow, or tap a preset for a typical home, car or personal loan.</li>
            <li>Enter the yearly interest rate your bank offered.</li>
            <li>Choose the tenure in years or months.</li>
            <li>Read your EMI, total interest and total payment. Open the schedule to see the balance each year.</li>
          </ol>
          <h2>Tips to pay less interest</h2>
          <ul>
            <li>Choose the shortest tenure whose EMI you can comfortably afford.</li>
            <li>Compare rates between banks; even 0.5% less on a home loan saves lakhs over 20 years.</li>
            <li>Make part-prepayments early, when a bonus or extra income comes in.</li>
            <li>Keep EMIs within roughly 40% of your monthly take-home pay.</li>
          </ul>
        </>
      }
    >
      <EmiCalculator />
    </ToolPage>
  );
}
