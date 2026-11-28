/**
 * What people type as the name of a team or of themselves. Safe to import from
 * pages.
 */

// control characters, and runs of spaces, would make look-alike names
export const tidyName = (text: string) => text.replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim();
