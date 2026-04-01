---
title: Slider home a tutto schermo premium
---
# Slider Home a tutto schermo premium

## What & Why
Lo slider dei banner nella home ha attualmente margini laterali di 16px e angoli arrotondati (borderRadius 16), risultando "incorniciato" e poco d'impatto. L'utente vuole un banner che occupi tutta la larghezza dello schermo, senza smussature, con un design premium e d'effetto.

## Done looks like
- Lo slider occupa tutta la larghezza dello schermo, bordo a bordo, senza margini laterali
- Nessun angolo arrotondato sul banner (borderRadius 0)
- Altezza del banner aumentata (almeno 260px per le immagini, 220px per i gradient) per maggiore impatto visivo
- I pallini di navigazione (dots) sono posizionati in overlay dentro il banner (non sotto), stile premium
- Il testo e il bottone call-to-action sono ben visibili sopra il gradiente dell'immagine
- L'auto-scroll funziona correttamente con la nuova larghezza piena
- La striscia "Spedizione gratuita" è spostata sotto il banner (non sopra) o integrata visivamente senza disturbare l'impatto dello slider

## Out of scope
- Modifica al contenuto dei banner (testo, immagini, link)
- Modifica alle sezioni prodotti sotto il banner
- Cambiare la logica di fetch dei banner dal server

## Tasks
1. **Larghezza piena e rimozione smussature** — Cambiare `BANNER_WIDTH` a `SCREEN_WIDTH`, rimuovere `marginHorizontal` e `borderRadius` dal contenitore `heroBanner`, aggiornare il calcolo dell'indice attivo nello scroll per usare `SCREEN_WIDTH`.

2. **Altezza e visual impact** — Aumentare l'altezza di `heroImageWrap` e `heroGradient` per un aspetto più premium, e aggiustare il gradiente overlay per leggibilità ottimale del testo.

3. **Dots in overlay** — Riposizionare i pallini indicatori in overlay assoluto all'interno del banner (bottom-center), con sfondo semitrasparente o stile pill, per look moderno e integrato.

4. **Striscia spedizione** — Spostare lo strip "Spedizione gratuita" subito sotto il banner (dopo il componente slider) invece che sopra, così il banner parte dall'inizio senza interruzioni.

## Relevant files
- `app/(tabs)/index.tsx:19-21,153-163,560-626,934-1016`