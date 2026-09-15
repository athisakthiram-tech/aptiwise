import 'server-only';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type VerifiedAuth = {
  getUser(): PromiseLike<{ data: { user: { id: string } | null }; error: unknown }>;
};

export async function isOwner(
  auth: VerifiedAuth,
  ownerId: string | undefined = process.env.OWNER_USER_ID,
): Promise<boolean> {
  if (!ownerId || !uuid.test(ownerId)) return false;
  try {
    const { data, error } = await auth.getUser();
    return !error && !!data.user && data.user.id.toLowerCase() === ownerId.toLowerCase();
  } catch {
    return false;
  }
}

// An explicit empty string means the owner reviewed exclusions and chose none.
export function analyticsExclusions(value: string | undefined): Set<string> {
  if (value === undefined) throw new Error('Analytics exclusions must be configured.');
  const ids = value.split(',').map((id) => id.trim()).filter(Boolean);
  if (ids.some((id) => !uuid.test(id))) throw new Error('Invalid analytics exclusion configuration.');
  return new Set(ids.map((id) => id.toLowerCase()));
}
