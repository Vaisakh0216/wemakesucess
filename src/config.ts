/**
 * Legal pages (terms, privacy, refunds, delivery, contact) are switched off for now.
 * To bring them back: move legal-pages/ to public/legal/, fill in the {{...}}
 * placeholders, set this to true, and add "legal/" back to the rewrite in vercel.json.
 */
export const SHOW_LEGAL = false;

/**
 * Email sign-in link (Supabase magic link) is switched off for now; only Google sign-in shows.
 * To bring it back, set this to true. The code in cloud.ts and Login.tsx is kept.
 */
export const SHOW_EMAIL_LOGIN = false;

/** Price in rupees for one PDF unlock. Server-side code must use its own copy; never trust the client. */
export const PRICE_INR = 299;
export const priceLabel = `₹${PRICE_INR}`;

export { SHOW_COVER_LETTERS } from './shared/features';

/** Cover letter price in rupees (server has its own copy). */
export const COVER_PRICE_INR = 99;
export const coverPriceLabel = `₹${COVER_PRICE_INR}`;
