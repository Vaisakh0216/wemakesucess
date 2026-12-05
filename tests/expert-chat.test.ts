import { describe, expect, it } from 'vitest';
import { whatsappLink } from '../src/components/ExpertChat';

describe('WhatsApp link', () => {
  it('goes to the business number with the request typed in', () => {
    const url = new URL(whatsappLink('Asha K'));
    expect(url.hostname).toBe('wa.me');
    expect(url.pathname).toBe('/919847557668');
    const text = url.searchParams.get('text')!;
    expect(text).toContain('Asha K');
    expect(text).toContain('expert resume writing');
    expect(text).toContain('₹399');
  });
  it('works without a name', () => {
    expect(new URL(whatsappLink()).searchParams.get('text')).toMatch(/^Hi aiBuildCV!/);
  });
});
