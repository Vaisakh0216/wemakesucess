// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
});

const RID = '3f2b8c1e-5d4a-4b6f-9e2d-1a2b3c4d5e6f';

describe('a purchase covers one resume design', () => {
  it('covers only the design bought, and keeps every design bought', async () => {
    const p = await import('../src/payments');
    p.saveUnlock({ rid: RID, orderId: 'order_A', token: 't1', tpl: 'modern' });
    expect(p.unlockFor(RID, 'modern')?.orderId).toBe('order_A');
    expect(p.unlockFor(RID, 'classic')).toBeNull();
    p.saveUnlock({ rid: RID, orderId: 'order_B', token: 't2', tpl: 'classic' });
    expect(p.unlockFor(RID, 'classic')?.orderId).toBe('order_B');
    expect(p.unlockFor(RID, 'modern')?.orderId).toBe('order_A');
    expect(p.paidTemplates(RID).sort()).toEqual(['classic', 'modern']);
    // The same order saved again (e.g. from the account) is kept once.
    p.saveUnlock({ rid: RID, orderId: 'order_A', token: 't1', tpl: 'modern' });
    expect(p.purchasesFor(RID)).toHaveLength(2);
  });
  it('binds an older purchase (no design) to the design the resume has when first seen', async () => {
    const p = await import('../src/payments');
    p.saveUnlock({ rid: RID, orderId: 'order_OLD', token: 't' });
    expect(p.unlockFor(RID, 'executive')).not.toBeNull();
    expect(p.bindLegacyPurchases(RID, 'compact')).toBe(true);
    expect(p.unlockFor(RID, 'compact')?.orderId).toBe('order_OLD');
    expect(p.unlockFor(RID, 'executive')).toBeNull();
    expect(p.bindLegacyPurchases(RID, 'executive')).toBe(false);
  });
  it('reads the account copy with several purchases', async () => {
    const p = await import('../src/payments');
    p.saveUnlock({ rid: RID, orderId: 'order_A', token: 't1', tpl: 'modern', more: [{ rid: RID, orderId: 'order_B', token: 't2', tpl: 'classic' }] });
    expect(p.paidTemplates(RID).sort()).toEqual(['classic', 'modern']);
    expect(p.loadUnlock(RID)?.more).toBeUndefined();
  });
});
