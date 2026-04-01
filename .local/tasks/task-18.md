---
title: Homepage Builder nel pannello admin
---
# Homepage Builder Admin Panel

## What & Why

Attualmente la homepage dell'app ha molti elementi (hero, USP strip, macro-grid, brand marquee, flash banner, caroselli, mini-grid, ecc.) ma il pannello admin controlla solo la visibilità e l'ordine dei caroselli prodotto. L'obiettivo è creare una pagina "Homepage Builder" nel pannello admin che gestisca TUTTI i blocchi della homepage — incluso l'ordine, la visibilità, le impostazioni specifiche per blocco — e permetta di aggiungere nuovi blocchi promozionali personalizzati.

## Done looks like

- Nel pannello admin esiste una nuova voce "Homepage Builder" nella sidebar
- La pagina mostra tutti i blocchi della homepage come carte ordinate dall'alto verso il basso, nello stesso ordine in cui appaiono nell'app
- Ogni blocco ha: nome/tipo, toggle visibilità, frecce su/giù per riordinare
- Ogni blocco ha un pulsante "Configura" che apre un modal con le impostazioni specifiche per quel tipo:
  - **Hero Banner** → link alla pagina Slider esistente (nessuna duplicazione)
  - **USP Strip** → editor per le 3 propositioni di valore (icona, testo)
  - **Shipping Strip** → testo configurabile
  - **Macro Grid** → editor per i 4 riquadri (etichetta, icona, colore, categoria target)
  - **Flash Offer Banner** → titolo, sottotitolo, CTA, tipo di link/valore, toggle abilitato
  - **Caroselli Prodotto** → nessuna configurazione aggiuntiva (già gestiti come sezioni)
  - **Mini Product Grid** → nessuna configurazione (prende sempre i top popolari)
  - **Custom Promo Card** → titolo, sottotitolo, CTA, colore/gradiente, link
- È possibile aggiungere nuovi blocchi "Custom Promo Card" tramite il pulsante "+ Aggiungi blocco"
- I blocchi core (hero, usp_strip, ecc.) non possono essere eliminati, solo nascosti; i Custom Promo possono essere eliminati
- L'app legge `home_blocks` dalla risposta `/api/app-config` e usa quell'array per determinare l'ordine e la visibilità di tutti gli elementi della homepage
- Il layout dell'app è completamente guidato da `home_blocks`; se un blocco è invisibile, non viene renderizzato
- Retrocompatibilità: se `home_blocks` non esiste nel DB (installazioni vecchie), l'app usa il layout hardcoded attuale come fallback

## Out of scope

- Drag & drop con mouse (solo frecce su/giù per ora)
- Editor immagini per l'USP Strip o Custom Promo (solo URL testo)
- Preview in tempo reale del layout nel browser admin
- Gestione del Brand Marquee (loghi brand) — rimane hardcoded per ora
- Gestione della Category Pills tramite Homepage Builder (usa già "Categorie in evidenza")

## Tasks

1. **Schema dati e API backend** — Aggiungere `home_blocks` ai default di `app_settings` in `server/db.ts`, con tutti i blocchi della homepage in ordine (hero, shipping_strip, usp_strip, category_pills, macro_grid, brand_marquee, product_carousel×N, flash_offer, mini_product_grid, ecc.), ognuno con `key`, `type`, `label`, `visible`, `config`. Aggiungere `GET /api/admin/home-blocks` e `PUT /api/admin/home-blocks` in `admin-routes.ts`. Aggiornare `/api/app-config` per includere `home_blocks` nella risposta. Assicurare retrocompatibilità: estrarre `home_sections` (i soli caroselli) da `home_blocks` per i client che usano ancora il vecchio campo.

2. **Pagina "Homepage Builder" nel pannello admin** — Aggiungere la voce "Homepage Builder" alla sidebar di `admin.html`. Costruire la pagina con la lista dei blocchi (card con icona tipo, nome, toggle visibilità, frecce up/down, bottone "Configura"). Implementare il modal di configurazione con campi differenti per ogni tipo di blocco. Aggiungere il bottone "+ Aggiungi Custom Promo" e la possibilità di eliminare i blocchi aggiunti. Salvare i cambiamenti via `PUT /api/admin/home-blocks`.

3. **Rendering frontend guidato da home_blocks** — Aggiornare `app/(tabs)/index.tsx` per leggere `home_blocks` da `appConfigQuery.data` e usarlo come fonte di verità per il rendering della homepage. Mappare ogni `type` di blocco alla funzione di render corrispondente (`renderHero`, `renderUSPStrip`, `renderMacroGrid`, `renderFlashOfferBanner`, ecc.). Ogni blocco riceve il proprio `config` dal JSON. Mantenere il layout hardcoded come fallback se `home_blocks` è assente.

## Relevant files

- `server/db.ts:95-131`
- `server/admin-routes.ts:578-609`
- `server/templates/admin.html:1365-1430`
- `app/(tabs)/index.tsx`