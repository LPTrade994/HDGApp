---
title: Fix white screen after splash in Expo Go
---
# Fix White Screen After Splash (Font Gate)

## What & Why

After the splash screen fades out in Expo Go, the app shows a white screen
and never becomes interactive. This was introduced when the `fontsLoaded` gate
was removed from the root layout during Task #9.

Root cause: `SplashScreen.hideAsync()` lives in a `useEffect` inside
`RootLayout`. Without the font gate (`if (!fontsLoaded) return null`), the
layout mounts immediately and hides the native splash before fonts are ready.
The custom `SplashScreenOverlay` then renders with an unregistered font
family (`Inter_400Regular`) in its tagline style. On native, this causes the
Reanimated animation callback (`runOnJS(onFinish)`) to fail silently — the
overlay fades to opacity 0 but `showSplash` stays `true`, leaving a
transparent but touch-blocking view over a white background forever.

With the font gate restored, `RootLayout` returns `null` until fonts are
available, so `SplashScreen.hideAsync()` is never called early. The native
splash covers the font loading phase. Once fonts load, the layout mounts, the
native splash hides, the custom overlay takes over cleanly with fonts
registered, and the animation callback fires correctly.

## Done looks like

- After the splash screen animation the Home tab renders fully in Expo Go
- The app is interactive immediately after the splash fades
- No white/blank screen on any standard device or simulator
- The custom splash overlay still plays its full animation (logo + progress
  bar) before revealing the app

## Out of scope

- Changing the splash animation timing or visual design
- Any other changes to Task #9 features (skeletons, haptics, etc.)

## Tasks

1. **Restore `fontsLoaded` gate in `app/_layout.tsx`** — Re-add
   `if (!fontsLoaded) return null` before the `return (...)` in `RootLayout`.
   This is a one-line change.

## Relevant files

- `app/_layout.tsx:180-260`