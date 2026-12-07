// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const admin = vi.hoisted(() => ({ yes: false }));
vi.mock('../src/cloud', () => ({ isAdmin: async () => admin.yes }));

beforeEach(() => {
  localStorage.clear();
  admin.yes = false;
  vi.resetModules();
});

describe('one unpaid resume at a time', () => {
  it('lets the first resume start, then blocks a second until the first is bought', async () => {
    const { createDoc, createCover } = await import('../src/docs');
    const { saveUnlock } = await import('../src/payments');
    const { resumeBlocker, limitPath } = await import('../src/limit');
    expect(await resumeBlocker()).toBeNull();

    const a = createDoc();
    createCover(); // cover letters are sold separately and never count
    const blocker = await resumeBlocker();
    expect(blocker?.id).toBe(a.id);
    expect(limitPath(blocker!)).toBe(`/app?limit=${a.id}`);

    saveUnlock({ rid: a.id, orderId: 'order_1', token: 't' });
    expect(await resumeBlocker()).toBeNull();
  });

  it('frees the slot when the unpaid resume is deleted', async () => {
    const { createDoc, deleteDoc } = await import('../src/docs');
    const { resumeBlocker } = await import('../src/limit');
    const a = createDoc();
    deleteDoc(a.id);
    expect(await resumeBlocker()).toBeNull();
  });

  it('never blocks a super admin', async () => {
    admin.yes = true;
    const { createDoc } = await import('../src/docs');
    const { resumeBlocker, unpaidResume } = await import('../src/limit');
    const a = createDoc();
    expect(unpaidResume()?.id).toBe(a.id);
    expect(await resumeBlocker()).toBeNull();
  });
});
