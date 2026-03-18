---
title: Nomenclatura carrello: allineare il linguaggio no-CAP a delivery-first
---
---
title: "Nomenclatura carrello: allineare il linguaggio no-CAP a delivery-first"
---
# Nomenclatura carrello: allineare il linguaggio no-CAP a delivery-first

## What & Why
Dopo il Task #6, il carrello usa correttamente linguaggio delivery-first ("Consegna prevista", "Ricevi [data]") quando il cliente ha un CAP salvato. Ma quando il cliente è guest o non ha un indirizzo, i messaggi tornano a "Spedizione oggi" / "Spedizione domani" — linguaggio di spedizione invece di consegna. L'obiettivo è usare "Consegna" ovunque nel contesto di stima del carrello, lasciando invariata l'etichetta "Spedizione" nel riepilogo del costo di spedizione.

## Done looks like
- Badge articolo (instock, no CAP, oggi): "Consegna in giornata" invece di "Spedizione oggi"
- Badge articolo (instock, no CAP, domani o oltre): "Consegna in 1-3 gg lavorativi" invece di "Spedizione domani"
- Footer compatto (instock, no CAP, canShipToday): "Ordina entro Xh Ym → Consegna rapida" invece di "→ Spedizione oggi!"
- Footer compatto (instock, no CAP, dopo cutoff): "Ordina entro le 15:00 → Consegna in 1-3 gg" invece di "→ Spedizione domani"
- Il label "Spedizione: Gratuita" nel riepilogo costo spedizione rimane invariato

## Out of scope
- Cambiare la logica con CAP (già delivery-first, funziona correttamente)
- Cambiare la pagina prodotto (il fallback no-CAP sulla pagina prodotto è intenzionale)
- Aggiungere nuovi campi al hook

## Tasks

### 1. Footer compatto — `useCartDeliveryEstimate` in `hooks/useDeliveryEstimate.ts`
Aggiornare i due return nel ramo `allInstock` + `!hasCap`:
- canShipToday: cambiare `'Spedizione oggi!'` a `'Consegna rapida'` nel `deliveryLabel`, in modo che il messaggio completo diventi `"Ordina entro Xh Ym → Consegna rapida"`
- !canShipToday: cambiare `"Spedizione ${label}"` a `"Consegna in 1-3 gg lavorativi"` come message diretto (senza dipendere dal getShipDayLabel)

### 2. Badge per articolo — `CartItemRow` in `app/(tabs)/cart.tsx`
Aggiornare il ramo no-CAP del badge instock:
- `delivery.canShipToday ? 'Spedizione oggi' : delivery.shipDateLabel` → `delivery.canShipToday ? 'Consegna in giornata' : 'Consegna in 1-3 gg lavorativi'`

## Relevant files
- `hooks/useDeliveryEstimate.ts` (righe ~379 e ~396 nel ramo useCartDeliveryEstimate)
- `app/(tabs)/cart.tsx` (riga ~150, badge per articolo)