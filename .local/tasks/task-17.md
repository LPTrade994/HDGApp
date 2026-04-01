---
title: Homepage Premium Upgrade
---
# Homepage Premium Upgrade

## What & Why
Elevare la homepage dell'app HDGaming a un livello premium migliorando la struttura visiva, riducendo la ridondanza dei prodotti, e aggiungendo sezioni personalizzate. L'obiettivo è aumentare il tasso di conversione spezzando la monotonia dei caroselli ripetuti, personalizzare l'esperienza utente e valorizzare meglio lo spazio visivo disponibile.

## Done looks like
- I prodotti mostrati in un carosello non compaiono più duplicati in altri caroselli della stessa pagina (es. un gioco in "Novità" non appare anche in "Offerte")
- La sezione "Più venduti" non mostra articoli con `stock_status = outofstock`
- Tra le sezioni prodotto compaiono elementi di design alternativi (banner promo, griglia a 2 colonne) che spezzano la sequenza di caroselli orizzontali
- Sotto il filtro categorie a pillole appare una griglia di icone per le macro-categorie trasversali: Console, Accessori, Merchandising, Usato (con navigazione diretta)
- Compare una sezione "Consigliati per te" basata sui prodotti visti di recente (categorie degli ultimi 5 articoli navigati); se l'utente non ha storico, la sezione è nascosta
- L'Hero Banner esistente viene mantenuto e, se configurato con una sola slide, mostra un badge "Release del giorno" o "Promo Flash" per valorizzare il contenuto

## Out of scope
- Raccomandazioni basate su AI o machine learning (si usa solo lo storico di navigazione locale)
- Modifiche al backend o alle API WooCommerce
- Sezioni personalizzate per utenti loggati con acquisti passati (futuro)
- Redesign del sistema di navigazione tabs

## Tasks

1. **Deduplicazione prodotti tra caroselli** — All'interno del componente HomeScreen, costruire una lista di ID già visualizzati man mano che le sezioni vengono renderizzate (Novità → Offerte → Pre-ordini → In arrivo) e filtrare i prodotti già presenti nelle sezioni precedenti. La sezione "Più venduti" deve inoltre escludere i prodotti con `stock_status === 'outofstock'`.

2. **Griglia Macro-Categorie** — Aggiungere subito dopo la riga di pillole categorie una griglia orizzontale a 4 celle (2x2 o row da 4) con icone grandi per Console, Accessori, Merchandising, Usato. Ogni cella naviga verso la ricerca filtrata per quella categoria. Le celle usano lo stile card con icona colorata e label, coerente con il design system esistente.

3. **Break visivo del layout (Banner Promo + Mini-Griglia)** — Inserire tra le sezioni prodotto due elementi di rottura del ritmo: (a) un banner orizzontale di tipo "Offerta Flash" (componente riutilizzabile simile a `renderFeaturedCollectionCard`) posizionato dopo la sezione Offerte, con testo e CTA configurabili da `app-config`; (b) una mini-griglia 2×2 di prodotti tra "Pre-ordini" e "Più venduti" mostrando i 4 prodotti più venduti in formato compatto (immagine + titolo + prezzo).

4. **Sezione "Consigliati per te"** — Aggiungere una nuova sezione homepage che, partendo dai prodotti in `recentProducts` (già disponibili tramite `useRecentlyViewed`), estrae le categorie degli ultimi 5 articoli navigati e richiede tramite query i prodotti di quelle categorie (usando l'API `/api/products?category=X`). La sezione viene mostrata solo se l'utente ha almeno 1 prodotto nel recente; altrimenti è completamente nascosta. Il carosello ha titolo "Consigliati per te" con icona `sparkles-outline`.

## Relevant files
- `app/(tabs)/index.tsx`
- `components/ProductCard.tsx`
- `contexts/RecentlyViewedContext.tsx`
- `lib/query-client.ts`
- `constants/colors.ts`
- `server/routes.ts`