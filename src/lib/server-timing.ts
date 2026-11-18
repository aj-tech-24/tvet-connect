import { NextResponse } from 'next/server';
import { brotliCompressSync, gzipSync, constants as zlibConstants } from 'zlib';

export interface ServerTimingMetrics {
  auth_ms?: number;
  db_ms?: number;
  cache_status?: 'HIT' | 'MISS' | 'STALE';
  payload_kb?: number;
  raw_kb?: number;
  custom?: { name: string; dur?: number; desc?: string }[];
}

function computeFastWeakEtag(str: string): string {
  let hash = 2166136261;
  const step = Math.max(1, Math.floor(str.length / 512));
  for (let i = 0; i < str.length; i += step) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `W/"${str.length.toString(16)}-${(hash >>> 0).toString(16)}"`;
}

export function buildServerTimingHeader(metrics: ServerTimingMetrics): string {
  const parts: string[] = [];

  if (metrics.auth_ms !== undefined) {
    parts.push(`auth;dur=${metrics.auth_ms.toFixed(1)}`);
  }
  if (metrics.db_ms !== undefined) {
    parts.push(`db;dur=${metrics.db_ms.toFixed(1)}`);
  }
  if (metrics.cache_status) {
    parts.push(`cache;desc="${metrics.cache_status}"`);
  }
  if (metrics.payload_kb !== undefined) {
    parts.push(`payload;desc="${metrics.payload_kb.toFixed(2)}KB"`);
  }
  if (metrics.custom) {
    for (const c of metrics.custom) {
      if (c.dur !== undefined) {
        parts.push(`${c.name};dur=${c.dur.toFixed(1)}`);
      } else if (c.desc) {
        parts.push(`${c.name};desc="${c.desc}"`);
      }
    }
  }

  return parts.join(', ');
}

export function timedJsonResponse<T = any>(
  body: T,
  metrics: ServerTimingMetrics,
  init?: ResponseInit,
  request?: Request
): NextResponse {
  const jsonString = JSON.stringify(body);
  const rawBuffer = Buffer.from(jsonString, 'utf8');
  const rawKb = rawBuffer.byteLength / 1024;
  const etag = computeFastWeakEtag(jsonString);

  // Return instant 304 Not Modified when client cache ETag matches
  if (request) {
    const ifNoneMatch = request.headers.get('if-none-match');
    if (ifNoneMatch && ifNoneMatch === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: etag,
          'Vary': 'Accept-Encoding',
          ...(init?.headers || {}),
        },
      });
    }
  }

  let outputBuffer: Buffer = rawBuffer;
  let contentEncoding: string | null = null;

  // Compress API payloads > 1KB using Brotli (quality 4) or Gzip
  if (request && rawBuffer.byteLength > 1024) {
    const acceptEncoding = request.headers.get('accept-encoding') || '';
    try {
      if (acceptEncoding.includes('br')) {
        outputBuffer = brotliCompressSync(rawBuffer, {
          params: {
            [zlibConstants.BROTLI_PARAM_QUALITY]: 4,
          },
        });
        contentEncoding = 'br';
      } else if (acceptEncoding.includes('gzip')) {
        outputBuffer = gzipSync(rawBuffer, { level: 6 });
        contentEncoding = 'gzip';
      }
    } catch {
      outputBuffer = rawBuffer;
      contentEncoding = null;
    }
  }

  const payloadKb = outputBuffer.byteLength / 1024;
  if (metrics.payload_kb === undefined) {
    metrics.payload_kb = payloadKb;
  }
  metrics.raw_kb = rawKb;

  const headerValue = buildServerTimingHeader(metrics);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Server-Timing': headerValue,
    ETag: etag,
    Vary: 'Accept-Encoding',
    'X-Raw-KB': rawKb.toFixed(2),
    'X-Payload-KB': payloadKb.toFixed(2),
    ...((init?.headers as Record<string, string>) || {}),
  };

  if (contentEncoding) {
    headers['Content-Encoding'] = contentEncoding;
  }

  return new NextResponse(new Uint8Array(outputBuffer), {
    ...init,
    headers,
  });
}
