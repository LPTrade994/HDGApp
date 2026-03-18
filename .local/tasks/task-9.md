---
title: Titoli sezione più grandi stile Spotify
---
# Titoli sezione più grandi stile Spotify

  ## What & Why
  I titoli delle sezioni della homepage (Novità, Più venduti, Offerte, Visti di recente ecc.) sono attualmente troppo piccoli (fontSize 18). L'utente vuole titoli più grandi e dal look simile a Spotify: testo bold, dimensione visivamente dominante, senza icone colorate a fianco che distraggono.

  ## Done looks like
  - I titoli delle sezioni appaiono grandi e bold (circa fontSize 24-26), simili allo stile Spotify.
  - Le icone colorate affiancate ai titoli vengono rimosse o ridotte significativamente, lasciando il solo testo come protagonista.
  - La dimensione e lo stile è coerente su tutte le sezioni della homepage.
  - "Mostra tutto" rimane sulla destra, allineato verticalmente al titolo grande.

  ## Out of scope
  - Modifiche al font family (si mantiene Inter Bold già in uso).
  - Modifiche ai badge (es. "NEW") che restano invariati.
  - Modifiche ai titoli fuori dalla homepage.

  ## Tasks
  1. **Aumenta fontSize dei titoli di sezione** — In `app/(tabs)/index.tsx`, porta `sectionTitle.fontSize` da 18 a 24-26 e adegua la dimensione dell'icona affiancata (o rimuovila) per dare risalto al titolo.
  2. **Aggiusta spaziatura** — Rivedi i gap e i margini dell'header di sezione per mantenere una gerarchia visiva pulita con il nuovo font size.

  ## Relevant files
  - `app/(tabs)/index.tsx:898-920`