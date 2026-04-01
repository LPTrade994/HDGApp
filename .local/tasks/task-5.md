---
title: AI typing indicator e UX funnel assistenza
---
# AI Typing Indicator e UX Funnel Assistenza

## What & Why
Due problemi in un task correlato:

1. **Blocco UI durante invio**: `POST /api/tickets` e `POST /api/tickets/:id/messages` aspettano la generazione AI (~5-15s) prima di rispondere. L'app mostra uno spinner bloccante per tutto quel tempo, pessima UX.

2. **AI non valorizzata**: nessun riferimento all'assistente AI nelle schermate di supporto. L'utente non sa che riceverà risposta automatica e immediata — è invece un punto di forza da comunicare.

## Done looks like
- Inviare un messaggio (nuovo ticket o reply) risponde immediatamente (<1s) all'utente
- Nella chat del ticket appare una bolla "Assistente AI sta scrivendo..." animata (tre puntini pulsanti) subito dopo l'invio
- La bolla sparisce automaticamente quando arriva la risposta AI (grazie al polling ogni 2s attivo durante attesa)
- Nella schermata "Assistenza" (`support.tsx`) compare un banner hero che spiega l'AI: risponde in pochi secondi, disponibile sempre, risolve la maggior parte dei problemi, team umano sempre disponibile per casi complessi
- Nel form "Nuovo ticket" (`new-ticket.tsx`) l'intro avvisa che l'AI risponderà quasi subito e il bottone di invio non resta bloccato a lungo

## Out of scope
- Modifiche al modello AI o alla logica di generazione
- Notifiche push (già implementate)
- Interfaccia admin

## Tasks

1. **Backend async AI** — In `POST /api/tickets` e `POST /api/tickets/:id/messages`, rispondere al client immediatamente dopo aver salvato il messaggio dell'utente, poi far girare la generazione AI e il salvataggio della risposta in background (promise non attesa + error catch). Assicurarsi che la risposta includa i dati necessari al frontend (ticket id, messaggio salvato).

2. **Typing indicator in chat** — In `app/ticket/[id].tsx`, dopo che l'utente invia un messaggio, mostrare una bolla animata "sta scrivendo" (tre puntini che pulsano con Animated API) nella posizione del messaggio AI. Impostare il refetchInterval a 2s mentre si attende la risposta (invece di 5s) e a 10s a riposo. La bolla scompare non appena il polling riceve un nuovo messaggio AI. Usare lo stesso stile visivo della bolla AI (viola `#6C5CE7`).

3. **UX funnel AI in support.tsx** — Aggiungere sopra la sezione "Assistenza diretta" un banner hero con gradiente viola, icona sparkles, titolo "Assistente AI — Risposta immediata" e sottotitolo che spiega: risponde in secondi, disponibile 24/7, copre la maggior parte dei problemi, team umano sempre pronto per i casi complessi.

4. **UX new-ticket.tsx** — Sostituire il testo intro generico con uno che metta in evidenza l'AI ("Il nostro assistente AI risponde in pochi secondi..."). Dopo l'invio, navigare subito al ticket appena creato (senza aspettare lo spinner lungo), così l'utente vede direttamente la bolla "sta scrivendo".

## Relevant files
- `server/routes.ts:1306-1403,1467-1590`
- `app/ticket/[id].tsx`
- `app/new-ticket.tsx`
- `app/support.tsx`