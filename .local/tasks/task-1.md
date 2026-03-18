---
title: Carta fedeltà: codice visibile, ricerca admin, punti su prodotto
---
# Miglioramenti UX Carta Fedeltà e Pagina Prodotto

## What & Why
Tre miglioramenti al sistema fedeltà per renderlo più chiaro e coinvolgente:
1. Il codice carta attuale (HD-XXXXXX con 6 cifre) sembra un numero di carta di credito — va semplificato e reso visibile
2. Il pannello admin non permette di cercare un cliente per numero carta — funzionalità necessaria per il supporto
3. La pagina prodotto non richiama il programma punti — un'opportunità di marketing mancata che riduce l'engagement del programma fedeltà

## Done looks like
- La carta fedeltà mostra un codice corto e chiaramente non bancario (es. `HD-X4K7`), visibile in chiaro sul fronte della carta senza mascheratura, etichettato come "CODICE MEMBRO"
- Nel pannello admin, sezione "Carte emesse", è presente un campo di ricerca per trovare clienti tramite numero carta o customer ID
- Nella pagina dettaglio prodotto, sotto il prezzo, appare una riga compatta con icona stella che mostra i punti guadagnabili per quell'acquisto (es. "Acquista e guadagna +149 pt · vale €1.49"), con link alla carta fedeltà per gli utenti non ancora iscritti

## Out of scope
- Modifica ai livelli tier o ai moltiplicatori di punti
- Ricerca clienti nelle altre sezioni admin (transazioni, top clienti)
- Visualizzazione punti nelle card prodotto in elenco (solo dettaglio prodotto)

## Tasks

1. **Nuovo formato codice carta** — Modificare `generateCardNumber()` per generare un codice breve alfanumerico tipo `HD` + 4 lettere uppercase (es. `HDXK4M`), aggiornare `formatCardNumber()` per mostrarlo come `HD-XK4M` senza mascheratura, aggiornare la card UI etichettando il campo come "CODICE MEMBRO" invece di numero stile carta di credito. Aggiornare anche il campo `card_number_masked` nell'endpoint admin che ora non serve più la mascheratura.

2. **Ricerca per numero carta nel pannello admin** — Aggiungere un parametro `?search=` all'endpoint `GET /api/admin/loyalty/cards` che filtra per `card_number ILIKE` o `customer_id`. Aggiungere nella sezione "Carte emesse" dell'admin HTML un campo di ricerca con bottone che ricarica la lista filtrata.

3. **Banner punti nella pagina prodotto** — Aggiungere, subito sotto la sezione prezzo/stock nella pagina dettaglio prodotto, una riga compatta con icona medaglia che mostra i punti guadagnabili (`Math.floor(price * 10)` punti, valore in euro). Se l'utente è loggato, mostrare il testo incentivante ("Acquista e guadagna +X pt"). Se non è loggato o non è iscritto, mostrare un testo promozionale con link alla carta ("Attiva la Carta e guadagna +X pt"). Il componente non richiede chiamate API extra — calcola i punti localmente dal prezzo del prodotto con il tasso standard di 10 pt/€.

## Relevant files
- `server/loyalty-routes.ts:9-12`
- `server/admin-routes.ts:1189-1216`
- `server/templates/admin.html:641-647,1930-1960`
- `app/loyalty-card.tsx:54-75,155-175`
- `app/product/[id].tsx:100-150,265-340,580-600`