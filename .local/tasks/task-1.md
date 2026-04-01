---
title: Tutorial iniziale HDGaming Plus
---
# Tutorial Iniziale HDGaming Plus

## What & Why
Aggiungere un tutorial onboarding multi-step alla sezione HDGaming Plus (carta fedeltà), mostrato automaticamente la prima volta che un utente non ancora iscritto apre la schermata. Il contenuto del tutorial è dinamico: punti per euro, valore dei punti, soglie dei livelli e punti di benvenuto vengono letti in tempo reale dalle impostazioni del backend, così l'admin può aggiornare i valori senza rilasciare una nuova versione dell'app.

## Done looks like
- Aprendo la sezione HDGaming Plus per la prima volta (utente loggato, non ancora iscritto), appare automaticamente un tutorial a slide scorrevoli che illustra il programma fedeltà
- Le slide mostrano valori reali dal backend: punti per euro speso, valore in € dei punti, soglie e moltiplicatori dei livelli (Bronzo/Argento/Oro/Platino), punti di benvenuto
- Il tutorial si può scorrere avanti/indietro e chiudere con un tasto "Inizia" nell'ultima slide
- Dopo che l'utente ha visto il tutorial (anche se lo chiude), non compare più alle aperture successive (stato salvato in AsyncStorage)
- Il tutorial è coerente con il design dell'app: dark mode, palette nera/rossa, font Inter, animazioni fluide
- L'admin NON ha bisogno di toccare codice: cambiare `points_per_euro`, `euro_per_point` o i dati dei livelli nel pannello admin aggiorna automaticamente il contenuto del tutorial

## Out of scope
- Modifica del pannello admin (le impostazioni loyalty esistenti sono già sufficienti)
- Tutorial per utenti già iscritti alla carta
- Tutorial riproponibile manualmente dall'utente (funzione futura)
- Nuovo endpoint backend dedicato al tutorial (si riusa `/api/loyalty/card` che già restituisce `settings`)

## Tasks

1. **Aggiungere tier data all'endpoint `/api/loyalty/card`** — Quando l'utente non è ancora iscritto, il backend include già `settings` nella risposta. Aggiungere anche l'array `tiers` con le soglie e i moltiplicatori letti dalla tabella `loyalty_settings` (se configurabili) o come costanti lato server, così il frontend non ha valori hardcoded.

2. **Creare il componente tutorial** — Nuovo file `app/loyalty-tutorial.tsx` con uno stack di slide scorrevoli (FlatList o Animated). Ogni slide mostra icona, titolo, descrizione e valori dinamici estratti dai dati del backend. Le slide previste sono: (1) Cos'è HDGaming Plus, (2) Come guadagni punti (X pt per €1), (3) Come riscatti (valore in €), (4) I livelli VIP con soglie e moltiplicatori, (5) Bonus benvenuto e call to action.

3. **Integrare il tutorial nel flusso di `loyalty-card.tsx`** — Prima di mostrare `ActivationScreen`, controllare in AsyncStorage se il tutorial è già stato visto (`hdgaming_plus_tutorial_seen`). Se no, mostrare il tutorial come modal fullscreen o schermata sostitutiva. Al termine (tasto "Inizia" o chiusura), salvare il flag in AsyncStorage e procedere verso la schermata di attivazione normale.

## Relevant files
- `app/loyalty-card.tsx`
- `server/loyalty-routes.ts:204-303`
- `server/admin-routes.ts:917-960`
- `contexts/ThemeContext.tsx`
- `constants/colors.ts`