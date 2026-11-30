/**
 * Cover letters are switched off for now because the feature is not finished.
 * Shared by the browser and the server, so one switch hides every entry point
 * (/cover editor, My Documents tab and menu item, ₹99 pricing card) and makes
 * the server refuse new ₹99 cover letter orders and AI cover letter drafts.
 *
 * To bring them back, set this to true. Nothing else was deleted: the editor,
 * renderer, prices and payment code are all still in place.
 */
export const SHOW_COVER_LETTERS = false;
