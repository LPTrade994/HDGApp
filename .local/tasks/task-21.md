---
title: Fix startup speed — app aperta istantanea
---
# Fix Startup Speed — App Aperta Istantanea

## What & Why

Every time the app opens, the splash screen blocks the user for 4–6 seconds waiting for 6 concurrent WooCommerce API calls to complete, even when the device already has perfectly good cached data. The root cause is three bugs introduced in Task #20:

1. `invalidateQueries` runs immediately after cache restore, marking all cached data as stale and forcing an immediate refetch of everything.
2. The splash screen progress bar only reaches 100% when all 6 prefetch network calls finish — so users wait 4–6s on splash every single time.
3. `staleTime: Infinity` means React Query never background-refreshes automatically; instead the manual invalidate+prefetch dance is needed on every open.

Additionally, the server-side in-memory cache is cold after every backend restart, so the first wave of requests always hits WooCommerce directly with no caching benefit.

## Done looks like

- On a warm start (cache populated from previous session), the splash screen disappears in ≤1 second and home screen content is visible immediately — no loading spinners.
- Data silently refreshes in the background after 5 minutes without any visible loading state or UI interruption.
- On a cold start (first ever open), progressive loading happens normally but the splash still dismisses quickly once the cache restore phase is done.
- After a backend restart, the server cache is already warm with the most common product queries so first-user requests are served from memory, not from WooCommerce (reducing 4–6s to <100ms for cached routes).

## Out of scope

- Changing the visual design of the splash screen
- Pagination or infinite scroll changes
- Any cart, checkout, or auth screens

## Tasks

1. **Fix `_layout.tsx` startup logic** — Remove the `invalidateQueries` call entirely. After restoring from AsyncStorage, treat data as fresh. Start prefetch calls for routes NOT already in cache (cold start only). Decouple `loadProgress` from the prefetch calls: splash should dismiss as soon as cache restore completes (or after the minimum display time), not after all network calls finish.

2. **Fix React Query `staleTime`** — Change `staleTime` from `Infinity` to `5 * 60 * 1000` (5 minutes) in `lib/query-client.ts`. This enables React Query's built-in automatic background-refetch mechanism, replacing the broken manual invalidate+prefetch pattern. No other query options need changing.

3. **Warm server cache on startup** — In `server/routes.ts`, after the server starts, fire background (fire-and-forget) requests for the 5 most common WooCommerce queries: new arrivals, popular products, on-sale products, backorder products, and categories. This pre-populates the in-memory cache before the first user connects, so the first request is served from cache in <100ms instead of waiting 4–6s for WooCommerce.

## Relevant files

- `app/_layout.tsx:229-263`
- `lib/query-client.ts:67-80`
- `components/SplashScreenOverlay.tsx:66-123`
- `server/routes.ts:1754-1760`