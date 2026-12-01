import { describe, expect, it } from 'vitest';
import { whatsappLink } from '../src/components/ExpertChat';

describe('expert chat WhatsApp link', () => {
  it('prefills the name, the service and the price', () => {
    const url = new URL(whatsappLink('Asha K'));
    expect(url.hostname).toBe('wa.me');
    const text = url.searchParams.get('text')!;
    expect(text).toContain('Asha K');
    expect(text).toContain('expert resume writing');
    expect(text).toContain('₹599');
  });
});
