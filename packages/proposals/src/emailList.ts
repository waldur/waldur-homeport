/**
 * The addresses of a comma-separated email list, as the backend reads one
 * (`parse_email_list`): blanks dropped, and a repeat, compared without case,
 * kept once in its first spelling.
 */
export const splitEmailList = (value: string | null | undefined): string[] => {
  const emails = new Map<string, string>();
  for (const entry of (value ?? '').split(',')) {
    const email = entry.trim();
    if (email && !emails.has(email.toLowerCase())) {
      emails.set(email.toLowerCase(), email);
    }
  }
  return Array.from(emails.values());
};
