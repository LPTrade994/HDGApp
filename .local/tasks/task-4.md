---
title: Data consegna prevista nella pagina ordine
---
# Data Consegna Prevista nella Pagina Ordine

## What & Why
Mostrare al cliente la data di consegna stimata nella pagina di dettaglio dell'ordine, calcolata in base allo stato del prodotto e alla zona geografica del CAP di spedizione. Se tutti gli articoli dell'ordine hanno la stessa data, viene mostrata una singola riga riepilogativa; se le date differiscono, ogni prodotto mostra la propria data accanto al nome.

## Done looks like
- Nella pagina di dettaglio di un ordine attivo (pending, processing, on-hold), compare la data di consegna prevista
- Se tutti i prodotti hanno la stessa data stimata → appare un banner/riga unica sopra la lista prodotti con "Consegna prevista entro il [data]"
- Se i prodotti hanno date diverse → ogni riga prodotto mostra la propria data stimata (es. "Consegna prevista: 20 marzo") inline sotto il nome
- Per ordini completati, annullati o rimborsati la stima non viene mostrata (la data reale è già in tracking)
- Il calcolo usa la data di creazione dell'ordine come punto di partenza (non la data attuale), la zona geografica dal CAP e i giorni lavorativi già definiti nell'app

## Out of scope
- Modificare la logica di stima nella scheda prodotto o nel carrello
- Notifiche push sulla data di consegna
- Date di consegna esatte garantite (rimane una stima)
- Ordini con tracking attivo già mostrano la data di spedizione reale, non sovrapporre

## Tasks
1. **Arricchire il backend** — Nell'endpoint `/api/orders/:id`, per ogni `line_item` recuperare dal prodotto WooCommerce corrispondente `stock_status` e il campo meta `release_date` (o equivalente), e aggiungerli all'oggetto dell'articolo restituito. Usare chiamate parallele per non rallentare la risposta.

2. **Funzione di calcolo data** — Creare una funzione pura (non hook) `computeItemDeliveryDate(stockStatus, releaseDateIso, orderDate, cap, cutoffHour)` che calcola la data concreta di consegna stimata riutilizzando la logica di zona e giorni lavorativi già presente in `hooks/useDeliveryEstimate.ts`. La data di partenza è `orderDate` (data di creazione ordine), non la data odierna.

3. **UI nella pagina ordine** — Aggiornare `app/order-detail.tsx` per: leggere i nuovi campi `stock_status` e `release_date_iso` dai `line_items`, calcolare le date stimate per ogni articolo, confrontarle e mostrare — se uguali — un unico banner nella sezione Prodotti; se diverse, aggiungere la data inline sotto il nome di ogni prodotto. Non mostrare nulla per ordini terminati (completed, cancelled, refunded, failed).

## Relevant files
- `server/routes.ts:434-457`
- `hooks/useDeliveryEstimate.ts`
- `app/order-detail.tsx`