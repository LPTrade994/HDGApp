---
title: Migliora pagina prodotto e CTA
---
# Miglioramento pagina prodotto

  ## What & Why
  La pagina prodotto ha due interventi richiesti dall'utente:
  1. Il pulsante CTA in basso mostra il prezzo (es. "Aggiungi • 29.99 €") ma il prezzo è già ben visibile nella pagina — va rimosso dalla label del bottone.
  2. Il design generale della pagina prodotto va curato: spaziatura tra sezioni, gerarchia visiva, estetica delle sezioni (banner punti fedeltà, sezione stock/prezzo, caratteristiche, descrizione, prodotti correlati).

  ## Done looks like
  - Il bottone "Aggiungi al carrello" (e varianti "Pre-ordina", "Ordina") non mostra più il prezzo nella label: es. solo "Aggiungi al carrello" o "Pre-ordina".
  - Le sezioni della pagina prodotto hanno un aspetto più pulito e curato: separatori, spaziatura coerente, tipografia ben strutturata.
  - Il banner fedeltà (punti guadagnati) appare ben integrato visivamente.
  - Nessuna informazione viene rimossa, solo migliorata la presentazione.

  ## Out of scope
  - Modifica alla struttura dei dati o alle API.
  - Rinomina del programma fedeltà (è un task separato).
  - Modifica alla galleria immagini o alla top bar.

  ## Tasks
  1. **Rimuovi prezzo dal testo del bottone CTA** — In `app/product/[id].tsx` rimuovere la parte " • X.XX €" dalla label del pulsante principale, lasciando solo l'azione (Aggiungi al carrello / Pre-ordina / Ordina).
  2. **Cura il design delle sezioni** — Migliorare spaziatura, divisori, card e tipografia delle sezioni: prezzo/stock, banner loyalty, keypoints, descrizione, prodotti correlati/upsell.

  ## Relevant files
  - `app/product/[id].tsx`