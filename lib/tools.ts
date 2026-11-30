export type Tool = {
  slug: string;
  name: string;
  short: string;
  category: 'Money' | 'Business' | 'Photo & documents';
};

/** Every tool on the site. Add a new tool here and it appears on the homepage, footer and sitemap. */
export const tools: Tool[] = [
  {
    slug: 'emi-calculator',
    name: 'EMI Calculator',
    short: 'Monthly EMI, total interest and a year-by-year schedule for home, car and personal loans.',
    category: 'Money',
  },
  {
    slug: 'gst-calculator',
    name: 'GST Calculator',
    short: 'Add or remove GST from any amount, with the CGST, SGST and IGST split, at the new 2025 rates.',
    category: 'Business',
  },
  {
    slug: 'photo-resize-kb',
    name: 'Photo & Signature Resize to KB',
    short: 'Shrink a photo or signature to 10 KB, 20 KB, 50 KB or any size for government and exam forms.',
    category: 'Photo & documents',
  },
];

export const toolBySlug = (slug: string) => tools.find((t) => t.slug === slug);
