---
title: Stima consegna per articolo nel carrello
---
# Stima Consegna per Articolo nel Carrello

## What & Why
Il carrello mostra una sola riga compatta di stima consegna per l'intero ordine. Se gli articoli hanno stati diversi (disponibile, pre-ordine, in arrivo), la logica collassa tutto in un unico messaggio conservativo e il cliente non sa quale prodotto causa un ritardo. Aggiungere la stima per singolo articolo nella lista del carrello e migliorare il messaggio globale nel footer per gestire esplicitamente il caso di date diverse.

## Done looks like
- Ogni riga articolo nel carrello mostra un piccolo badge di consegna sotto il nome del prodotto (es. "Spedizione oggi", "Pre-ordine · Uscita 20 aprile", "In arrivo · 7-10 gg lavorativi")
- Il messaggio globale nel footer continua a mostrare la stima unificata quando tutti gli articoli hanno la stessa data/tipo di consegna
- Quando gli articoli hanno date diverse, il footer mostra un messaggio descrittivo come "Articoli con date di consegna diverse · vedi i dettagli"
- Lo stile del badge per articolo è coerente con la UI esistente (compatto, leggibile, con icona)

## Out of scope
- Modificare la logica del hook useDeliveryEstimate o le funzioni in useCartDeliveryEstimate (solo aggiornare i messaggi del caso mixed)
- Cambiare il comportamento sulla scheda prodotto o sulla pagina ordine
- Aggiungere date di consegna nella pagina di checkout

## Tasks
1. **Badge per articolo in CartItemRow** — In `app/(tabs)/cart.tsx`, aggiungere l'uso di `useDeliveryEstimate` dentro `CartItemRow` per ottenere la stima di consegna del singolo articolo. Mostrare un badge compatto sotto il nome del prodotto con icona e testo descrittivo (es. icona calendario verde + "Spedizione oggi" per instock; icona orologio arancione + "Pre-ordine · Uscita [data]" per preorder; icona cubo blu + "In arrivo · 7-10 gg" per inarrivo). Non mostrare nulla per articoli outofstock.

2. **Messaggio footer per date miste** — In `hooks/useDeliveryEstimate.ts`, aggiornare `useCartDeliveryEstimate` per rilevare il caso in cui gli articoli hanno tipi di consegna misti (instock + backorder, o preorder con date diverse). Restituire un messaggio esplicito come "Articoli con date di consegna diverse" con icona neutra invece del messaggio generico attuale che tende a mostrare solo il caso peggiore. Il comportamento per carrelli con soli articoli instock (incluso countdown) rimane invariato.

3. **Stili del badge per articolo** — Aggiungere i nuovi stili in `app/(tabs)/cart.tsx` per il badge di consegna inline in ogni CartItemRow: layout orizzontale compatto, font piccolo (11-12px), colore coerente con lo stato del prodotto.

## Relevant files
- `app/(tabs)/cart.tsx`
- `components/DeliveryEstimate.tsx`
- `hooks/useDeliveryEstimate.ts`
- `contexts/CartContext.tsx:11-21`