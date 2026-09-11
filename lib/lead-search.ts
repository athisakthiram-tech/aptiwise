export function filterLeads<T extends { name: string; phone: string }>(
  leads: T[],
  search: string,
): T[] {
  const query = search.trim().toLocaleLowerCase('en-IN');
  if (!query) return leads;
  const digits = query.replace(/\D/g, '');
  const phoneQuery = /^[+()\-\s\d]+$/.test(query) && digits.length > 0;
  return leads.filter(
    (lead) =>
      lead.name.toLocaleLowerCase('en-IN').includes(query) ||
      lead.phone.toLocaleLowerCase('en-IN').includes(query) ||
      (phoneQuery && lead.phone.replace(/\D/g, '').includes(digits)),
  );
}
