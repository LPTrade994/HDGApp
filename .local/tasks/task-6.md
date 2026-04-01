---
title: AI-driven ticket closure
---
# AI-driven ticket closure

## What & Why
L'assistente AI deve riconoscere quando un problema è stato risolto e proporre la chiusura del ticket al cliente — ma solo dopo che il cliente conferma. Questo elimina i ticket aperti in stallo e completa il ruolo autonomo dell'AI nel ciclo di supporto.

## Done looks like
- Il prompt di sistema dell'AI include istruzioni: quando l'AI ritiene che il problema sia risolto, appende `[SUGGEST_CLOSE]` alla fine del testo (marker nascosto al cliente)
- Il backend rileva `[SUGGEST_CLOSE]` nella risposta AI, lo rimuove dal testo visualizzato e imposta `ai_close_suggested = true` sul ticket
- DB: nuova colonna `ai_close_suggested BOOLEAN DEFAULT false` in `support_tickets`
- Nel frontend del ticket (`app/ticket/[id].tsx`), quando `ticket.ai_close_suggested === true` e il ticket non è chiuso, compare un banner "L'assistente ritiene che il problema sia risolto. Vuoi chiudere il ticket?" con due pulsanti: **Chiudi ticket** e **No, continua**
- `POST /api/tickets/:id/close` — endpoint che chiude il ticket (accessibile dal proprietario)
- `POST /api/tickets/:id/dismiss-close` — endpoint che azzera `ai_close_suggested` (rifiuto cliente)

## Out of scope
- Chiusura automatica senza conferma del cliente (quella è la scadenza, task separato)
- Modifiche all'interfaccia admin per questa feature

## Tasks
1. **DB migration** — Aggiungere la colonna `ai_close_suggested` a `support_tickets` in `server/db.ts` con `ALTER TABLE IF NOT EXISTS` idempotente.

2. **AI prompt update** — Aggiungere nel system prompt di `ai-service.ts` l'istruzione che quando l'AI ritiene che il problema sia risolto deve aggiungere `[SUGGEST_CLOSE]` in fondo al messaggio.

3. **Backend marker parsing** — Nei due handler AI asincroni di `server/routes.ts`, rilevare e rimuovere `[SUGGEST_CLOSE]`, poi impostare `ai_close_suggested = true` sulla riga del ticket.

4. **Nuovi endpoint** — Aggiungere `POST /api/tickets/:id/close` e `POST /api/tickets/:id/dismiss-close` in `server/routes.ts` con autenticazione owner (customer_id o email).

5. **Frontend banner + azioni** — In `app/ticket/[id].tsx` mostrare il banner di chiusura quando `ticket.ai_close_suggested === true` e il ticket è aperto; collegare i due pulsanti agli endpoint.

## Relevant files
- `server/ai-service.ts:263-297`
- `server/routes.ts:1331-1398,1502-1575`
- `server/db.ts:260-283`
- `app/ticket/[id].tsx`