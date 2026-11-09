import { MessageCircle, Phone } from 'lucide-react';
import { telHref, whatsappHref } from '@/lib/phone';

/** Compact Call + WhatsApp icon buttons for list rows (44px tap targets on phones). */
export function ContactIcons({ name, phone }: { name: string; phone: string }) {
  return (
    <span className="flex shrink-0 items-center gap-2">
      <a href={telHref(phone)} className="action-icon" aria-label={`Call ${name}`}>
        <Phone className="size-4" />
      </a>
      <a
        href={whatsappHref(phone)}
        target="_blank"
        rel="noopener noreferrer"
        className="action-icon text-emerald-700 hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-800"
        aria-label={`WhatsApp ${name}`}
      >
        <MessageCircle className="size-4" />
      </a>
    </span>
  );
}
