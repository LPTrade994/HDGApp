---
title: Ottimizzazione velocità caricamento prodotti
---
# Ottimizzazione Caricamento Prodotti

## What & Why
Velocizzare il caricamento dei prodotti nell'app mobile riducendo la latenza delle chiamate WooCommerce, diminuendo il peso dei dati trasferiti, e mostrando contenuti cached immediatamente all'apertura dell'app.

## Done looks like
- La home e le liste prodotti si caricano visibilmente più velocemente
- Riaprendo l'app, i prodotti appaiono istantaneamente dalla cache (anche senza connessione)
- La schermata di dettaglio prodotto si apre senza ritardo percepibile quando si tocca una card
- Il server non chiama WooCommerce ad ogni richiesta identica entro un intervallo di tempo configurabile

## Out of scope
- CDN per le immagini (richiede configurazione esterna su WooCommerce/hosting)
- Redis o altri sistemi di cache distribuita
- Modifica delle impostazioni del server WooCommerce

## Tasks

1. **Cache in-memory sul server** — Aggiungere un layer di cache in memoria sul server Express per le risposte WooCommerce più costose: lista prodotti (`/api/products`), categorie (`/api/categories`), e prodotto singolo (`/api/products/:id`). La cache deve avere TTL configurabile (es. 5 minuti per liste, 10 minuti per prodotto singolo) e deve essere invalidata automaticamente alla scadenza.

2. **Riduzione payload con `_fields`** — Aggiungere il parametro `_fields` alle chiamate WooCommerce per restituire solo i campi effettivamente usati dall'app (id, name, price, sale_price, images, categories, stock_status, slug, ecc.), riducendo significativamente le dimensioni delle risposte.

3. **Cache persistente lato app** — Integrare la persistenza della cache React Query su AsyncStorage, così i dati già fetchati vengono mostrati immediatamente all'apertura dell'app e aggiornati in background.

4. **Prefetch dettaglio prodotto** — Quando l'utente tocca una ProductCard, avviare immediatamente il prefetch dei dati del prodotto tramite `queryClient.prefetchQuery`, in modo che la schermata di dettaglio si apra già con i dati pronti.

## Relevant files
- `server/routes.ts`
- `lib/query-client.ts`
- `app/(tabs)/index.tsx`
- `app/product/[id].tsx`
- `components/ProductCard.tsx`