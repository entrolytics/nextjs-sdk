import { API_ROUTES, isNavigationType, isVitalRating, isVitalType } from '@entrolytics/shared';
import type { NavigationType, VitalRating, VitalType } from '@entrolytics/shared';
/**
 * Server-side Web Vitals tracking for Next.js
 * Receives vitals from client and forwards to Entrolytics
 */

import { detectDeployment } from './deployment';
import { generateUuid, resolveSessionVisitorIds } from './identity';
import { toAbsoluteUrl } from './track';

// Declare process for environments where it exists

export type WebVitalMetric = VitalType;
export type WebVitalRating = VitalRating;
export type { NavigationType };

export interface WebVitalPayload {
  /** Metric name (LCP, INP, CLS, TTFB, FCP) */
  metric: WebVitalMetric;
  /** Metric value */
  value: number;
  /** Performance rating */
  rating: WebVitalRating;
  /** Delta from previous measurement */
  delta?: number;
  /** Unique metric ID for deduplication */
  id?: string;
  /** Navigation type */
  navigationType?: NavigationType;
  /** Attribution data */
  attribution?: Record<string, unknown>;
  /** Page URL */
  url?: string;
  /** Page path */
  path?: string;
}

export interface TrackVitalsConfig {
  /** Entrolytics host URL */
  host: string;
  /** Public collection API key */
  apiKey: string;
  /** Website ID */
  websiteId: string;
  /** Optional stable session ID */
  sessionId?: string;
  /** Optional stable visitor ID */
  visitorId?: string;
}

/**
 * The absolute `url` and the `path` the API requires. A vital reported outside the browser can
 * carry a relative url, only one of the two, or neither.
 */
function vitalLocation(vital: WebVitalPayload): { path: string; url: string } {
  const url = toAbsoluteUrl(vital.url || vital.path || '/');
  return { path: vital.path || URL.parse(url)?.pathname || '/', url };
}

/**
 * Track a Web Vital metric from server side (e.g., from an API route that receives client vitals)
 *
 * @example
 * ```ts
 * // In app/api/vitals/route.ts
 * import { trackServerVital } from '@entrolytics/nextjs/server';
 *
 * export async function POST(request: Request) {
 *   const vital = await request.json();
 *
 *   await trackServerVital(
 *     {
 *       host: process.env.ENTROLYTICS_HOST!,
 *       websiteId: process.env.ENTROLYTICS_WEBSITE_ID!,
 *     },
 *     vital
 *   );
 *
 *   return Response.json({ ok: true });
 * }
 * ```
 */
export async function trackServerVital(
  config: TrackVitalsConfig,
  vital: WebVitalPayload,
): Promise<{ ok: boolean; error?: string }> {
  const { host, websiteId, apiKey } = config;
  const baseUrl = host.replace(/\/$/, '');
  const { sessionId, visitorId } = resolveSessionVisitorIds(config);

  // Auto-detect deployment info
  const deployment = detectDeployment();

  const payload = {
    websiteId,
    eventId: generateUuid(),
    timestamp: new Date().toISOString(),
    sessionId,
    visitorId,
    metricName: vital.metric,
    metricValue: vital.value,
    rating: vital.rating,
    delta: vital.delta,
    id: vital.id,
    navigationType: vital.navigationType,
    attribution: vital.attribution,
    ...vitalLocation(vital),
    // Add deployment info if available
    deployId: deployment.deployId,
  };

  try {
    const response = await fetch(`${baseUrl}${API_ROUTES.collectVitals}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      return { ok: false, error: `HTTP ${response.status}` };
    }

    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Track multiple Web Vitals at once
 */
export async function trackServerVitalsBatch(
  config: TrackVitalsConfig,
  vitals: WebVitalPayload[],
): Promise<{ ok: boolean; error?: string }> {
  const { host, websiteId, apiKey } = config;
  const baseUrl = host.replace(/\/$/, '');
  const { sessionId, visitorId } = resolveSessionVisitorIds(config);

  // Auto-detect deployment info
  const deployment = detectDeployment();

  const payload = {
    websiteId,
    sessionId,
    visitorId,
    vitals: vitals.map(v => ({
      attribution: v.attribution,
      delta: v.delta,
      deployId: deployment.deployId,
      eventId: generateUuid(),
      id: v.id,
      metricName: v.metric,
      metricValue: v.value,
      navigationType: v.navigationType,
      rating: v.rating,
      timestamp: new Date().toISOString(),
      ...vitalLocation(v),
    })),
  };

  try {
    const response = await fetch(`${baseUrl}${API_ROUTES.collectVitalsBatch}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      return { ok: false, error: `HTTP ${response.status}` };
    }

    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Create a reportWebVitals handler for Next.js
 * Use this in your custom _app.tsx or layout.tsx
 *
 * @example
 * ```ts
 * // In pages/_app.tsx (Pages Router)
 * import { createWebVitalsReporter } from '@entrolytics/nextjs/server';
 *
 * export function reportWebVitals(metric) {
 *   const reporter = createWebVitalsReporter({
 *     host: process.env.NEXT_PUBLIC_ENTROLYTICS_HOST!,
 *     websiteId: process.env.NEXT_PUBLIC_ENTROLYTICS_WEBSITE_ID!,
 *   });
 *   reporter(metric);
 * }
 * ```
 */
export function createWebVitalsReporter(config: TrackVitalsConfig) {
  // Queue for batching
  let queue: WebVitalPayload[] = [];
  let timeout: ReturnType<typeof setTimeout> | null = null;

  const flush = async () => {
    if (queue.length === 0) return;

    const vitals = [...queue];
    queue = [];

    await trackServerVitalsBatch(config, vitals);
  };

  return (metric: {
    name: string;
    value: number;
    rating?: string;
    delta?: number;
    id?: string;
    navigationType?: string;
    attribution?: Record<string, unknown>;
  }) => {
    // Only track Core Web Vitals
    if (!isVitalType(metric.name)) return;

    const rating = metric.rating && isVitalRating(metric.rating) ? metric.rating : 'good';
    const navigationType =
      metric.navigationType && isNavigationType(metric.navigationType)
        ? metric.navigationType
        : undefined;

    queue.push({
      metric: metric.name,
      value: metric.value,
      rating,
      delta: metric.delta,
      id: metric.id,
      navigationType,
      attribution: metric.attribution,
      url: typeof window !== 'undefined' ? window.location.href : undefined,
      path: typeof window !== 'undefined' ? window.location.pathname : undefined,
    });

    // Debounce sending
    if (timeout) clearTimeout(timeout);
    timeout = setTimeout(flush, 100);
  };
}
