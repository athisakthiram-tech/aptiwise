import type { Metadata } from 'next';
import { ToolPage } from '@/components/tool-page';
import { PhotoResizeKb } from '@/components/tools/photo-resize-kb';

export const metadata: Metadata = {
  title: 'Resize Photo & Signature to 10 KB, 20 KB, 50 KB – Free',
  description:
    'Reduce a photo or signature to 10 KB, 20 KB, 50 KB or any size for exam, job and government forms. Free, no login, and the image never leaves your phone or computer.',
  alternates: { canonical: '/photo-resize-kb' },
};

const faqs = [
  { q: 'Is my photo uploaded to a server?', a: 'No. The resizing happens inside your browser using your own device. Your photo or signature is never sent to us or anyone else.' },
  { q: 'Why is my file a little smaller than the size I chose?', a: 'The tool makes the clearest image that stays at or under your limit, so a 20 KB target might give 19.4 KB. Forms that ask for "up to 20 KB" accept this.' },
  { q: 'The form needs a minimum size too, like 10 KB to 20 KB. What should I choose?', a: 'Choose the maximum (20 KB). The result will usually land just under it, which is inside the allowed range.' },
  { q: 'Why is the output a JPG?', a: 'Almost every online form accepts JPG/JPEG, and JPG gives the smallest file for photos. Transparent PNG backgrounds become white, which forms also expect for signatures.' },
  { q: 'Can I use it on my phone?', a: 'Yes. Open this page in your phone browser, tap Select image, and pick a photo from your gallery or camera.' },
];

export default function Page() {
  return (
    <ToolPage
      slug="photo-resize-kb"
      title="Resize Photo & Signature to KB"
      intro="Make your photo or signature exactly the file size an online form asks for: 10 KB, 20 KB, 50 KB or any size you need."
      faqs={faqs}
      guide={
        <>
          <h2>How to reduce a photo to 20 KB (or any size)</h2>
          <ol>
            <li>Tap <strong>Select image</strong> and choose the photo or scanned signature.</li>
            <li>Pick the maximum file size the form allows, for example 20 KB.</li>
            <li>If the form also gives a size in pixels or centimetres, choose it in <strong>Size in pixels</strong>, or pick Custom.</li>
            <li>Tap <strong>Resize image</strong>, check the preview, then <strong>Download image</strong> and upload it to the form.</li>
          </ol>
          <h2>Common size rules on Indian forms</h2>
          <p>
            Exam, job and government portals usually ask for a recent colour photo in JPG format with a size limit
            such as 20–50 KB, and a signature in black or blue ink on white paper of around 10–20 KB. Rules differ
            between portals and change from year to year, so always read the official notification for the exact
            pixel size and KB range before you upload.
          </p>
          <h2>Tips for a sharp result</h2>
          <ul>
            <li>Start from a clear, well-lit photo against a plain light background.</li>
            <li>For signatures, sign with a dark pen on plain white paper and crop close to the signature before resizing.</li>
            <li>If the result looks blurry, choose a smaller pixel size: a small sharp image looks better than a large blurry one at the same KB.</li>
            <li>Keep the original photo; you can resize it again for a different form any time.</li>
          </ul>
          <h2>Private by design</h2>
          <p>
            Many &quot;free&quot; resizers upload your ID photo and signature to their servers. This tool works
            entirely in your browser, so your images stay on your device.
          </p>
        </>
      }
    >
      <PhotoResizeKb />
    </ToolPage>
  );
}
