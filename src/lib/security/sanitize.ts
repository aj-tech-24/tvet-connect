import { NextResponse } from 'next/server';

export class InputValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'InputValidationError';
    this.status = status;
  }
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_REGEX = /^[^\s@<>(),;:"[\]\\]+@[^\s@<>(),;:"[\]\\]+\.[^\s@<>(),;:"[\]\\]{2,}$/i;

// Prototype pollution and NoSQL operator keys (MongoDB / JSON-query operators)
const FORBIDDEN_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
  '$where',
  '$ne',
  '$gt',
  '$gte',
  '$lt',
  '$lte',
  '$in',
  '$nin',
  '$or',
  '$and',
  '$not',
  '$nor',
  '$regex',
  '$options',
  '$exists',
  '$expr',
  '$elemMatch',
  '$function',
  '$accumulator',
  '$set',
  '$unset',
  '$push',
  '$pull',
  '$inc',
  '$rename',
  '$jsonSchema',
]);

// Suspicious NoSQL operator notation in raw query-string values
const NOSQL_STRING_OPERATOR_REGEX =
  /\{\s*"?\$(?:where|ne|gt|gte|lt|lte|in|nin|or|and|not|nor|regex|exists|expr|function|elemMatch)"?\s*:/i;

// Strip null bytes and dangerous ASCII control characters (preserve \t, \n, \r)
const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function stripControlChars(input: string): string {
  return input.replace(CONTROL_CHARS_REGEX, '');
}

/**
 * Escapes PostgreSQL LIKE/ILIKE wildcards (%, _, \) so user search text
 * cannot inject wildcard DoS patterns. Use with `ILIKE $N ESCAPE '\'`.
 */
export function escapeLikePattern(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/**
 * Recursively checks and sanitizes any JSON payload:
 * - Rejects NoSQL operator keys (`$...`) and prototype pollution keys (`__proto__`, `constructor`, `prototype`)
 * - Strips null bytes and control characters from strings
 * - Enforces max nesting depth and key counts to prevent JSON DoS
 */
export function sanitizeJsonValue(
  value: unknown,
  depth = 0,
  maxDepth = 10
): unknown {
  if (depth > maxDepth) {
    throw new InputValidationError('Input payload exceeds maximum nesting depth.');
  }

  if (value === null || value === undefined) return value;

  if (typeof value === 'string') {
    const cleaned = stripControlChars(value);
    if (NOSQL_STRING_OPERATOR_REGEX.test(cleaned)) {
      throw new InputValidationError('Disallowed query operator syntax detected in input.');
    }
    return cleaned;
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new InputValidationError('Invalid numeric value in payload.');
    }
    return value;
  }

  if (typeof value === 'boolean') return value;

  if (Array.isArray(value)) {
    if (value.length > 5000) {
      throw new InputValidationError('Payload array exceeds maximum allowed size.');
    }
    return value.map((item) => sanitizeJsonValue(item, depth + 1, maxDepth));
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length > 200) {
      throw new InputValidationError('Payload object contains too many fields.');
    }
    const cleanObj: Record<string, unknown> = Object.create(null);
    for (const [key, val] of entries) {
      if (
        FORBIDDEN_KEYS.has(key) ||
        key.startsWith('$') ||
        key.includes('\u0000')
      ) {
        throw new InputValidationError(`Disallowed field key "${key}" detected.`);
      }
      cleanObj[key] = sanitizeJsonValue(val, depth + 1, maxDepth);
    }
    return cleanObj;
  }

  throw new InputValidationError('Unsupported value type in input payload.');
}

/**
 * Safely reads, size-checks, parses, and NoSQL/prototype-sanitizes a JSON request body.
 */
