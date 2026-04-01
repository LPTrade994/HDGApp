# Widget supporto per sito web

## What & Why
Il sistema di ticketing dell'app funziona già perfettamente per gli utenti mobile. L'obiettivo è estenderlo al sito web hdgaming.it, così tutti i ticket — sia dall'app che dal sito — finiscono nello stesso backend e sono gestibili dal pannello admin dell'app, con AI auto-reply attivo anche per i ticket web.

## Done looks like
- Esiste una pagina web accessibile via URL (es. `https://<dominio>/supporto`) con un form per inviare un ticket: nome, email, oggetto, categoria, messaggio
- La pagina è stilizzata con il brand HDGaming (sfondo scuro, rosso accent) e funziona bene su mobile browser
- Il form invia il ticket al backend esistente; l'AI risponde automaticamente come per i ticket dell'app
- Il ticket appare nel pannello admin dell'app con un badge "WEB" per distinguerlo da quelli inviati dall'app
- La pagina mostra una conferma con il numero ticket e l'invito a controllare la mail per le risposte
- Il backend accetta richieste CORS da `hdgaming.it` (configurabile via variabile d'ambiente `EXTRA_ALLOWED_ORIGINS`)
- L'admin può filtrare i ticket per sorgente (app / web)

## Out of scope
- Login sul sito web (i ticket web sono sempre come ospite, con email)
- Una dashboard web completa per tracciare i ticket (solo il form di invio)
- Notifiche push per i ticket web (non ci sono token push per utenti web)

## Tasks
1. **Campo `source` nel DB e nell'API** — Aggiungere la colonna `source` (valori: `app`, `web`, default `app`) alla tabella `support_tickets`. Aggiornare `POST /api/tickets` per accettare il parametro opzionale `source` e salvarlo. Nessun breaking change.

2. **CORS per domini esterni** — Aggiornare la funzione `setupCors` in `server/index.ts` per leggere una variabile d'ambiente `EXTRA_ALLOWED_ORIGINS` (lista separata da virgole) e aggiungerla ai domini consentiti. Configurare il valore con `hdgaming.it`.

3. **Pagina web del widget** — Creare una route Express `GET /supporto` che serve una pagina HTML standalone (no React, puro HTML/CSS/JS) con il form di supporto. Design dark brand-coerente, form con validazione base, POST all'API esistente, stato di successo/errore chiari.

4. **Aggiornamento admin nell'app** — Nel pannello admin (`app/admin.tsx`) mostrare un badge `WEB` o `APP` accanto ai ticket che arrivano dal sito. Aggiungere filtro per sorgente nella lista ticket admin.

## Relevant files
- `server/index.ts:19-56`
- `server/routes.ts:1306-1329`
- `server/db.ts`
- `app/admin.tsx`
