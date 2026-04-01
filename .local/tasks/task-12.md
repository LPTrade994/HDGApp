---
title: Export & Import Settaggi Backend
---
# Export & Import Settaggi Backend

## What & Why
Aggiungere due endpoint API al backend (esporta e importa) e i relativi pulsanti nell'admin dashboard, per permettere di scaricare tutti i settaggi in un file JSON e ricaricarli in un'altra istanza o dopo un reset del database.

## Done looks like
- Nell'admin dashboard compare una sezione "Backup & Ripristino" con due pulsanti: "Esporta Settaggi" e "Importa Settaggi"
- Cliccando "Esporta" viene scaricato un file `hdgaming-settings-YYYY-MM-DD.json` con tutti i dati delle tabelle di configurazione
- Cliccando "Importa" si può scegliere un file JSON precedentemente esportato, che sovrascrive i settaggi correnti
- L'import mostra un messaggio di conferma/errore chiaro
- I dati esportati coprono: `app_settings`, `slider_banners`, `featured_categories`, `faq_items`, `loyalty_settings`, `ai_settings`

## Out of scope
- Export di dati transazionali (ordini, punti fedeltà dei clienti, ticket supporto, cronologia notifiche)
- Export delle password degli admin
- Migrazione automatica tra versioni di schema diverse

## Tasks
1. **Endpoint di export** — Aggiungere `GET /api/admin/settings/export` che legge tutte le tabelle di configurazione e restituisce un JSON strutturato con una chiave per ogni tabella.

2. **Endpoint di import** — Aggiungere `POST /api/admin/settings/import` che riceve il JSON, valida la struttura e usa upsert/replace per sovrascrivere i dati nelle tabelle di configurazione (svuota e reinserisce slider_banners, featured_categories, faq_items; upsert per app_settings, loyalty_settings, ai_settings).

3. **UI nell'admin dashboard** — Aggiungere una sezione "Backup & Ripristino" visibile nella dashboard admin con i due pulsanti, gestione del file picker per l'import e feedback visivo (loading, successo, errore).

## Relevant files
- `server/admin-routes.ts`
- `server/db.ts`