export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

export function isAdminRole(role?: string | null): boolean {
  if (!role) return false;
  return role === 'admin' || role === 'ADMIN';
}

export function isPharmacyOrAdmin(role?: string | null): boolean {
  return role === 'PHARMACY_STUDENT' || isAdminRole(role);
}

export const SAFE_USER_COLUMNS =
  'id, email, name, username, role, avatar_url, avatar_updated_at, description, status, locked_until, created_at, updated_at';

export const PUBLIC_USER_COLUMNS =
  'id, name, username, role, avatar_url, description, created_at';

export const AVATAR_COOLDOWN_DAYS = 7;
export const AVATAR_COOLDOWN_MS = AVATAR_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
