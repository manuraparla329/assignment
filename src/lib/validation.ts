// Validation constants mirrored verbatim from firebase-blueprint.json & firestore.rules
export const LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  TIME_PATTERN: /^([01]\d|2[0-3]):[0-5]\d$/,
  DISPLAY_NAME_MAX: 120,
  EMAIL_MAX: 200,
  SUBJECT_NAME_MAX: 100,
  SUBJECT_CODE_MAX: 24,
  NOTES_MAX: 1000,
  TASK_TITLE_MAX: 160,
  TASK_NOTES_MAX: 2000,
  DUE_DATE_MAX: 40,
  LOCATION_MAX: 100,
  REMINDER_MSG_MAX: 500,
  APPROVAL_TITLE_MAX: 160,
  APPROVAL_SUMMARY_MAX: 1000,
  EMAIL_SUBJECT_MAX: 200,
  EMAIL_BODY_MAX: 4000,
  CHAT_CONTENT_MAX: 12000,
  URL_MAX: 500,
  SOURCE_SUMMARY_MAX: 1500,
  ARRAY_MAX: 10,
} as const;

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, LIMITS.ID_MAX);
  return cleaned || `id_${Date.now()}`;
}

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return sanitizeId(`${prefix}_${Date.now()}_${rand}`);
}

export function clampStr(val: unknown, max: number): string {
  return String(val ?? '').trim().slice(0, max);
}

export function clampInt(val: unknown, min: number, max: number, fallback = 0): number {
  const num = Math.round(Number(val));
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

export function sanitizeTimeHHMM(val: unknown, fallback: string): string {
  const s = String(val ?? '').trim();
  return LIMITS.TIME_PATTERN.test(s) ? s : fallback;
}

export function isValidEmail(val: string): boolean {
  return val.length >= 3 && val.length <= LIMITS.EMAIL_MAX && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
}

export function safeUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