export async function parseSafeJsonBody<T extends Record<string, any> = Record<string, any>>(
  request: Request,
  maxBytes = 128 * 1024
): Promise<T> {
  const contentLength = request.headers.get('content-length');
  if (contentLength && Number(contentLength) > maxBytes) {
    throw new InputValidationError('Request payload is too large.', 413);
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    throw new InputValidationError('Unable to read request body.');
  }

  if (rawText.length > maxBytes) {
    throw new InputValidationError('Request payload is too large.', 413);
  }

  if (!rawText.trim()) {
    throw new InputValidationError('Request body cannot be empty.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new InputValidationError('Invalid JSON request body.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new InputValidationError('Request body must be a JSON object.');
  }

  return sanitizeJsonValue(parsed) as T;
}

/**
 * Rejects non-primitive values (preventing NoSQL object-injection like `{ "$ne": "" }`)
 * and returns a trimmed, control-char-stripped, length-capped string.
 */
export function sanitizeString(
  val: unknown,
  maxLen = 255,
  fieldLabel = 'Input'
): string {
  if (val === undefined || val === null) return '';
  if (typeof val === 'object') {
    throw new InputValidationError(`${fieldLabel} must be a text value.`);
  }
  const str = stripControlChars(String(val)).trim();
  if (NOSQL_STRING_OPERATOR_REGEX.test(str)) {
    throw new InputValidationError(`${fieldLabel} contains disallowed operator syntax.`);
  }
  return str.slice(0, maxLen);
}

export function sanitizeOptionalString(
  val: unknown,
  maxLen = 255,
  fieldLabel = 'Input'
): string | null {
  const cleaned = sanitizeString(val, maxLen, fieldLabel);
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Sanitizes URL search/filter text and rejects NoSQL operator injection probes.
 */
export function sanitizeSearchQuery(val: string | null, maxLen = 120): string {
  if (!val) return '';
  const cleaned = stripControlChars(val).trim().slice(0, maxLen);
  if (NOSQL_STRING_OPERATOR_REGEX.test(cleaned)) {
    throw new InputValidationError('Disallowed query syntax in search parameter.');
  }
  return cleaned;
}

/**
 * Sanitizes query parameter names & values at the edge/middleware layer
 * against NoSQL operator keys (`param[$ne]=1`) and oversized queries.
 */
export function validateSearchParams(searchParams: URLSearchParams): string | null {
  let count = 0;
  for (const [key, value] of searchParams.entries()) {
    count += 1;
    if (count > 30) {
      return 'Too many query parameters.';
    }
    if (
      key.length > 64 ||
      key.startsWith('$') ||
      key.includes('[$') ||
      FORBIDDEN_KEYS.has(key) ||
      key.includes('__proto__') ||
      key.includes('constructor')
    ) {
      return 'Disallowed query parameter name.';
    }
    if (value.length > 512) {
      return 'Query parameter exceeds maximum length.';
    }
    if (value.includes('\u0000') || NOSQL_STRING_OPERATOR_REGEX.test(value)) {
      return 'Disallowed operator syntax in query parameter.';
    }
  }
  return null;
}

/**
 * Strictly validates an RFC 4122 UUID. Returns null if empty/absent;
 * throws InputValidationError (400) if present but invalid.
 */
export function sanitizeUuid(
  val: unknown,
  fieldLabel = 'ID',
  required = false
): string | null {
  if (val === undefined || val === null || val === '') {
    if (required) {
      throw new InputValidationError(`${fieldLabel} is required.`);
    }
    return null;
  }
  if (typeof val !== 'string') {
    throw new InputValidationError(`Invalid ${fieldLabel}.`);
  }
  const trimmed = val.trim();
  if (!UUID_REGEX.test(trimmed)) {
    throw new InputValidationError(`Invalid ${fieldLabel} format.`);
  }
  return trimmed;
}

/**
 * Strictly validates an ISO date (`YYYY-MM-DD`). Accepts ISO timestamps by extracting the date prefix.
 */
export function sanitizeIsoDate(
  val: unknown,
  fieldLabel = 'Date',
  required = false
): string | null {
  if (val === undefined || val === null || val === '') {
    if (required) {
      throw new InputValidationError(`${fieldLabel} is required.`);
    }
    return null;
  }
  if (typeof val !== 'string') {
    throw new InputValidationError(`Invalid ${fieldLabel}.`);
  }
  const datePart = stripControlChars(val).trim().split('T')[0];
  if (!ISO_DATE_REGEX.test(datePart) || Number.isNaN(Date.parse(`${datePart}T00:00:00Z`))) {
    throw new InputValidationError(`Invalid ${fieldLabel} format (expected YYYY-MM-DD).`);
  }
  return datePart;
}

/**
 * Strictly validates an email address.
 */
export function sanitizeEmail(val: unknown, required = true): string {
  const cleaned = sanitizeString(val, 254, 'Email').toLowerCase();
  if (!cleaned) {
    if (required) throw new InputValidationError('Email is required.');
    return '';
  }
  if (!EMAIL_REGEX.test(cleaned)) {
    throw new InputValidationError('Please enter a valid email address.');
  }
  return cleaned;
}

/**
 * Strictly validates a bounded finite number (e.g. coordinates).
 */
export function sanitizeNumber(
  val: unknown,
  opts: { min: number; max: number; fieldLabel?: string }
): number | null {
  if (val === undefined || val === null || val === '') return null;
  if (typeof val === 'object' || typeof val === 'boolean') {
    throw new InputValidationError(`Invalid ${opts.fieldLabel || 'number'}.`);
  }
  const num = Number(val);
  if (!Number.isFinite(num) || num < opts.min || num > opts.max) {
    throw new InputValidationError(
      `${opts.fieldLabel || 'Value'} must be between ${opts.min} and ${opts.max}.`
    );
  }
  return num;
}

/**
 * Strictly validates pagination parameters (`page` and `limit`) so they are
 * always safe positive integers suitable for parameterized SQL `LIMIT $N OFFSET $M`.
 */
export function sanitizePagination(
  searchParams: URLSearchParams,
  opts: { defaultLimit?: number; maxLimit?: number } = {}
): { page: number; limit: number; offset: number } {
  const defaultLimit = opts.defaultLimit ?? 500;
  const maxLimit = opts.maxLimit ?? 2000;

  const rawPage = Number.parseInt(searchParams.get('page') || '1', 10);
  const rawLimit = Number.parseInt(
    searchParams.get('limit') || String(defaultLimit),
    10
  );

  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.min(rawPage, 10000) : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(rawLimit, maxLimit)
      : defaultLimit;

  return { page, limit, offset: (page - 1) * limit };
}

/**
 * Validates a string against an explicit allowlist.
 */
export function sanitizeEnum<T extends string>(
  val: unknown,
  allowed: readonly T[],
  fallback?: T,
  fieldLabel = 'Value'
): T {
  const str = sanitizeString(val, 64, fieldLabel);
  if (!str && fallback !== undefined) return fallback;
  if ((allowed as readonly string[]).includes(str)) {
    return str as T;
  }
  if (fallback !== undefined && !val) return fallback;
  throw new InputValidationError(
    `Invalid ${fieldLabel}. Allowed values: ${allowed.join(', ')}.`
  );
}

/**
 * Builds a clean JSON error response, returning 400/413 for InputValidationError
 * and hiding internal DB details on unexpected 500 errors.
 */
export function handleApiError(
  error: unknown,
  fallbackMessage = 'Request failed',
  conflictMessage?: string
): NextResponse {
  if (error instanceof InputValidationError) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: error.status }
    );
  }

  const errObj = error as { code?: string; message?: string };
  if (errObj?.code === '23505' && conflictMessage) {
    return NextResponse.json(
      { success: false, error: conflictMessage },
      { status: 409 }
    );
  }
  if (errObj?.code === '22P02' || errObj?.code === '22007') {
    return NextResponse.json(
      { success: false, error: 'Invalid input format.' },
      { status: 400 }
    );
  }

  console.error(fallbackMessage, error);
  return NextResponse.json(
    { success: false, error: fallbackMessage },
    { status: 500 }
  );
}
