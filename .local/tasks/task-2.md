---
title: Miglioramento IA Assistenza Clienti
---
# Miglioramento IA Assistenza Clienti

## What & Why
Potenziare il sistema di risposta automatica AI nei ticket di supporto con quattro miglioramenti concreti:

1. **Gemini 2.5 Flash come modello primario** — Attualmente il sistema usa Groq llama-3.1-8b-instant come primario e Gemini come fallback. Va invertito: Gemini 2.5 Flash diventa il primario (modello attuale: `gemini-2.5-flash`, già configurato ma usato solo come backup).

2. **Exponential backoff per il rate limit di Gemini** — Il piano gratuito di Gemini ha un limite di 15 RPM. Invece di fallire subito al primo 429, il servizio deve ritentare con attese esponenziali (1s → 2s → 4s → 8s) fino a un massimo configurabile, evitando crash e garantendo la risposta anche nei picchi.

3. **Contesto completo: profilo utente + ordini + knowledge base** — Quando viene aperto un ticket, l'AI riceve nel contesto: (a) gli ultimi N ordini del cliente con stato, prodotti acquistati e tracking, (b) le FAQ attive dal DB, (c) le impostazioni operative (soglia spedizione gratuita, politica resi in giorni, ecc.), (d) le policy testuali configurabili dall'admin. L'AI può così dare risposte dirette e personalizzate ("il tuo ordine #1234 è stato spedito il 15/03 con tracking XYZ") senza rimbalzare subito all'operatore umano.

4. **System prompt da dipendente esperto + autonomia** — Le istruzioni al modello cambiano approccio: l'AI deve comportarsi come un dipendente con piena conoscenza del catalogo e delle policy, e deve tentare di risolvere il ticket autonomamente. Solo quando il problema richiede un'azione manuale (rimborso effettivo, gestione eccezione, azione su piattaforma terza) deve coinvolgere l'operatore, spiegando perché. Niente risposte evasive del tipo "un nostro operatore ti contatterà" se il problema è risolvibile con le informazioni disponibili.

## Done looks like
- Un cliente scrive "dove è il mio ordine?" → l'AI risponde con il numero d'ordine reale, la data di spedizione e il tracking se disponibile, senza coinvolgere operatori
- Un cliente chiede "come faccio un reso?" → l'AI spiega la procedura esatta (giorni, condizioni, contatto) usando i valori reali configurati nel backend
- Un cliente chiede informazioni su un prodotto che ha acquistato → l'AI vede l'ordine e risponde contestualmente
- La risposta automatica arriva anche sotto carico (15 RPM Gemini gratuito) grazie al backoff: nessun crash, al massimo un ritardo di risposta
- Gemini 2.5 Flash è il modello primario; Groq llama è il fallback in caso Gemini sia irraggiungibile dopo tutti i retry
- L'admin può configurare le policy testuali (spedizioni, resi, pagamenti, garanzia) da una nuova sezione del pannello admin senza toccare il codice
- L'admin può abilitare/disabilitare la risposta automatica AI da pannello

## Out of scope
- Chat AI multi-turno in tempo reale (solo risposta automatica al primo messaggio del ticket)
- Accesso al catalogo completo WooCommerce in real-time (troppo voluminoso; le informazioni di prodotto arrivano tramite gli ordini già presenti nel profilo cliente)
- Addestramento o fine-tuning del modello
- Risposta AI ai messaggi di follow-up (solo apertura ticket)

## Tasks

1. **Schema DB — tabella `ai_settings`** — Aggiungere in `db.ts` la creazione di `ai_settings` con: `auto_reply_enabled` (bool, default true), `system_prompt_extra` (text, istruzioni aggiuntive personalizzabili, default vuoto), `policy_shipping` (text), `policy_returns` (text), `policy_payments` (text), `policy_warranty` (text), `max_retry_attempts` (int, default 4), `updated_at`. Inserire valori di default realistici basati sulle impostazioni già presenti nel DB (soglia spedizione gratuita 39.99€, reso entro 14 giorni, ecc.).

2. **Refactor `ai-service.ts` — Gemini primario + exponential backoff + contesto ricco** — Invertire la priorità: Gemini 2.5 Flash diventa primario, Groq fallback. Implementare exponential backoff sul client Gemini: al 429, aspettare `Math.min(initialDelay * 2^attempt, maxDelay)` ms prima di ritentare, fino a `max_retry_attempts` volte. Aggiungere una funzione `buildContext(pool, customerId, orderId)` che recupera: (a) ultimi 5 ordini del cliente da WooCommerce API (numero, stato, prodotti, data, tracking se disponibile), (b) FAQ attive dal DB, (c) impostazioni loyalty e spedizione (soglia gratuita, ecc.), (d) policy testuali da `ai_settings`. Riscrivere il system prompt con il tono e l'approccio del dipendente esperto: l'AI ha piena autonomia per risolvere, coinvolge l'operatore solo se serve un'azione manuale che non può compiere direttamente.

3. **Aggiornare il call site in `routes.ts`** — Nella POST `/api/tickets`, passare a `generateTicketReply` anche il `customer_id` e l'`order_id`/`order_number` già presenti nel body del ticket. La funzione si occuperà internamente di arricchire il contesto. Aggiungere un check su `ai_settings.auto_reply_enabled` prima di tentare la chiamata AI.

4. **Endpoint admin per AI settings** — Aggiungere in `admin-routes.ts`: GET `/api/admin/ai/settings` (legge `ai_settings` + include preview della knowledge base: FAQ attive, policy operative correnti) e PUT `/api/admin/ai/settings` (aggiorna i campi configurabili). Validare i tipi e i valori prima del salvataggio.

5. **UI admin — sezione "Intelligenza Artificiale"** — Nel pannello admin (lato web, `app/admin.tsx` o router equivalente), aggiungere una nuova voce di navigazione con una schermata che mostra: toggle on/off risposta automatica, text area per istruzioni aggiuntive, quattro campi per le policy testuali, sezione "Anteprima knowledge base" (FAQ e policy attive che l'AI riceverà), pulsante salva. Stile coerente con il resto del pannello.

## Relevant files
- `server/ai-service.ts`
- `server/db.ts`
- `server/admin-routes.ts`
- `server/routes.ts:1306-1390`
- `app/admin.tsx`