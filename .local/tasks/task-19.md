---
title: HDGaming Plus: Test & Funnel Upgrade
---
# HDGaming Plus: Test & Funnel Upgrade

## What & Why
Verificare il corretto funzionamento dell'intero flusso HDGaming Plus (dalla sottoscrizione al riscatto punti) e migliorare il modo in cui il programma viene presentato e valorizzato nel funnel di acquisto — dalla scheda prodotto fino al checkout — per massimizzarne la visibilità e incentivarne l'adozione da parte dei clienti.

## Done looks like
- Il flusso completo funziona senza errori: attivazione carta → accumulo punti → riscatto codice → applicazione al checkout → aggiornamento saldo
- Il carrello mostra i punti che verranno guadagnati con l'ordine corrente (es. "Guadagnerai +240 pt con questo ordine")
- Nel checkout, la sezione "Punti HDGaming Plus" mostra il saldo corrente del cliente iscritto e offre link diretto alla pagina di riscatto; per i non iscritti mostra una mini-CTA per attivare la carta e guadagnare punti sull'ordine
- La schermata di successo post-acquisto mostra i punti assegnati all'ordine (in stato pending) con un messaggio motivante (es. "+240 pt in arrivo sul tuo conto!")
- Eventuali bug o inconsistenze trovate durante il test vengono corretti

## Out of scope
- Modifiche alla struttura del database o alle regole di calcolo punti
- Modifiche al pannello admin
- Riprogettazione grafica della carta fedeltà

## Tasks
1. **Test end-to-end del flusso** — Verificare ogni step: attivazione carta (bonus benvenuto), accumulo punti su ordine (webhook), riscatto codice, applicazione al checkout (ordini standard e Stripe), annullamento codice. Correggere eventuali bug riscontrati (es. errori API, stati inconsistenti, edge case non gestiti).

2. **Punti guadagnati nel carrello** — Aggiungere nella pagina carrello (sotto il riepilogo totali) un banner che mostra i punti che il cliente guadagnerà con l'ordine corrente. Visibile solo se il programma è attivo; per gli iscritti mostra "+X pt" con moltiplicatore di tier; per i non iscritti mostra una riga promozionale con invito ad attivare.

3. **Sezione HDGaming Plus potenziata nel checkout** — Per i clienti iscritti: mostrare il saldo punti disponibili sopra il campo codice, con link diretto alla schermata di riscatto in modo che possano generare un codice senza uscire dal checkout. Per i non iscritti: sostituire la semplice sezione codice con una mini-card che spiega i punti persi (es. "Senza HDGaming Plus perdi +240 pt su questo ordine") e un link per attivare.

4. **Points earned nella schermata di successo** — Dopo il completamento dell'ordine, mostrare nel success screen un messaggio dedicato HDGaming Plus con i punti in sospeso assegnati all'ordine (es. "+240 pt in arrivo!"), con distinzione tra "punti confermati" e "in attesa di conferma ordine".

## Relevant files
- `app/loyalty-card.tsx`
- `app/redeem-points.tsx`
- `app/loyalty-history.tsx`
- `app/checkout.tsx`
- `app/(tabs)/cart.tsx`
- `app/product/[id].tsx`
- `components/LoyaltyTutorial.tsx`
- `server/loyalty-routes.ts`
- `server/routes.ts`