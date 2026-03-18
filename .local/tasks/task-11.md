---
title: Rinomina programma fedeltà in HDGaming Plus
---
# Rinomina programma fedeltà in "HDGaming Plus"

  ## What & Why
  Il programma fedeltà è attualmente chiamato "HDGaming Card" / "Carta Fedeltà" in varie schermate. L'utente vuole rinominarlo "HDGaming Plus" in tutta l'app.

  ## Done looks like
  - La dicitura "HDGaming Card" / "Carta Fedeltà" (nel contesto del nome del programma) è sostituita con "HDGaming Plus" nelle schermate: loyalty-card, checkout, redeem-points, loyalty-history, profile.
  - Il profilo mostra "HDGaming Plus" come voce di menu.
  - La loyalty card visiva mostra "HDGaming Plus" come nome del programma.
  - I messaggi di testo che fanno riferimento al programma usano il nuovo nome.
  - Nomi di variabili interne, route e nomi di file non vengono modificati.

  ## Out of scope
  - Modifiche ai nomi delle route o dei file.
  - Modifiche al backend/database.
  - Modifica al nome del brand "HDGaming" non legato al programma fedeltà.

  ## Tasks
  1. **Aggiorna i testi del programma fedeltà** — In tutti i file che mostrano all'utente il nome del programma, sostituire "HDGaming Card", "Carta Fedeltà" (come nome del programma) e le varianti con "HDGaming Plus".

  ## Relevant files
  - `app/loyalty-card.tsx`
  - `app/(tabs)/profile.tsx`
  - `app/checkout.tsx`
  - `app/redeem-points.tsx`
  - `app/loyalty-history.tsx`