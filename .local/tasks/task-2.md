---
title: Previsioni di consegna dinamiche
---
# Previsioni di Consegna Dinamiche e Persuasive

## What & Why
Sostituire i testi statici sulle spedizioni con un sistema dinamico di previsione consegna che:
- Mostra un countdown live alla soglia delle 15:00 per la spedizione in giornata
- Stima la finestra di consegna in base alla zona geografica del cliente (CAP)
- Gestisce automaticamente weekend e festivi
- Adatta il messaggio al tipo di prodotto: disponibile, pre-ordine, in arrivo, non disponibile
- È visivamente curato e persuasivo, valorizzando la logistica proprietaria dell'azienda

La velocità di spedizione è un punto di forza differenziante: comunicarla bene aumenta la conversione.

## Done looks like

**Prodotti disponibili (instock):**
- Prima delle 15:00 nei giorni lavorativi: countdown live "Ordina entro 2h 14m → Spedizione oggi!"
- Dopo le 15:00 o nel weekend: "Ordina entro le 15:00 → Spedizione domani" (lunedì se è venerdì sera o weekend)
- La finestra di consegna stimata varia per zona geografica (dal CAP dell'utente loggato):
  - Nord Italia: 1-2 giorni lavorativi
  - Centro Italia: 2-3 giorni lavorativi
  - Sud Italia: 3-4 giorni lavorativi
  - Isole (Sicilia, Sardegna): 4-5 giorni lavorativi
  - Senza CAP noto: "1-3 giorni lavorativi" generico

**Prodotti pre-ordine (onbackorder con data di uscita futura):**
- Non mostra countdown alle 15:00 (irrilevante)
- Mostra: "Pre-ordine · Uscita prevista: [data rilascio]"
- Mostra: "Consegna stimata entro il [data rilascio + 3 giorni lavorativi]"
- Tono informativo/attesa, non urgente

**Prodotti in arrivo (onbackorder senza data certa):**
- Non mostra countdown
- Mostra: "In arrivo · Consegna prevista in 7-10 giorni lavorativi"
- Suggerisce di aggiungerlo al carrello per garantirsi la priorità

**Prodotti non disponibili (outofstock):**
- Mostra solo "Non disponibile" senza stime

Il componente appare:
- Nel dettaglio prodotto (versione `full`, con countdown prominente e badge "Logistica propria")
- Nel carrello (versione `compact`, una riga persuasiva basata sullo stato degli articoli presenti)

## Out of scope
- Integrazione con API di tracking corrieri in tempo reale
- Calcolo festivi italiani automatico (solo weekend)
- Stima per spedizioni internazionali oltre l'Europa

## Tasks

1. **Hook `useDeliveryEstimate`** — Creare un hook che riceve `stockStatus`, `releaseDateIso` e il CAP dell'utente (da AuthContext). Calcola: se oggi è giorno lavorativo, quanto manca alle 15:00 (countdown live aggiornato ogni secondo), la data di spedizione (oggi vs giorno lavorativo successivo), la finestra di consegna per zona geografica dal CAP. Gestisce i quattro stati prodotto: disponibile, pre-ordine (con data), in arrivo (senza data), non disponibile. Espone tutti i valori necessari al componente visivo.

2. **Componente `DeliveryEstimate`** — Costruire il componente visivo in due varianti: `full` (scheda prodotto — countdown prominente, data spedizione, finestra consegna per zona, badge "Logistica propria") e `compact` (carrello — singola riga persuasiva). Il componente mostra messaggi e colori diversi per ciascuno dei quattro stati prodotto: verde/urgente per disponibile, giallo/attesa per pre-ordine, blu/informativo per in arrivo, grigio/disabilitato per non disponibile.

3. **Integrazione scheda prodotto** — Sostituire l'attuale blocco `shippingInfo` statico nel dettaglio prodotto con il nuovo componente `DeliveryEstimate` in modalità `full`. Passare `stockStatus` e `releaseDateIso` già disponibili nel contesto della pagina.

4. **Integrazione carrello** — Aggiungere il componente `DeliveryEstimate` in modalità `compact` nel footer del carrello, sopra il riepilogo costi. Determinare il messaggio in base agli articoli presenti: se tutti disponibili mostra il countdown, se ci sono pre-ordini lo segnala, se misti mostra la stima più conservativa.

## Relevant files
- `components/ProductCard.tsx`
- `app/product/[id].tsx:142-162,350-360`
- `app/(tabs)/cart.tsx:294-360`
- `app/(tabs)/index.tsx:434-439`
- `contexts/AuthContext.tsx`
- `contexts/CartContext.tsx`