export const CONTACT_EMAIL_PLACEHOLDER = "TODO-contact@example.com";

/** One address for the privacy page. Unset stays the visible placeholder. */
export function contactEmail(): string {
  const configured = process.env.PRIZE_SCOUT_CONTACT_EMAIL?.trim() ?? "";
  return configured || CONTACT_EMAIL_PLACEHOLDER;
}

export function contactEmailIsPlaceholder(email = contactEmail()): boolean {
  return email === CONTACT_EMAIL_PLACEHOLDER;
}
