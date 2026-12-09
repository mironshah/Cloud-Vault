export interface SharedPerson {
  label: string;
  initials: string;
}

const getInitials = (value: string): string => {
  const cleaned = value.trim();
  if (!cleaned) return 'S';

  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }

  return words
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();
};

export const getSharedPeople = (permissions: any[] = []): SharedPerson[] => {
  const uniquePeople: SharedPerson[] = [];
  const seen = new Set<string>();

  for (const permission of permissions) {
    const label = permission?.email || permission?.user_email || permission?.full_name || permission?.user_id || 'Shared';
    const key = String(label).trim().toLowerCase();

    if (!key || seen.has(key)) continue;

    seen.add(key);
    uniquePeople.push({
      label,
      initials: getInitials(label),
    });
  }

  return uniquePeople.slice(0, 3);
};
