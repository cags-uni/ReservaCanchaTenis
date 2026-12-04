import React from 'react';
import { generateWhatsAppLink, isValidWhatsAppNumber } from '@/lib/whatsappUtils';

interface WhatsAppButtonProps {
  /** Customer phone in any supported format ("+51987654321", "987654321") */
  phone: string;
  /** Message pre-filled in the chat */
  message: string;
  /** Who the message is for, used for the accessible name */
  recipientName?: string;
  label?: string;
  className?: string;
}

/**
 * Link that opens a WhatsApp chat with the customer in a new tab.
 * Renders nothing when the phone cannot be used with WhatsApp (empty, too
 * short...), for example on blocked slots.
 */
const WhatsAppButton: React.FC<WhatsAppButtonProps> = ({
  phone,
  message,
  recipientName,
  label = 'WhatsApp',
  className = '',
}) => {
  if (!isValidWhatsAppNumber(phone)) return null;

  return (
    <a
      href={generateWhatsAppLink(phone, message)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={
        recipientName
          ? `Escribir por WhatsApp a ${recipientName} (se abre en una pesta\u00f1a nueva)`
          : 'Escribir por WhatsApp (se abre en una pesta\u00f1a nueva)'
      }
      onClick={(e) => e.stopPropagation()}
      className={`inline-flex items-center gap-1.5 rounded-lg border border-green-200 bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700 transition-colors hover:bg-green-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500 ${className}`}
    >
      <svg
        className="h-3.5 w-3.5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M21 11.5a8.5 8.5 0 01-12.6 7.4L3 20.5l1.6-5A8.5 8.5 0 1121 11.5z" />
      </svg>
      {label}
    </a>
  );
};

export default WhatsAppButton;