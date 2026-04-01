---
title: Ticket auto-expiration scheduler
---
# Ticket auto-expiration scheduler

## What & Why
Quando un ticket è in stato `waiting_for_customer` e il cliente non risponde entro N giorni (configurabile, default 7), il ticket viene chiuso automaticamente con un messaggio di commiato. Questo mantiene la coda ticket pulita senza intervento manuale dell'admin.

## Done looks like
- DB: nuova colonna `ticket_expiry_days INT DEFAULT 7` in `ai_settings`
- Uno scheduler (`startTicketExpiryChecker`) gira ogni ora e chiude i ticket `waiting_for_customer` con `updated_at < NOW() - INTERVAL 'N days'`
- Prima della chiusura, inserisce un messaggio AI finale ("Non abbiamo ricevuto risposta entro i termini. Il ticket viene chiuso automaticamente. Siamo sempre disponibili se hai bisogno.")
- Invia opzionalmente una push notification al cliente
- Pannello admin: il campo `ticket_expiry_days` è modificabile nella sezione impostazioni AI esistente
- Pannello admin — lista ticket: badge ⏱ sui ticket `waiting_for_customer` che mostra "Scade in X gg"

## Out of scope
- Ticket con status diverso da `waiting_for_customer` (non vengono toccati)
- Notifiche email (solo push)

## Tasks
1. **DB migration** — Aggiungere `ticket_expiry_days INT DEFAULT 7` alla tabella `ai_settings` in `server/db.ts`.

2. **Scheduler** — Creare `server/ticket-expiry.ts` con la funzione `startTicketExpiryChecker()` che usa `setInterval` (ogni ora), legge `ticket_expiry_days` da `ai_settings`, trova i ticket scaduti e li chiude con messaggio AI finale.

3. **Avvio scheduler** — Importare e chiamare `startTicketExpiryChecker()` in `server/index.ts` accanto al checker esistente del back-in-stock.

4. **Admin settings** — Esporre `ticket_expiry_days` in `GET/PUT /api/admin/ai-settings` in `server/admin-routes.ts` e aggiungere il campo input nel pannello HTML.

5. **Admin ticket list badge** — Nel template admin HTML, mostrare badge "Scade in X gg" per i ticket in attesa, calcolando i giorni dalla data `updated_at`.

## Relevant files
- `server/db.ts:260-283`
- `server/index.ts`
- `server/admin-routes.ts`
- `server/templates/admin.html`