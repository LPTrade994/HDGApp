---
title: Fix padding sezioni home e pulizia tipografia
---
# Padding sezioni home e pulizia tipografia

  ## What & Why
  Dall'immagine fornita si vede chiaramente che le sezioni prodotto nella home
  (Più venduti, Visti di recente, ecc.) toccano i bordi dello schermo senza
  alcun margine laterale. Parallelamente l'utente vuole che tutta l'app abbia
  font curati, coerenti e visivamente perfetti.

  ## Done looks like
  - Le sezioni prodotto nella home hanno margini orizzontali di 16px, allineate
    alle Categorie che li hanno già.
  - I titoli delle sezioni (sectionHeader) sono correttamente indentati.
  - Il pulsante "Mostra tutto" e il titolo sono allineati senza sforare i bordi.
  - I font in tutta l'app usano una scala coerente:
    - Titoli di sezione: 22px Inter_700Bold
    - Sottotitoli / label secondari: 13px Inter_500Medium
    - Body: 14px Inter_400Regular / Inter_500Medium
    - Caption / metadati: 12px Inter_400Regular
    - CTA bottoni: 15-16px Inter_600SemiBold
  - Nessuna informazione viene rimossa, solo allineamento e pulizia visiva.

  ## Out of scope
  - Modifica alla struttura dei componenti o alle API.
  - Modifica ai colori o al tema.
  - Rinomina del programma fedeltà (Task #11 separato).
  - Modifica alla pagina prodotto (già gestita in Task #10).

  ## Tasks
  1. **Fix margini sezioni home** — Aggiungere `marginHorizontal: 16` alla
     style `section` in `app/(tabs)/index.tsx`. Aggiustare di conseguenza
     `sectionHeader` (togliere paddingHorizontal ridondante) e `productScroll`
     (riallineare il padding interno).

  2. **Riduci fontSize sectionTitle** — Il titolo sezione a 24px risulta molto
     grande; riportarlo a 22px per un equilibrio migliore con il resto della
     gerarchia, e aumentare il "Mostra tutto" a 14px per maggiore leggibilità.

  3. **Pulizia tipografia nelle schermate principali** — Nei file
     `app/(tabs)/search.tsx`, `app/(tabs)/cart.tsx`,
     `app/(tabs)/profile.tsx`, `app/(tabs)/wishlist.tsx` e nelle schermate
     secondarie (`app/loyalty-card.tsx`, `app/checkout.tsx`) normalizzare
     le dimensioni font per rispettare la scala tipografica: titoli pagina 22px
     Bold, section label 16px SemiBold, body 14px Regular, caption 12px Regular.

  ## Relevant files
  - `app/(tabs)/index.tsx`
  - `app/(tabs)/search.tsx`
  - `app/(tabs)/cart.tsx`
  - `app/(tabs)/profile.tsx`
  - `app/(tabs)/wishlist.tsx`
  - `app/loyalty-card.tsx`
  - `app/checkout.tsx`