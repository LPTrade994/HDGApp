---
title: Titoli sezioni fuori dal box colorato
---
# Titoli sezioni fuori dal box colorato

  ## What & Why
  Attualmente i titoli delle sezioni della homepage (es. "Più venduti", "Visti di recente") si trovano all'interno del box con gradiente colorato. L'utente vuole spostare l'intestazione (titolo, icona, badge, pulsante "Mostra tutto") al di fuori del box, in modo che il riquadro colorato contenga solo la lista di prodotti.

  ## Done looks like
  - I titoli delle sezioni (con icona, badge e link "Mostra tutto") appaiono sopra il box colorato, non all'interno di esso.
  - Il box con gradiente e bordo colorato contiene unicamente la FlatList dei prodotti.
  - L'aspetto visivo è coerente su tutte le sezioni della homepage (Novità, Più venduti, Offerte, Visti di recente, ecc.).

  ## Out of scope
  - Modifiche ai colori, gradienti o stili tipografici esistenti.
  - Modifiche alle sezioni diverse da quelle prodotto nella homepage.

  ## Tasks
  1. **Sposta l'intestazione fuori dal LinearGradient** — Nella funzione `renderProductSection` in `app/(tabs)/index.tsx`, spostare il blocco `sectionHeader` (titolo, icona, badge e pulsante "Mostra tutto") fuori dal componente `LinearGradient`, posizionandolo come elemento precedente al box colorato all'interno della `View` esterna della sezione.

  ## Relevant files
  - `app/(tabs)/index.tsx:200-268`