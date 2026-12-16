/** Two letters for the avatar: from the name, else the email. */
export function userInitials(user?: { name?: string | null; email?: string | null } | null): string {
  const words = user?.name?.trim().split(/\s+/).filter(Boolean) ?? [];
  const text =
    words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] || user?.email || '??').slice(0, 2);
  return text.toUpperCase();
}
