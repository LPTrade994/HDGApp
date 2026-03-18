---
title: Previsioni di consegna Amazon-style: mostra la data di arrivo, non di spedizione
---
---
title: "Previsioni di consegna Amazon-style: mostra la data di arrivo, non di spedizione"
---
# Previsioni di consegna Amazon-style

## What & Why
Le stime di consegna attuali comunicano la data di *spedizione* ("Spedizione oggi", "Spedizione domani"), mentre il cliente vuole sapere quando il pacco *arriva*. Amazon mostra "Consegna prevista: lunedì 18 marzo" come informazione primaria, con il countdown come hook urgente ("Ordina entro 2h 30m → Ricevi lunedì"). Questo cambio rende le stime più utili, più rassicuranti e aumenta la conversione.

## Done looks like
- Pagina prodotto (instock, con CAP): riga principale mostra "Consegna prevista: martedì 18 marzo" (o range "tra martedì 18 e mercoledì 19" se min ≠ max); il countdown diventa "Ordina entro 2h 30m → Ricevi lunedì 18 marzo"
- Pagina prodotto (instock, senza CAP): fallback invariato "1-3 giorni lavorativi" + spedizione dal giorno X
- Pagina prodotto (inarrivo): "In arrivo · Consegna prevista entro il 25 marzo" con data calcolata come oggi + 10 gg lavorativi
- Pagina prodotto (preorder): già mostra data di consegna — nessuna modifica necessaria
- Cart badge per articolo (instock): "Ricevi martedì 18 marzo" invece di "Spedizione oggi/domani"
- Cart badge per articolo (inarrivo): "Entro il 25 marzo" invece di "7-10 gg lavorativi"
- Cart footer compatto (instock): "Consegna prevista lunedì 18 marzo" o countdown "Ordina entro 2h → Ricevi lunedì"

## Out of scope
- Modificare la logica delle zone CAP o i giorni lavorativi
- Cambiare la pagina degli ordini o il checkout
- Aggiungere nuovi dati dal backend

## Tasks

### 1. Hook useDeliveryEstimate — esporre date di consegna calcolate
In `hooks/useDeliveryEstimate.ts`:
- Instock con CAP: popolare `estimatedDeliveryDate` come stringa formattata. Se minDays = maxDays: "martedì 18 marzo"; se diversi: "tra martedì 18 e mercoledì 19 marzo". Aggiornare `urgencyMessage` a "Ordina entro Xh Ym → Ricevi [data]" (canShipToday) o "Ordina entro le 15:00 → Ricevi [data]" (altrimenti).
- Instock senza CAP: lasciare `estimatedDeliveryDate` = null, `urgencyMessage` mantiene la forma attuale
- Inarrivo: calcolare `estimatedDeliveryDate = addWorkdays(now, 10)` e formattare come stringa corta ("25 marzo")
- Aggiungere campo `estimatedDeliveryWindow` (string | null) per il range formattato

### 2. Componente DeliveryEstimate (full, pagina prodotto)
In `components/DeliveryEstimate.tsx` — funzione `DeliveryEstimateFull`:
- Instock: se `estimatedDeliveryDate` è valorizzato, mostrarlo come riga primaria grande; spostare countdown/urgencyMessage a riga secondaria più piccola
- Inarrivo: sostituire "7-10 gg lavorativi" con "Consegna prevista entro il [estimatedDeliveryDate]"

### 3. Cart badge e footer
In `app/(tabs)/cart.tsx` — CartItemRow:
- Instock con data: "Ricevi [estimatedDeliveryDate]" (data min); senza data: fallback "Spedizione oggi/domani"
- Inarrivo: "Entro il [estimatedDeliveryDate]" se disponibile

In `hooks/useDeliveryEstimate.ts` — `useCartDeliveryEstimate`:
- Instock: cambiare message da "Spedizione" a "Consegna prevista: [data]" quando il customer ha un CAP

## Relevant files
- `hooks/useDeliveryEstimate.ts`
- `components/DeliveryEstimate.tsx`
- `app/(tabs)/cart.tsx`