const encoder = new TextEncoder();

function bytesToBase64(bytes: Uint8Array) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string) {
  try {
    const binary = atob(value);
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  } catch {
    return null;
  }
}

function constantTimeEqual(left: Uint8Array, right: Uint8Array) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left[index] ^ right[index];
  }
  return difference === 0;
}

export async function createCashfreeWebhookSignature(
  timestamp: string,
  rawBody: string,
  secret: string,
) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(timestamp + rawBody),
  );
  return bytesToBase64(new Uint8Array(signature));
}

export async function verifyCashfreeWebhookSignature({
  timestamp,
  rawBody,
  signature,
  secret,
  now = Date.now(),
  maxAgeMs = 5 * 60 * 1000,
}: {
  timestamp: string;
  rawBody: string;
  signature: string;
  secret: string;
  now?: number;
  maxAgeMs?: number;
}) {
  const timestampMs = Number(timestamp);
  if (!Number.isFinite(timestampMs) || Math.abs(now - timestampMs) > maxAgeMs) {
    return false;
  }
  const supplied = base64ToBytes(signature);
  if (!supplied) return false;
  const expected = base64ToBytes(
    await createCashfreeWebhookSignature(timestamp, rawBody, secret),
  );
  return expected ? constantTimeEqual(expected, supplied) : false;
}

export async function sha256Hex(value: string) {
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', encoder.encode(value)),
  );
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function getCashfreeWebhookEventKey(
  idempotencyKey: string | null,
  payloadHash: string,
) {
  return idempotencyKey?.trim() || payloadHash;
}

export function namespaceCashfreeWebhookEventKey(
  eventKey: string,
  environment: 'sandbox' | 'production',
) {
  // Existing sandbox events predate environment namespacing. Retaining their
  // keys prevents a previously processed sandbox delivery from being replayed.
  return environment === 'sandbox' ? eventKey : `PRODUCTION:${eventKey}`;
}
