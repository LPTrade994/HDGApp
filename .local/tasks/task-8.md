---
title: Human escalation flag + admin priority view
---
# Human escalation flag + admin priority view

## What & Why
Quando l'AI non può risolvere autonomamente un problema (es. rimborsi manuali, dispute, problemi tecnici complessi), deve poter richiamare un operatore umano. Il pannello admin deve mostrare questi ticket in evidenza con priorità, così il team non li perde.

## Done looks like
- DB: due nuove colonne in `support_tickets`:
  - `escalated_to_human BOOLEAN DEFAULT false`
  - `escalation_reason TEXT DEFAULT NULL`
- Il prompt AI include istruzioni: quando non può risolvere, aggiunge `[ESCALATE: <motivo>]` in fondo al messaggio. Il messaggio al cliente spiega che un operatore seguirà a breve.
- Il backend rileva `[ESCALATE: motivo]`, rimuove il marker, setta `escalated_to_human = true`, `escalation_reason = <motivo>`, `priority = 'urgent'` sul ticket
- Pannello admin — statistiche: nuova card "Escalazione" con conteggio ticket escalated (rosso/arancio)
- Pannello admin — filtro: opzione "Intervento umano" nel dropdown di filtro
- Pannello admin — lista: badge rosso 🔴 "Intervento umano" con il motivo dell'escalation, ticket ordinati in cima
- Pannello admin — modale ticket: banner rosso prominente con il motivo; toggle manuale on/off escalation da parte dell'admin
- `GET /api/admin/tickets`: include `escalated_to_human` e `escalation_reason`, accetta `?escalated=true`
- `GET /api/admin/tickets/stats`: aggiunge conteggio escalated
- `PUT /api/admin/tickets/:id/escalation`: toggle manuale escalation da admin

## Out of scope
- Notifiche push all'admin quando arriva una escalation (feature separata)
- Integrazione con sistemi di ticketing esterni (Zendesk, ecc.)

## Tasks
1. **DB migration** — Aggiungere `escalated_to_human` e `escalation_reason` a `support_tickets` in `server/db.ts`.

2. **AI prompt update** — Aggiungere nel system prompt di `ai-service.ts` le istruzioni per il marker `[ESCALATE: motivo]` (dopo il task #6 che gestisce già `[SUGGEST_CLOSE]`).

3. **Backend marker parsing** — Nei due handler AI asincroni di `server/routes.ts`, rilevare `[ESCALATE: motivo]`, rimuoverlo, e impostare i campi di escalation + `priority = 'urgent'` sul ticket.

4. **Admin API** — Aggiornare gli endpoint admin in `server/admin-routes.ts`: includere i campi escalation nelle GET, aggiungere filtro `?escalated=true`, aggiungere contatore nelle stats, aggiungere `PUT /api/admin/tickets/:id/escalation`.

5. **Admin UI** — Nel template HTML admin: card stats escalation, filtro dropdown, badge nella lista, banner nel modale, toggle manuale.

## Relevant files
- `server/db.ts:260-283`
- `server/ai-service.ts:263-297`
- `server/routes.ts:1331-1398,1502-1575`
- `server/admin-routes.ts`
- `server/templates/admin.html`