---
title: Stima consegna premium basata su indirizzo
---
# Stima Consegna Premium Basata su Indirizzo

## What & Why
Migliorare il sistema di stima dei tempi di consegna dell'app per renderlo più preciso e personalizzato. Attualmente il calcolo salta solo i weekend ma ignora le festività italiane, non distingue tra clienti italiani ed europei, e usa ancora il termine "Spedizione" in alcuni punti dove dovrebbe dire "Consegna". L'obiettivo è mostrare tempi di consegna stimati (non di spedizione) basati sull'indirizzo registrato del cliente, con logica analoga al timer già presente sul sito web ma adattata all'app mobile.

## Done looks like
- La card di consegna mostra sempre "Consegna prevista" (mai "Spedizione") come data principale
- Per clienti italiani con CAP registrato: stima precisa basata sulla zona geografica (Nord/Centro/Sud/Isole) con festività italiane escluse dal conteggio
- Per clienti europei (paese != IT) con indirizzo registrato: stima basata sul paese con finestre di consegna EU appropriate
- Per utenti senza indirizzo registrato (ospiti o profilo incompleto): viene mostrato un invito contestuale ad aggiungere l'indirizzo per ricevere una stima personalizzata
- Il calcolo dei giorni lavorativi esclude correttamente le festività nazionali italiane (Capodanno, Epifania, Pasqua, 25 Aprile, 1 Maggio, 2 Giugno, Ferragosto, Ognissanti, Immacolata, Natale, Santo Stefano)
- Il pre-ordine usa la finestra di consegna specifica della zona del cliente (non sempre +3 giorni fissi)
- Le stesse festività e logica sono applicate anche al calcolo delle date di consegna negli ordini già completati

## Out of scope
- Modifica alla pagina di impostazioni admin (il cutoff ora è già configurabile)
- Rilevamento paese tramite IP per ospiti (si usa solo l'indirizzo registrato o un fallback generico)
- Integrazione con API di tracking spedizioni esterne
- Nuove impostazioni configurabili per i tempi di consegna europei (si usano valori ragionevoli fissi per ora)

## Tasks

1. **Centralizzare la logica di calcolo in un unico modulo condiviso** — Creare `utils/deliveryCalc.ts` con tutte le funzioni riutilizzabili: lista festività italiane (anni corrente/prossimo), `isWorkday(date)` che esclude weekend e festività, `addWorkdays(from, days)` holiday-aware, `getZoneFromCap(cap)` per Italia, `getZoneFromCountry(country)` per clienti EU con finestre di consegna per paese (DE/FR/ES/AT/CH/UK e altri), `getNextCutoffDate(now, cutoffHour)` che gestisce correttamente venerdì pomeriggio e weekend. Rimuovere il codice duplicato da `hooks/useDeliveryEstimate.ts` e `utils/orderDeliveryDate.ts` che diventeranno consumer di questo modulo.

2. **Aggiornare `useDeliveryEstimate` per usare l'indirizzo registrato e la nuova logica** — Il hook deve rilevare se il cliente ha un indirizzo di spedizione con paese IT (usa CAP per zona) o paese EU (usa country per finestra europea). Se non c'è indirizzo, esporre un flag `missingAddress: true` nell'oggetto ritornato. Sostituire tutti i messaggi con "Spedizione" con "Consegna". Per il pre-ordine, usare la finestra zona-specifica invece di +3 fissi. Per il conteggio countdown al cutoff, usare la nuova `getNextCutoffDate` che gestisce festività e fine settimana.

3. **Aggiornare `DeliveryEstimate.tsx` per gestire indirizzo mancante e clienti EU** — Nel `full` mode: quando `missingAddress` è true mostrare un banner contestuale "Aggiungi il tuo indirizzo per una stima precisa" con link alla schermata indirizzi. Per clienti EU mostrare badge con paese rilevato e finestra in giorni lavorativi. Rimuovere i riferimenti a "Spedizione" rimasti nel testo dei badge ("Logistica propria · Spedizione rapida" → "Logistica propria · Consegna rapida"). Aggiornare `useCartDeliveryEstimate` allo stesso modo.

4. **Aggiornare `utils/orderDeliveryDate.ts` con la nuova logica holiday-aware** — Riscrivere usando le funzioni del modulo centralizzato così le date di consegna mostrate negli ordini già completati escludono correttamente le festività. Accettare anche il parametro `country` oltre al `cap` per gestire ordini di clienti EU.

## Relevant files
- `hooks/useDeliveryEstimate.ts`
- `components/DeliveryEstimate.tsx`
- `utils/orderDeliveryDate.ts`
- `contexts/AuthContext.tsx`
- `app/product/[id].tsx`
- `app/(tabs)/cart.tsx`