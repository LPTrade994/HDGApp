# AI Support Funnel & Escalation System

## What & Why
Potenziare il sistema di supporto IA con un funnel intelligente che distingue i ticket risolti dall'IA da quelli che richiedono intervento umano. L'obiettivo è ridurre il carico operativo sugli admin, intervenendo solo per problemi critici legati a sicurezza o perdita di denaro, mentre l'IA gestisce e chiude autonomamente le richieste ordinarie.

## Done looks like
- Nel pannello admin ogni ticket mostra chiaramente se è stato risolto dall'IA, gestito da un umano, o auto-chiuso per scadenza
- I ticket vengono classificati dall'IA in tre categorie: "AI_RESOLVED", "NEEDS_HUMAN", "AUTO_CLOSED"
- L'IA può chiudere autonomamente un ticket quando è sicura di aver risolto il problema, inserendo una nota di chiusura
- I ticket senza risposta dell'utente da X giorni (configurabile, default 5 giorni) si auto-chiudono con messaggio automatico
- Nella dashboard admin ci sono statistiche: % ticket risolti dall'IA, % escalati, % auto-chiusi
- Gli admin ricevono notifica push SOLO per i ticket escalati (sicurezza/rimborsi/perdita di denaro)
- I ticket escalati vengono contrassegnati con un badge visivo "RICHIEDE INTERVENTO" nel pannello admin
- L'IA valuta ogni messaggio entrante e decide: risponde autonomamente, oppure segnala escalation con motivazione
- Il motivo dell'escalation è visibile all'admin (es. "Richiesta rimborso ordine #1234", "Segnalazione account compromesso")

## Out of scope
- Integrazione con sistemi CRM esterni
- Chatbot con flussi a scelta multipla (il funnel è basato su IA, non su alberi decisionali fissi)
- Cambio del frontend utente (l'esperienza chat rimane uguale per il cliente)

## Tasks
1. **Schema DB - campi escalation e risoluzione** — Aggiungere alle tabelle `support_tickets`: `resolved_by` (enum: ai/human/auto_closed/pending), `escalation_level` (enum: none/low/high), `escalation_reason` (text), `auto_close_at` (timestamp), `ai_closed_at` (timestamp). Creare la migrazione Drizzle.

2. **Logica IA di classificazione** — Nel servizio AI (`ai-service.ts`), dopo ogni risposta generata, fare in modo che l'IA valuti anche: (a) se il problema è risolto → chiude il ticket e imposta `resolved_by = 'ai'`; (b) se rileva problemi di sicurezza o economici → setta `escalation_level = 'high'` e popola `escalation_reason`; (c) altrimenti → risponde normalmente e imposta `auto_close_at` a oggi + 5 giorni. La classificazione avviene tramite un secondo prompt strutturato che restituisce JSON con campi `action`, `reason`, `close_ticket`.

3. **Auto-close scheduler** — Aggiungere un job schedulato lato backend (setInterval o node-cron) che ogni ora cerca i ticket con `auto_close_at` nel passato e stato `open` o `waiting_for_customer`, li chiude con messaggio automatico ("Questo ticket è stato chiuso automaticamente dopo 5 giorni di inattività. Se hai ancora bisogno di aiuto, apri un nuovo ticket.") e imposta `resolved_by = 'auto_closed'`.

4. **Notifiche push admin solo per escalation** — Quando un ticket riceve `escalation_level = 'high'`, inviare notifica push a tutti gli admin registrati nel sistema con titolo e motivazione del problema. Non inviare notifiche per ticket che l'IA gestisce autonomamente.

5. **Pannello admin - visibilità e filtri** — Nelle route admin, aggiungere ai dati del ticket i nuovi campi. Aggiungere endpoint per statistiche aggregate (`/api/admin/ticket-stats`): totale ticket, % risolti da IA, % escalati, % auto-chiusi. Aggiungere filtro per `escalation_level` e `resolved_by` nella lista ticket admin.

6. **UI admin - badge, filtri e statistiche** — Nel pannello admin (frontend React Native o web), mostrare: badge colorato "RICHIEDE INTERVENTO" sui ticket escalati, badge "IA" sui ticket risolti dall'IA, badge "SCADUTO" sugli auto-chiusi. Aggiungere sezione statistiche nella dashboard admin con le percentuali di risoluzione. Aggiungere filtro rapido per vedere solo i ticket escalati.

## Relevant files
- `server/ai-service.ts`
- `server/db.ts`
- `server/admin-routes.ts`
- `server/routes.ts`
- `app/admin`
