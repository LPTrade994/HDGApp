---
title: Banner Loyalty Dinamico + Griglia Prodotti Simmetrica
---
# Banner Loyalty Dinamico + Griglia Prodotti Simmetrica

## What & Why
Due fix visivi all'app mobile:

1. **Banner HDGaming Plus nella pagina prodotto** — Le cifre di punti e valore monetario sono hardcoded (`× 10` punti per euro, `× 0.01` €/punto). Se l'admin modifica i parametri dal pannello, il banner mostra valori sbagliati. Inoltre il design è basico e non trasmette la sensazione premium del programma.

2. **Griglia prodotti disomogenea** — Nella ricerca e nelle categorie, le card prodotto hanno altezze diverse tra loro: chi ha lo stock label "Disponibile", chi ce l'ha "Non disponibile", chi ha il prezzo scontato con riga barrata aggiuntiva, ecc. Questo rompe la simmetria visiva della griglia.

## Done looks like

### Banner HDGaming Plus
- I punti mostrati nel banner si basano sui settings reali del backend (`points_per_euro`, `euro_per_point`)
- Se l'admin cambia il cashback da 10 a 5 pt/€, il banner si aggiorna automaticamente
- Funziona anche per utenti non loggati (fetcha i settings pubblicamente)
- Il banner ha un look premium: sfondo con gradiente dorato/ambrato, icona medaglia più grande, pill con i punti in evidenza, micro-testo descrittivo

### Griglia prodotti
- Tutte le card nella griglia 2-colonne hanno la stessa altezza totale
- La sezione informazioni (nome + prezzo + stock label) ha un'altezza fissa che accomoda sempre il caso peggiore (nome su 2 righe + prezzo scontato + stock label)
- Nessuna card "sporge" sopra le altre

## Out of scope
- Modifiche alle card in modalità orizzontale (home page)
- Redesign completo della pagina prodotto
- Modifica dei settings loyalty stessi

## Tasks

1. **Endpoint pubblico loyalty settings** — Aggiungere `GET /api/loyalty/public-settings` sul backend che restituisce solo `points_per_euro`, `euro_per_point` e `program_active` senza richiedere autenticazione o customer_id.

2. **Banner dinamico e premium in pagina prodotto** — In `app/product/[id].tsx`: aggiungere un query hook per `/api/loyalty/public-settings` (sempre attivo, anche per guest). Usare i valori reali nel calcolo del banner. Ridisegnare il banner con gradiente warm-gold, pill evidenziata con i punti, icona più grande, testo più chiaro e call-to-action distinta per utente iscritto vs non iscritto.

3. **Fix altezza card prodotto nella griglia** — In `components/ProductCard.tsx`: per la modalità `large` (griglia 2 colonne), aggiungere un'altezza minima fissa alla sezione `info` così che tutte le card abbiano la stessa altezza indipendentemente dal contenuto (nome breve/lungo, con/senza prezzo barrato, con/senza stock label).

## Relevant files
- `server/loyalty-routes.ts`
- `app/product/[id].tsx:293-313`
- `app/product/[id].tsx:700-800`
- `components/ProductCard.tsx:121-177`
- `components/ProductCard.tsx:232-237`