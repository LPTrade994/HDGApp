---
title: Navigazione Premium & Performance
---
# Navigazione Premium & Performance

## What & Why
Migliorare la fluidità percepita e la velocità dell'app HDGaming per dare un'esperienza premium. Attualmente molte schermate mostrano caricamenti grezzi, mancano placeholder visivi sulle immagini, e alcune operazioni (carrello, wishlist) aspettano la risposta server prima di aggiornare l'UI. L'obiettivo è far sentire l'app istantanea e curata.

## Done looks like
- Tutte le schermate principali (Home, Prodotto, Ordini, Profilo, Wishlist) mostrano skeleton loader con effetto shimmer durante il caricamento, invece di spinner o vuoto
- Le immagini dei prodotti appaiono istantaneamente con un placeholder sfumato (blurhash), eliminando il flash di schermo bianco
- Aggiungere un prodotto al carrello o alla wishlist aggiorna l'UI immediatamente, senza attendere la risposta server
- Il splash screen si chiude appena i dati sono pronti, senza aspettare il timer fisso da 1.5s se non necessario
- I font non bloccano il rendering iniziale dell'app
- I tap sui tab e sui bottoni principali producono feedback tattile (haptic) leggero
- Le transizioni di navigazione sono fluide e coerenti su tutta l'app

## Out of scope
- Cambio di librerie di navigazione o routing
- Modifiche al backend o alle API
- Redesign visivo dell'interfaccia
- Implementazione di SSR o prefetching lato server

## Tasks

1. **Shimmer skeleton loader esteso** — Aggiornare il componente SkeletonLoader con un vero effetto shimmer (sweep di luce da sinistra a destra), e aggiungere skeleton layout dedicati per Home (banner, category pills, sezioni prodotto), Product Detail, Orders, Wishlist e Profile, sostituendo spinner e ActivityIndicator.

2. **Blurhash placeholder sulle immagini** — Aggiungere placeholder blurhash a tutti gli `expo-image` nei ProductCard, ProductDetail e altri punti dove le immagini vengono caricate dalla rete, per eliminare il flash bianco durante il caricamento.

3. **UI ottimistica per carrello e wishlist** — Convertire le mutation di aggiunta/rimozione carrello e toggle wishlist a pattern ottimistico: aggiornare la cache di React Query immediatamente e rollback solo in caso di errore server.

4. **Ottimizzazione splash screen e font** — Rimuovere il blocco del rendering sui font (usare font fallback system invece di bloccare), e ridurre o eliminare il timer minimo fisso del splash screen, facendolo chiudere non appena i prefetch critici sono completati.

5. **Haptic feedback su navigazione e interazioni chiave** — Aggiungere feedback tattile leggero (light impact) al cambio di tab, al tap su "Aggiungi al carrello", "Aggiungi alla wishlist" e alle azioni di conferma nel checkout.

## Relevant files
- `components/SkeletonLoader.tsx`
- `components/SplashScreenOverlay.tsx`
- `components/ProductCard.tsx`
- `app/_layout.tsx`
- `app/(tabs)/_layout.tsx`
- `app/(tabs)/index.tsx`
- `app/(tabs)/wishlist.tsx`
- `app/(tabs)/cart.tsx`
- `app/product/[id].tsx`
- `app/orders.tsx`
- `app/(tabs)/profile.tsx`
- `lib/query-client.ts`