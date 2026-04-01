---
title: Homepage: visual premium (USP strip, featured card, marquee)
---
# Homepage Premium Visual Content

## What & Why
La homepage mostra solo sezioni di prodotti senza elementi grafici d'impatto. Vanno aggiunti blocchi visivi che trasmettano un'estetica premium e gaming, migliorando il primo impatto visivo e aumentando il coinvolgimento dell'utente.

## Done looks like
- Una **Strip USP** (3 pillole icona+testo) appare subito sotto il banner hero, con i punti di forza del brand: "Spedizione in 24/48h", "Reso gratuito 30gg", "Pagamenti sicuri"
- Una **Featured Collection Card** (card full-width con immagine di sfondo scura, gradiente rosso/nero, testo bold e bottone CTA) appare tra due sezioni prodotti, richiamando una categoria curata
- Un **Brand Marquee** (striscia orizzontale animata con testi in loop, stile ticker premium) compare in un punto strategico della homepage
- Tutti gli elementi rispettano il design system esistente: colori nero/rosso/bianco, font Inter, dark mode first, coerenti su entrambi i temi chiaro/scuro

## Out of scope
- Modifiche al backend o all'admin panel per gestire questi contenuti in modo dinamico (per ora sono statici nel frontend)
- Modifica alla struttura delle sezioni prodotti esistenti
- Nuove API o endpoint

## Tasks
1. **Strip USP** — Creare un componente orizzontale con 3 card compatte (icona Ionicons + titolo breve + sottotitolo), inserirlo nella homepage subito dopo il banner hero. Deve adattarsi a dark/light mode.

2. **Featured Collection Card** — Creare una card full-width con sfondo scuro, gradiente overlay rosso/nero, titolo bold, sottotitolo e bottone "Esplora". Inserirla tra la sezione "Novità" e "Offerte". Al tap naviga verso la sezione pertinente (es. categoria Console o Offerte).

3. **Brand Marquee** — Creare una striscia animata (scrolling orizzontale continuo) con testi del brand in loop (es. "HDGaming.it · Videogiochi & Console · Spedizione Rapida · Prezzi Competitivi · Pre-ordini Garantiti"). Inserirla in una posizione visivamente separata. Usare Animated API di React Native per il loop continuo senza librerie aggiuntive.

## Relevant files
- `app/(tabs)/index.tsx`
- `components/ProductCard.tsx`
- `components/SkeletonLoader.tsx`
- `constants/colors.ts`
- `contexts/ThemeContext.tsx`