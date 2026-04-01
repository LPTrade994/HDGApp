---
title: Splash screen — animazione premium senza barra
---
# Splash Screen — Animazione Premium Senza Barra

## What & Why

The current splash screen shows a loading progress bar that waits for API data before dismissing. The user wants a premium, brand-focused animation with a fixed internal timer instead: no progress bar, no external data dependency. Loading continues in background while the animation plays. The result feels like a high-end fashion or gaming app (Nike, Supreme, Steam) — intentional, curated, and fast.

## Done looks like

- Splash screen dismisses after a fixed ~2.2 seconds regardless of network state.
- No loading bar track or fill is visible anywhere on the screen.
- All existing animations remain intact and feel polished: logo spring-in, red accent line expanding, tagline sliding up, corner decorations.
- After all animations complete (~1300ms), the brand is visible for ~400ms before the fade-out begins.
- Loading (prefetch calls) continues silently in background during the animation.
- `_layout.tsx` no longer tracks `loadProgress` state or passes it to the overlay.

## Out of scope

- Changing the visual design (colors, logo size, corner decorations, font)
- Adding new animation elements
- Changing in-app navigation or product loading behavior

## Tasks

1. **Rework `SplashScreenOverlay`** — Remove the `progress` prop, all loading bar UI elements (container, track, fill, animated width), and the `loadBarWidth` shared value. Replace the two-condition dismiss logic (`minTimeReached && loadComplete`) with a single internal timer that fires at ~1700ms (after animations finish) and triggers the 500ms fade-out exit. The component becomes self-contained with no external data dependency.

2. **Clean up `_layout.tsx`** — Remove the `loadProgress` state and `setLoadProgress` calls. Remove the `progress` prop from the `SplashScreenOverlay` usage. The background prefetch logic and AppState save/restore remain unchanged.

## Relevant files

- `components/SplashScreenOverlay.tsx`
- `app/_layout.tsx:224-248`