# Changelog

## [Unreleased]

## [3.0.8] - 2026-12-15

### Removed

- The unused `@entrolytics/trpc-client`, `@tanstack/react-query`, `@trpc/client`, `@trpc/next` and `@trpc/react-query` dependencies. The SDK never imported them, so installing it no longer pulls the tRPC stack (including the deprecated `@trpc/react-query`) into your app.

### Changed

- The `next` peer dependency now requires `>=16.5.0` (was `>=16.0.0`).
- `engines.node` now declares Node.js 24.24.0 or newer (was 24.22.3).

## [3.0.7] - 2026-12-10

### Changed

- Dependencies updated to their latest releases; built and released with pnpm 12.29.0.

### Removed

- Automated test suite and test tooling.

## [3.0.6] - 2026-11-28

### Bug Fixes

- **deps:** @entrolytics/trpc-client 4.0.2 ([54bb27d](https://github.com/entrolytics/nextjs-sdk/commit/54bb27d))

## [3.0.5] - 2026-11-28

### Fixed

- `trackServerVital`, `trackServerVitalsBatch` and `createWebVitalsReporter` sent no `eventId` and
  no `timestamp`, both required by `/api/collect/vitals` and `/api/collect/vitals/batch`, so the
  API rejected every Web Vital with HTTP 400. Each vital now carries a new `eventId` and the time
  it is sent.
- The same functions sent `url` and `path` as given, so a vital with a relative `url`, or without
  a `url` or a `path`, was rejected too. `url` is now made absolute the way `trackServerEvent`
  does, and a missing `path` is taken from the `url`, else `/`.

### Changed

- Requires `@entrolytics/shared` 3.2.2.
- `@trpc/client`, `@trpc/next` and `@trpc/react-query` 11.32.2.

## [3.0.4] - 2026-11-28

### Changed

- Depends on `@entrolytics/trpc-client` 4.0.0, whose router types describe the API after sign-in
  moved from Clerk to the dashboard itself. Nothing changes at run time.

## [3.0.3] - 2026-11-26

### Changed

- Depends on tRPC 11.31.4.
- Built and released with pnpm 12.24.0.

## [3.0.2] - 2026-11-26

### Fixed

- `trackServerEvent`, `identifyServerSession` and `withEntrolyticsMiddleware` generated a new
  session id per call, so every server-side event counted as a new visit. When the request carries
  the visitor's IP address or user agent, the session id is now derived from them per 30-minute UTC
  window, cookieless like the visitor id. An explicit `sessionId` still wins; without visitor
  context a new id per call is kept.
- `createProxyHandler` generated a random session id for tracker payloads without one; it now
  derives it the same way. A session id present in the payload is still forwarded unchanged.
- `/collect` events from `trackServerEvent`, `identifyServerSession` and
  `withEntrolyticsMiddleware` did not say how long their `visitorId` identifies the visitor, so
  the API's retention report, which counts only persistent visitor ids, could not use any
  server-side traffic. They now send `visitorIdScope`: `persistent` for a configured `visitorId`,
  `daily` for the id derived from the request's IP address and user agent; it is left out for a
  random id. Tracker payloads forwarded by `createProxyHandler` are unchanged.

[Unreleased]: https://github.com/entrolytics/nextjs-sdk/compare/v3.0.7...HEAD
[3.0.7]: https://github.com/entrolytics/nextjs-sdk/compare/v3.0.6...v3.0.7
[3.0.6]: https://github.com/entrolytics/nextjs-sdk/compare/v3.0.5...v3.0.6
[3.0.5]: https://github.com/entrolytics/nextjs-sdk/compare/v3.0.4...v3.0.5
[3.0.4]: https://github.com/entrolytics/nextjs-sdk/compare/v3.0.3...v3.0.4
[3.0.3]: https://github.com/entrolytics/nextjs-sdk/compare/v3.0.2...v3.0.3
[3.0.2]: https://github.com/entrolytics/nextjs-sdk/releases/tag/v3.0.2
