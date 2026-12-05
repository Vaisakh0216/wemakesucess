import { expertPriceLabel, WHATSAPP_NUMBER } from '../config';

const waBase = () => `https://wa.me/${WHATSAPP_NUMBER.replace(/\D/g, '')}`;

/** wa.me link to the business WhatsApp with a short hello already typed in. */
export function whatsappLink(name = '') {
  const who = name.trim() ? `Hi, I'm ${name.trim()}.` : 'Hi aiBuildCV!';
  const text = `${who} I'd like the expert resume writing service (${expertPriceLabel}) from aiBuildCV.`;
  return `${waBase()}?text=${encodeURIComponent(text)}`;
}

/** Opens WhatsApp from anywhere on the page (for example the expert writing card in Pricing). */
export const openExpertChat = () => window.open(whatsappLink(), '_blank', 'noopener');

/** Floating WhatsApp button with an always-visible "Get expert CV writing service!" label; opens the business WhatsApp. */
export function ExpertChat() {
  return (
    <a className="wa-float" href={whatsappLink()} target="_blank" rel="noopener noreferrer" aria-label="Get expert CV writing service on WhatsApp">
      <span className="wa-label" aria-hidden="true">
        Get expert CV writing service!
      </span>
      <span className="wa-fab" aria-hidden="true">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path
          fill="currentColor"
          d="M16.04 3C9.4 3 4 8.36 4 14.97c0 2.11.56 4.17 1.62 5.99L4 27l6.2-1.6a12.1 12.1 0 0 0 5.83 1.48h.01C22.67 26.88 28 21.52 28 14.91 28 8.36 22.67 3 16.04 3Zm0 21.85h-.01a10 10 0 0 1-5.1-1.39l-.37-.22-3.68.95.98-3.57-.24-.37a9.86 9.86 0 0 1-1.52-5.27c0-5.5 4.49-9.97 10-9.97 2.67 0 5.17 1.04 7.06 2.92a9.88 9.88 0 0 1 2.92 7.05c0 5.5-4.49 9.87-10.04 9.87Zm5.48-7.4c-.3-.15-1.78-.87-2.05-.97-.28-.1-.48-.15-.68.15-.2.3-.78.97-.95 1.17-.18.2-.35.22-.65.08-.3-.15-1.27-.47-2.42-1.49a9.03 9.03 0 0 1-1.67-2.07c-.18-.3-.02-.46.13-.61.14-.13.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.58c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.48.71.31 1.27.49 1.7.63.72.22 1.37.19 1.88.12.58-.09 1.78-.73 2.03-1.43.25-.7.25-1.3.18-1.43-.08-.12-.28-.2-.58-.35Z"
        />
      </svg>
      </span>
    </a>
  );
}
