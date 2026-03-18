---
title: Risposte AI automatiche ai ticket di supporto
---
# Risposte AI automatiche ai ticket di supporto

## What & Why
Quando un cliente apre un nuovo ticket di assistenza, un LLM (Google Gemini o Groq, selezionabile tramite env) elabora il messaggio e genera automaticamente una prima risposta di primo livello prima che intervenga un operatore umano. Questo riduce i tempi di attesa, filtra le richieste semplici e garantisce al cliente un feedback immediato.

## Done looks like
- Aprendo un nuovo ticket dall'app, il cliente vede subito una risposta automatica dell'AI nel thread di chat, distinguibile da un badge "Assistente AI" (icona robot/sparkle) invece del normale avatar admin.
- La risposta AI identifica la categoria del problema (spedizione, reso, info prodotto, ecc.) e tenta di risolverlo o chiede i dati mancanti (es. numero d'ordine).
- Lo stato del ticket viene aggiornato automaticamente a `waiting_for_customer` dopo la risposta AI.
- La risposta AI è salvata nel database come messaggio di tipo `ai` con sender_name "Assistente AI".
- Se la chiave API non è configurata, il flusso di creazione ticket funziona comunque senza errori (fallback silenzioso).
- L'admin vede chiaramente nel pannello che il primo messaggio è stato generato dall'AI.

## Out of scope
- Conversazioni multi-turno con l'AI (solo risposta iniziale automatica).
- Fine-tuning o addestramente del modello.
- Selezione dinamica del modello dall'admin panel (solo via env).
- Risposta AI ai messaggi successivi del cliente (solo al primo messaggio del ticket).

## Tasks

1. **Servizio AI backend** — Creare un modulo `server/ai-service.ts` che espone una funzione `generateTicketReply(ticket, message)`. La funzione chiama l'API di Google Gemini (o Groq come alternativa) con un system prompt da e-commerce, gestisce la chiave API da env (`GEMINI_API_KEY` / `GROQ_API_KEY`), e restituisce la risposta testuale. Includere la gestione degli errori con fallback silenzioso.

2. **Integrazione nel flusso di creazione ticket** — Nella route `POST /api/tickets`, dopo aver salvato il messaggio utente, invocare `generateTicketReply` e salvare la risposta come messaggio con `sender_type = 'ai'` e `sender_name = 'Assistente AI'`. Aggiornare lo stato del ticket a `waiting_for_customer` e aggiungere una colonna se necessaria. Aggiungere `waiting_for_customer` anche agli stati già gestiti da admin e user.

3. **DB: nuovo sender_type e stato ticket** — Aggiungere `'ai'` come valore valido per `sender_type` in `ticket_messages` e `'waiting_for_customer'` come stato valido per `support_tickets`. Eseguire la migrazione SQL necessaria.

4. **Frontend: rendering del messaggio AI con badge** — Nel componente di chat `app/ticket/[id].tsx`, aggiungere un caso per `sender_type === 'ai'`: bolla di colore distinto (es. viola/indaco o grigio scuro), avatar con icona sparkle/robot, badge testuale "Assistente AI" sopra la bolla. Aggiornare anche `STATUS_CONFIG` per mostrare lo stato `waiting_for_customer` come "In attesa di risposta". Aggiornare la lista ticket `app/my-tickets.tsx` per mostrare il badge AI sull'ultimo messaggio dove appropriato.

5. **Admin panel: indicatore AI** — Nel pannello admin (sezione Ticket), indicare visivamente quando l'ultimo messaggio è dell'AI e rendere `waiting_for_customer` uno stato selezionabile nella dropdown di aggiornamento stato.

## Relevant files
- `server/routes.ts:1262-1313`
- `app/ticket/[id].tsx`
- `app/my-tickets.tsx`
- `app/new-ticket.tsx`
- `server/index.ts`