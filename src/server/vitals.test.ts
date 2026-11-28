import { API_ROUTES } from '@entrolytics/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { trackServerVital, trackServerVitalsBatch } from './vitals';

const websiteId = '6f1c7c8e-5d3b-4f5a-9d1e-2b6f0c9a7e41';
const config = { apiKey: 'ent_test', host: 'https://api.example.test', websiteId };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function recordFetch() {
  const calls: { body: Record<string, unknown>; url: string }[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push({ body: JSON.parse(String(init.body)) as Record<string, unknown>, url });
    return Response.json({ accepted: true }, { status: 202 });
  });
  return calls;
}

function expectIsoTimestamp(value: unknown) {
  expect(typeof value).toBe('string');
  expect(new Date(String(value)).toISOString()).toBe(value);
}

function expectAbsoluteUrl(value: unknown, pathname: string) {
  const parsed = new URL(String(value));
  expect(parsed.protocol).toMatch(/^https?:$/);
  expect(parsed.pathname).toBe(pathname);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('server-side Web Vitals', () => {
  it('sends every field the vitals route requires', async () => {
    const calls = recordFetch();

    const result = await trackServerVital(config, {
      metric: 'LCP',
      path: '/pricing',
      rating: 'good',
      url: 'https://shop.example.test/pricing?plan=pro',
      value: 1234.5,
    });

    expect(result).toEqual({ ok: true });
    const [call] = calls;
    expect(call?.url).toBe(`https://api.example.test${API_ROUTES.collectVitals}`);
    expect(call?.body.websiteId).toBe(websiteId);
    expect(call?.body.eventId).toMatch(uuid);
    expect(call?.body.sessionId).toMatch(uuid);
    expect(call?.body.visitorId).toMatch(uuid);
    expectIsoTimestamp(call?.body.timestamp);
    expect(call?.body.url).toBe('https://shop.example.test/pricing?plan=pro');
    expect(call?.body.path).toBe('/pricing');
    expect(call?.body.metricName).toBe('LCP');
    expect(call?.body.metricValue).toBe(1234.5);
  });

  it('sends an absolute url and a path for vitals that carry a relative url, a path or neither', async () => {
    const calls = recordFetch();

    await trackServerVital(config, { metric: 'CLS', rating: 'good', url: '/docs', value: 0.1 });
    await trackServerVital(config, { metric: 'CLS', path: '/blog', rating: 'good', value: 0.1 });
    await trackServerVital(config, { metric: 'CLS', rating: 'good', value: 0.1 });

    expect(calls.map(call => call.body.path)).toEqual(['/docs', '/blog', '/']);
    expectAbsoluteUrl(calls[0]?.body.url, '/docs');
    expectAbsoluteUrl(calls[1]?.body.url, '/blog');
    expectAbsoluteUrl(calls[2]?.body.url, '/');
  });

  it('sends a new event id per report', async () => {
    const calls = recordFetch();
    const vital = { metric: 'INP', path: '/', rating: 'good', value: 80 } as const;

    await trackServerVital(config, vital);
    await trackServerVital(config, vital);

    expect(calls[0]?.body.eventId).not.toBe(calls[1]?.body.eventId);
  });

  it('sends every field the vitals batch route requires', async () => {
    const calls = recordFetch();

    const result = await trackServerVitalsBatch(config, [
      {
        metric: 'LCP',
        path: '/pricing',
        rating: 'good',
        url: 'https://shop.example.test/pricing',
        value: 1234.5,
      },
      { metric: 'TTFB', rating: 'good', value: 120 },
    ]);

    expect(result).toEqual({ ok: true });
    const [call] = calls;
    expect(call?.url).toBe(`https://api.example.test${API_ROUTES.collectVitalsBatch}`);
    expect(call?.body.websiteId).toBe(websiteId);
    expect(call?.body.sessionId).toMatch(uuid);
    expect(call?.body.visitorId).toMatch(uuid);

    const vitals = call?.body.vitals as Record<string, unknown>[];
    expect(vitals).toHaveLength(2);
    for (const vital of vitals) {
      expect(vital.eventId).toMatch(uuid);
      expectIsoTimestamp(vital.timestamp);
    }
    expect(vitals[0]?.eventId).not.toBe(vitals[1]?.eventId);
    expect(vitals[0]).toMatchObject({
      metricName: 'LCP',
      metricValue: 1234.5,
      path: '/pricing',
      url: 'https://shop.example.test/pricing',
    });
    expect(vitals[1]).toMatchObject({ metricName: 'TTFB', metricValue: 120, path: '/' });
    expectAbsoluteUrl(vitals[1]?.url, '/');
  });
});
