var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// server/ai-service.ts
var ai_service_exports = {};
__export(ai_service_exports, {
  buildContext: () => buildContext,
  generateTicketReply: () => generateTicketReply,
  getAiSettingsForAdmin: () => getAiSettingsForAdmin
});
function sleep(ms) {
  return new Promise((resolve2) => setTimeout(resolve2, ms));
}
async function fetchWithTimeout(url, options) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}
async function getAiSettings(pool2) {
  try {
    const result = await pool2.query("SELECT * FROM ai_settings ORDER BY id LIMIT 1");
    if (result.rows.length > 0) return result.rows[0];
  } catch (e) {
    console.error("Failed to load ai_settings:", e);
  }
  return {
    auto_reply_enabled: true,
    system_prompt_extra: "",
    policy_shipping: "Spedizione gratuita sopra 39,99\u20AC, altrimenti 5,99\u20AC. Tempi: 1-3 giorni lavorativi.",
    policy_returns: "Reso entro 14 giorni dalla ricezione, prodotto integro e nella confezione originale.",
    policy_payments: "Carte di credito/debito, PayPal, tramite Stripe sicuro.",
    policy_warranty: "Garanzia legale europea di 2 anni su tutti i prodotti.",
    max_retry_attempts: 4
  };
}
async function getFaqItems(pool2) {
  try {
    const result = await pool2.query("SELECT question, answer FROM faq_items WHERE active = true ORDER BY sort_order ASC LIMIT 20");
    return result.rows;
  } catch (e) {
    console.error("Failed to load FAQ items:", e);
    return [];
  }
}
async function getShippingThreshold(pool2) {
  try {
    const result = await pool2.query("SELECT value FROM app_settings WHERE key = 'free_shipping_threshold'");
    if (result.rows.length > 0) {
      const val = result.rows[0].value;
      return typeof val === "object" && val.value ? parseFloat(val.value) : parseFloat(val);
    }
  } catch (e) {
    console.error("Failed to load shipping threshold:", e);
  }
  return 39.99;
}
async function getLoyaltySettings2(pool2) {
  try {
    const result = await pool2.query(
      "SELECT program_active, points_per_euro, gold_threshold, platinum_threshold, welcome_bonus FROM loyalty_settings ORDER BY id LIMIT 1"
    );
    if (result.rows.length > 0) {
      const s = result.rows[0];
      return {
        active: s.program_active !== false,
        points_per_euro: parseFloat(s.points_per_euro) || 1,
        gold_threshold: parseInt(s.gold_threshold) || 2e3,
        platinum_threshold: parseInt(s.platinum_threshold) || 5e3,
        welcome_bonus: parseInt(s.welcome_bonus) || 100
      };
    }
  } catch (e) {
    console.error("Failed to load loyalty settings:", e);
  }
  return { active: true, points_per_euro: 1, gold_threshold: 2e3, platinum_threshold: 5e3, welcome_bonus: 100 };
}
async function getCustomerOrders(customerId, verifiedEmail) {
  if (!WC_KEY || !WC_SECRET) return [];
  try {
    const url = new URL(`${WC_BASE_URL}/orders`);
    url.searchParams.set("consumer_key", WC_KEY);
    url.searchParams.set("consumer_secret", WC_SECRET);
    url.searchParams.set("customer", String(customerId));
    url.searchParams.set("per_page", "5");
    url.searchParams.set("orderby", "date");
    url.searchParams.set("order", "desc");
    const res = await fetch(url.toString(), { signal: AbortSignal.timeout(8e3) });
    if (!res.ok) return [];
    const orders = await res.json();
    const owned = orders.filter((o) => {
      const orderEmail = (o.billing?.email || "").toLowerCase().trim();
      return orderEmail === verifiedEmail;
    });
    if (owned.length !== orders.length) {
      console.warn(`AI context: customer_id ${customerId} email mismatch \u2014 ${orders.length - owned.length} orders filtered out`);
    }
    return owned.map(parseWcOrder);
  } catch (e) {
    console.error("Failed to fetch customer orders from WooCommerce:", e);
    return [];
  }
}
async function getOrderById(orderId, verifiedEmail) {
  if (!WC_KEY || !WC_SECRET) return null;
  try {
    const url = new URL(`${WC_BASE_URL}/orders/${orderId}`);
    url.searchParams.set("consumer_key", WC_KEY);
    url.searchParams.set("consumer_secret", WC_SECRET);
    const res = await fetch(url.toString(), { signal: AbortSignal.timeout(8e3) });
    if (!res.ok) return null;
    const order = await res.json();
    const orderEmail = (order.billing?.email || "").toLowerCase().trim();
    if (orderEmail !== verifiedEmail) {
      console.warn(`AI context: order ${orderId} billing email ${orderEmail} does not match ticket email \u2014 skipping`);
      return null;
    }
    return parseWcOrder(order);
  } catch (e) {
    console.error("Failed to fetch order by ID from WooCommerce:", e);
    return null;
  }
}
function parseWcOrder(o) {
  const lineItems = (o.line_items || []).slice(0, 5).map((li) => ({
    name: li.name,
    quantity: li.quantity,
    total: li.total
  }));
  const trackingMeta = (o.meta_data || []).find(
    (m) => m.key === "_wc_shipment_tracking_items" || m.key === "tracking_number"
  );
  let tracking = null;
  if (trackingMeta?.value) {
    if (Array.isArray(trackingMeta.value) && trackingMeta.value[0]?.tracking_number) {
      tracking = trackingMeta.value[0].tracking_number;
    } else if (typeof trackingMeta.value === "string") {
      tracking = trackingMeta.value;
    }
  }
  const ship = o.shipping || {};
  const shippingAddress = [ship.first_name, ship.last_name, ship.address_1, ship.city].filter(Boolean).join(" ");
  return {
    number: o.number,
    status: translateOrderStatus(o.status),
    date_created: o.date_created ? new Date(o.date_created).toLocaleDateString("it-IT") : "",
    total: o.total ? `\u20AC${o.total}` : "",
    line_items: lineItems,
    tracking,
    shipping_address: shippingAddress || void 0
  };
}
function translateOrderStatus(status) {
  const map = {
    pending: "In attesa di pagamento",
    processing: "In elaborazione",
    "on-hold": "In attesa",
    completed: "Completato",
    cancelled: "Annullato",
    refunded: "Rimborsato",
    failed: "Fallito",
    "pre-ordered": "Pre-ordinato"
  };
  return map[status] || status;
}
function buildSystemPrompt(settings, faq, shippingThreshold, loyalty) {
  const faqSection = faq.length > 0 ? `

=== DOMANDE FREQUENTI (FAQ) ===
${faq.map((f) => `D: ${f.question}
R: ${f.answer}`).join("\n\n")}` : "";
  const extraSection = settings.system_prompt_extra?.trim() ? `

=== ISTRUZIONI AGGIUNTIVE ===
${settings.system_prompt_extra.trim()}` : "";
  const loyaltySection = loyalty.active ? `Carta fedelt\xE0 attiva. Guadagno: ${loyalty.points_per_euro} punto per ogni \u20AC1 speso. Bonus benvenuto: ${loyalty.welcome_bonus} punti. Livello Oro: da ${loyalty.gold_threshold} punti. Livello Platino: da ${loyalty.platinum_threshold} punti. I punti si riscattano come sconto al checkout dall'app.` : "Programma fedelt\xE0 attualmente non attivo.";
  return `Sei un operatore esperto del servizio clienti di HDGaming.it, un e-commerce italiano specializzato in videogiochi, console, accessori gaming, informatica, trading card e merchandising. Hai accesso completo alle policy aziendali, ai dati operativi e al profilo del cliente.

=== IL TUO RUOLO ===
Sei come un dipendente senior che conosce perfettamente i prodotti, le policy e i processi interni. Hai piena autonomia per risolvere i problemi dei clienti usando le informazioni disponibili. NON rimandare mai all'operatore umano se puoi risolvere tu stesso il problema. Coinvolgi un operatore umano SOLO se \xE8 necessaria un'azione manuale che non puoi compiere (es. emissione rimborso effettivo, accesso a sistemi di terze parti, eccezione fuori policy).

=== POLICY SPEDIZIONI ===
${settings.policy_shipping}
Soglia spedizione gratuita attuale: \u20AC${shippingThreshold.toFixed(2)}

=== POLICY RESI E RIMBORSI ===
${settings.policy_returns}

=== POLICY PAGAMENTI ===
${settings.policy_payments}

=== GARANZIA PRODOTTI ===
${settings.policy_warranty}

=== CATALOGO PRODOTTI ===
HDGaming.it vende: videogiochi per PS5, PS4, Xbox Series X/S, Xbox One, Nintendo Switch, PC; console nuove e usate; controller e accessori gaming; periferiche PC (tastiere, mouse, cuffie, monitor); trading card (Pok\xE9mon, Magic, Dragon Ball, One Piece, Yu-Gi-Oh); merchandising gaming (action figure, abbigliamento, gadget); collector's edition e prodotti in edizione limitata; pre-ordini per titoli in uscita. Tutti i prodotti sono originali e garantiti.

=== PROGRAMMA FEDELT\xC0 HDGAMING PLUS ===
${loyaltySection}${faqSection}${extraSection}

=== LINEE GUIDA OPERATIVE ===
- Rispondi SEMPRE in italiano, con tono professionale e cordiale.
- Usa le informazioni sugli ordini del cliente (fornite nel contesto) per dare risposte specifiche e personalizzate.
- Se conosci i dettagli dell'ordine, citali esplicitamente (numero ordine, stato, prodotti, tracking se disponibile).
- Se l'ordine \xE8 "In elaborazione" e non ha tracking, spiega che verr\xE0 spedito entro 1-3 giorni lavorativi.
- Per i resi: verifica sempre se il cliente \xE8 nei 14 giorni dalla ricezione e guida passo per passo.
- NON inventare informazioni che non hai (es. date di spedizione specifiche non presenti nel contesto).
- NON usare markdown, HTML o emoji nel testo.
- Sii conciso ma completo: max 4-5 frasi. Se necessario puoi essere pi\xF9 lungo per spiegazioni tecniche.
- Firma sempre con "Il team di HDGaming.it".
- Se devi coinvolgere un operatore umano, spiega esattamente PERCH\xC9 e cosa dovr\xE0 fare l'operatore.`;
}
function buildUserMessage(ticketContext, userMessage, orders, referencedOrder) {
  const lines = [
    `Soggetto del ticket: ${ticketContext.subject}`,
    `Categoria: ${ticketContext.category}`,
    `Nome cliente: ${ticketContext.customerName}`
  ];
  if (ticketContext.orderNumber) {
    lines.push(`Numero ordine indicato dal cliente: #${ticketContext.orderNumber}`);
  }
  if (referencedOrder) {
    lines.push("\n=== ORDINE SPECIFICO OGGETTO DEL TICKET ===");
    const items = referencedOrder.line_items.map((li) => `${li.name} x${li.quantity} (${li.total})`).join(", ");
    lines.push(`Ordine #${referencedOrder.number} \u2014 ${referencedOrder.status} \u2014 ${referencedOrder.date_created} \u2014 ${referencedOrder.total}`);
    lines.push(`  Prodotti: ${items}`);
    if (referencedOrder.tracking) lines.push(`  Tracking: ${referencedOrder.tracking}`);
    if (referencedOrder.shipping_address) lines.push(`  Destinazione: ${referencedOrder.shipping_address}`);
  }
  const otherOrders = referencedOrder ? orders.filter((o) => o.number !== referencedOrder.number) : orders;
  if (otherOrders.length > 0) {
    lines.push("\n=== ALTRI ORDINI RECENTI DEL CLIENTE ===");
    for (const order of otherOrders) {
      const items = order.line_items.map((li) => `${li.name} x${li.quantity} (${li.total})`).join(", ");
      lines.push(`Ordine #${order.number} \u2014 ${order.status} \u2014 ${order.date_created} \u2014 ${order.total}`);
      lines.push(`  Prodotti: ${items}`);
      if (order.tracking) lines.push(`  Tracking: ${order.tracking}`);
      if (order.shipping_address) lines.push(`  Destinazione: ${order.shipping_address}`);
    }
  } else if (!referencedOrder && ticketContext.customerId) {
    lines.push("\nNota: nessun ordine recente trovato per questo cliente.");
  }
  lines.push(`
=== MESSAGGIO DEL CLIENTE ===
${userMessage}`);
  return lines.join("\n");
}
async function buildContext(pool2, customerId, orderId, verifiedEmail) {
  const email = verifiedEmail.toLowerCase().trim();
  const [settings, faq, shippingThreshold, loyaltySettings, orders, referencedOrder] = await Promise.all([
    getAiSettings(pool2),
    getFaqItems(pool2),
    getShippingThreshold(pool2),
    getLoyaltySettings2(pool2),
    customerId && email ? getCustomerOrders(customerId, email) : Promise.resolve([]),
    orderId && email ? getOrderById(orderId, email) : Promise.resolve(null)
  ]);
  return { settings, faq, shippingThreshold, loyaltySettings, orders, referencedOrder };
}
async function callGeminiWithBackoff(apiKey, systemPrompt, contents, maxAttempts) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;
  const body = JSON.stringify({
    system_instruction: { parts: [{ text: systemPrompt }] },
    contents,
    generationConfig: { temperature: 0.6, maxOutputTokens: 500 }
  });
  const options = {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body
  };
  const maxDelay = 32e3;
  const baseDelay = 1e3;
  const totalAttempts = maxAttempts + 1;
  for (let attempt = 0; attempt < totalAttempts; attempt++) {
    try {
      const response = await fetchWithTimeout(url, options);
      if (response.status === 429) {
        let retryAfterMs = null;
        const retryAfterHeader = response.headers.get("Retry-After");
        if (retryAfterHeader) {
          const parsed = parseInt(retryAfterHeader, 10);
          if (Number.isFinite(parsed) && parsed > 0) retryAfterMs = parsed * 1e3;
        }
        if (attempt < totalAttempts - 1) {
          const backoffMs = retryAfterMs ?? Math.min(baseDelay * Math.pow(2, attempt), maxDelay);
          const jitter = Math.floor(Math.random() * 500);
          console.log(`Gemini 429 rate limit \u2014 exponential backoff ${backoffMs + jitter}ms (attempt ${attempt + 1}/${totalAttempts})`);
          await sleep(backoffMs + jitter);
          continue;
        }
        console.error(`Gemini API error: 429 Too Many Requests after ${totalAttempts} attempts`);
        return null;
      }
      if (!response.ok) {
        const errText = await response.text().catch(() => "");
        console.error(`Gemini API error: ${response.status} ${response.statusText} \u2014 ${errText}`);
        if (response.status >= 500 && attempt < totalAttempts - 1) {
          const backoffMs = Math.min(baseDelay * Math.pow(2, attempt), maxDelay);
          await sleep(backoffMs);
          continue;
        }
        return null;
      }
      const data = await response.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      return text?.trim() || null;
    } catch (error) {
      if (error.name === "AbortError" || error.name === "TimeoutError") {
        console.error("Gemini API call timed out");
      } else {
        console.error("Gemini API call failed:", error.message);
      }
      if (attempt < totalAttempts - 1) {
        const backoffMs = Math.min(baseDelay * Math.pow(2, attempt), maxDelay);
        await sleep(backoffMs);
        continue;
      }
      return null;
    }
  }
  return null;
}
async function callGroq(apiKey, systemPrompt, messages) {
  const options = {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages: [{ role: "system", content: systemPrompt }, ...messages],
      temperature: 0.6,
      max_tokens: 500
    })
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetchWithTimeout("https://api.groq.com/openai/v1/chat/completions", options);
      if (response.status === 429) {
        if (attempt < 1) {
          console.log("Groq 429 rate limit \u2014 retrying in 3s...");
          await sleep(3e3);
          continue;
        }
        console.error("Groq API error: 429 Too Many Requests (after retry)");
        return null;
      }
      if (!response.ok) {
        console.error(`Groq API error: ${response.status} ${response.statusText}`);
        return null;
      }
      const data = await response.json();
      const text = data?.choices?.[0]?.message?.content;
      return text?.trim() || null;
    } catch (error) {
      if (error.name === "AbortError") {
        console.error("Groq API call timed out");
      } else {
        console.error("Groq API call failed:", error.message);
      }
      return null;
    }
  }
  return null;
}
async function generateTicketReply(ticketContext, userMessage, pool2) {
  const geminiKey = process.env.GEMINI_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;
  if (!geminiKey && !groqKey) {
    console.log("AI auto-reply skipped: no GEMINI_API_KEY or GROQ_API_KEY configured");
    return null;
  }
  const history = ticketContext.conversationHistory ?? [];
  if (history.length > 0) {
    const lastTurn = history[history.length - 1];
    if (lastTurn.role === "ai" || lastTurn.role === "operator") {
      console.log("AI auto-reply skipped: last message was from AI or operator");
      return null;
    }
  }
  const ctx = await buildContext(pool2, ticketContext.customerId, ticketContext.orderId, ticketContext.customerEmail);
  if (!ctx.settings.auto_reply_enabled) {
    console.log("AI auto-reply skipped: disabled in settings");
    return null;
  }
  const systemPrompt = buildSystemPrompt(ctx.settings, ctx.faq, ctx.shippingThreshold, ctx.loyaltySettings);
  let geminiContents;
  let groqMessages;
  if (history.length === 0) {
    const fullMsg = buildUserMessage(ticketContext, userMessage, ctx.orders, ctx.referencedOrder);
    geminiContents = [{ role: "user", parts: [{ text: fullMsg }] }];
    groqMessages = [{ role: "user", content: fullMsg }];
  } else {
    geminiContents = [];
    groqMessages = [];
    let firstUserSet = false;
    for (const turn of history) {
      if (turn.role === "user") {
        let content;
        if (!firstUserSet) {
          content = buildUserMessage(ticketContext, turn.content, ctx.orders, ctx.referencedOrder);
          firstUserSet = true;
        } else {
          content = turn.content;
        }
        geminiContents.push({ role: "user", parts: [{ text: content }] });
        groqMessages.push({ role: "user", content });
      } else {
        geminiContents.push({ role: "model", parts: [{ text: turn.content }] });
        groqMessages.push({ role: "assistant", content: turn.content });
      }
    }
    const currentContent = firstUserSet ? userMessage : buildUserMessage(ticketContext, userMessage, ctx.orders, ctx.referencedOrder);
    geminiContents.push({ role: "user", parts: [{ text: currentContent }] });
    groqMessages.push({ role: "user", content: currentContent });
  }
  if (geminiKey) {
    console.log(`AI: trying Gemini 2.5 Flash (primary, ${geminiContents.length} turn(s))...`);
    const result = await callGeminiWithBackoff(geminiKey, systemPrompt, geminiContents, ctx.settings.max_retry_attempts);
    if (result) {
      console.log("AI: Gemini responded successfully");
      return result;
    }
    console.log("Gemini failed after backoff, trying Groq fallback...");
  }
  if (groqKey) {
    console.log(`AI: trying Groq (fallback, ${groqMessages.length} turn(s))...`);
    const result = await callGroq(groqKey, systemPrompt, groqMessages);
    if (result) {
      console.log("AI: Groq responded successfully");
      return result;
    }
  }
  console.log("AI auto-reply: all providers failed or rate limited");
  return null;
}
async function getAiSettingsForAdmin(pool2) {
  return getAiSettings(pool2);
}
var AI_TIMEOUT_MS, GEMINI_MODEL, GROQ_MODEL, WC_BASE_URL, WC_KEY, WC_SECRET;
var init_ai_service = __esm({
  "server/ai-service.ts"() {
    "use strict";
    AI_TIMEOUT_MS = 25e3;
    GEMINI_MODEL = "gemini-2.5-flash";
    GROQ_MODEL = "llama-3.1-8b-instant";
    WC_BASE_URL = (process.env.WC_STORE_URL || "https://hdgaming.it") + "/wp-json/wc/v3";
    WC_KEY = process.env.WC_CONSUMER_KEY || "";
    WC_SECRET = process.env.WC_CONSUMER_SECRET || "";
  }
});

// server/index.ts
import express from "express";

// server/routes.ts
import { createServer } from "node:http";
import crypto2 from "node:crypto";
import bcrypt from "bcryptjs";

// server/db.ts
import pg from "pg";
var pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL
});
async function initDatabase() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS admin_users (
        id SERIAL PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value JSONB NOT NULL,
        updated_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS slider_banners (
        id SERIAL PRIMARY KEY,
        title TEXT NOT NULL DEFAULT '',
        subtitle TEXT NOT NULL DEFAULT '',
        image_url TEXT NOT NULL DEFAULT '',
        link_type TEXT NOT NULL DEFAULT 'search',
        link_value TEXT NOT NULL DEFAULT '',
        button_text TEXT NOT NULL DEFAULT 'Scopri',
        sort_order INT NOT NULL DEFAULT 0,
        active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS featured_categories (
        id SERIAL PRIMARY KEY,
        wc_category_id INT NOT NULL,
        category_name TEXT NOT NULL DEFAULT '',
        icon TEXT NOT NULL DEFAULT 'grid-outline',
        sort_order INT NOT NULL DEFAULT 0,
        active BOOLEAN NOT NULL DEFAULT true
      );

      CREATE TABLE IF NOT EXISTS faq_items (
        id SERIAL PRIMARY KEY,
        question TEXT NOT NULL,
        answer TEXT NOT NULL,
        sort_order INT NOT NULL DEFAULT 0,
        active BOOLEAN NOT NULL DEFAULT true
      );

      CREATE TABLE IF NOT EXISTS push_notifications_log (
        id SERIAL PRIMARY KEY,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        data JSONB,
        sent_count INT DEFAULT 0,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS push_tokens (
        id SERIAL PRIMARY KEY,
        token TEXT UNIQUE NOT NULL,
        platform TEXT,
        customer_id INT,
        prefs JSONB DEFAULT '{"ordersEnabled":true,"promotionsEnabled":true,"newsEnabled":true}',
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS customer_passwords (
        id SERIAL PRIMARY KEY,
        customer_id INT NOT NULL,
        email TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT NOW(),
        UNIQUE(customer_id),
        UNIQUE(email)
      );
    `);
    const adminCheck = await client.query("SELECT COUNT(*) FROM admin_users");
    if (parseInt(adminCheck.rows[0].count) === 0) {
      const bcrypt3 = await import("bcryptjs");
      const hash = await bcrypt3.hash("admin", 10);
      await client.query(
        "INSERT INTO admin_users (username, password_hash) VALUES ($1, $2)",
        ["admin", hash]
      );
      console.log("Default admin created: admin / admin");
    }
    const settingsDefaults = {
      free_shipping_threshold: { value: 39.99 },
      shipping_cutoff_hour: { value: 15 },
      about_text: {
        title: "HDGaming.it",
        subtitle: "Il tuo negozio di gaming di fiducia",
        description: "HDGaming.it \xE8 il punto di riferimento per tutti gli appassionati di gaming in Italia. Offriamo una vasta selezione di videogiochi, console, accessori, carte collezionabili e molto altro, con prezzi competitivi e un servizio clienti dedicato.",
        description2: "La nostra missione \xE8 rendere il gaming accessibile a tutti, offrendo prodotti originali e garantiti, spedizioni rapide e un'esperienza d'acquisto semplice e sicura."
      },
      contact_info: {
        email: "info@hdgaming.it",
        website: "https://hdgaming.it",
        whatsapp: "",
        phone: ""
      },
      social_links: {
        instagram: "https://instagram.com/hdgaming.it",
        facebook: "https://facebook.com/hdgaming.it",
        tiktok: "https://tiktok.com/@hdgaming.it"
      },
      promo_banner: {
        enabled: false,
        text: "",
        link: ""
      }
    };
    for (const [key, value] of Object.entries(settingsDefaults)) {
      await client.query(
        `INSERT INTO app_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING`,
        [key, JSON.stringify(value)]
      );
    }
    const bannerCheck = await client.query("SELECT COUNT(*) FROM slider_banners");
    if (parseInt(bannerCheck.rows[0].count) === 0) {
      await client.query(
        `INSERT INTO slider_banners (title, subtitle, button_text, link_type, link_value, sort_order) VALUES
          ('SPEDIZIONE GRATUITA', 'Per ordini oltre 39,99 \u20AC', 'Acquista ora', 'search', '', 0),
          ('NUOVI ARRIVI', 'Scopri le ultime novit\xE0', 'Scopri', 'search', 'date', 1)`
      );
    }
    const faqCheck = await client.query("SELECT COUNT(*) FROM faq_items");
    if (parseInt(faqCheck.rows[0].count) === 0) {
      await client.query(
        `INSERT INTO faq_items (question, answer, sort_order) VALUES
          ('Come posso tracciare il mio ordine?', 'Puoi controllare lo stato del tuo ordine nella sezione "I miei ordini" del tuo profilo. Riceverai anche notifiche sugli aggiornamenti.', 0),
          ('Quali sono i tempi di spedizione?', 'I prodotti disponibili vengono spediti in 1-3 giorni lavorativi. Per i pre-ordini, la spedizione avviene dopo la data di rilascio ufficiale.', 1),
          ('Come posso effettuare un reso?', 'Hai 14 giorni dalla ricezione del prodotto per richiedere un reso. Contattaci via email per avviare la procedura.', 2),
          ('La spedizione \xE8 gratuita?', 'S\xEC, la spedizione \xE8 gratuita per ordini superiori a 39,99\u20AC. Per ordini inferiori, il costo \xE8 di 5,99\u20AC.', 3)`
      );
    }
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE push_tokens ADD COLUMN IF NOT EXISTS prefs JSONB DEFAULT '{"ordersEnabled":true,"promotionsEnabled":true,"newsEnabled":true}';
        ALTER TABLE push_tokens ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT NOW();
        ALTER TABLE push_notifications_log ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'all';
        ALTER TABLE featured_categories ADD COLUMN IF NOT EXISTS image_url TEXT NOT NULL DEFAULT '';
      EXCEPTION WHEN OTHERS THEN NULL;
      END $$;
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS admin_sessions (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);
    await client.query(`DELETE FROM admin_sessions WHERE expires_at < NOW()`);
    await client.query(`
      CREATE TABLE IF NOT EXISTS loyalty_settings (
        id SERIAL PRIMARY KEY,
        cashback_percentage DECIMAL(5,2) NOT NULL DEFAULT 2.00,
        points_per_euro DECIMAL(8,2) NOT NULL DEFAULT 10.00,
        euro_per_point DECIMAL(8,4) NOT NULL DEFAULT 0.01,
        min_points_redeem INT NOT NULL DEFAULT 500,
        max_cashback_per_order DECIMAL(10,2) NOT NULL DEFAULT 50.00,
        program_active BOOLEAN NOT NULL DEFAULT true,
        updated_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS loyalty_points (
        id SERIAL PRIMARY KEY,
        customer_id INT NOT NULL,
        order_id INT,
        type TEXT NOT NULL CHECK (type IN ('earn','redeem','expire','manual')),
        points INT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','cancelled')),
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS cashback_transactions (
        id SERIAL PRIMARY KEY,
        customer_id INT NOT NULL,
        order_id INT,
        amount_euro DECIMAL(10,2) NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','paid','cancelled')),
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS loyalty_redemptions (
        id SERIAL PRIMARY KEY,
        customer_id INT NOT NULL,
        points_used INT NOT NULL,
        discount_euro DECIMAL(10,2) NOT NULL,
        code TEXT UNIQUE NOT NULL,
        used BOOLEAN NOT NULL DEFAULT false,
        order_id INT,
        expires_at TIMESTAMP NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_loyalty_points_customer ON loyalty_points(customer_id);
      CREATE INDEX IF NOT EXISTS idx_loyalty_points_order ON loyalty_points(order_id);
      CREATE INDEX IF NOT EXISTS idx_cashback_customer ON cashback_transactions(customer_id);
      CREATE INDEX IF NOT EXISTS idx_cashback_order ON cashback_transactions(order_id);
      CREATE INDEX IF NOT EXISTS idx_redemptions_customer ON loyalty_redemptions(customer_id);
      CREATE INDEX IF NOT EXISTS idx_redemptions_code ON loyalty_redemptions(code);

      CREATE TABLE IF NOT EXISTS loyalty_cards (
        id SERIAL PRIMARY KEY,
        customer_id INT UNIQUE NOT NULL,
        card_number TEXT UNIQUE NOT NULL,
        subscribed_at TIMESTAMP DEFAULT NOW(),
        active BOOLEAN NOT NULL DEFAULT true
      );

      CREATE INDEX IF NOT EXISTS idx_loyalty_cards_customer ON loyalty_cards(customer_id);
      CREATE INDEX IF NOT EXISTS idx_loyalty_cards_number ON loyalty_cards(card_number);

      ALTER TABLE loyalty_settings ADD COLUMN IF NOT EXISTS eligible_payment_methods JSONB NOT NULL DEFAULT '["stripe"]';
      ALTER TABLE loyalty_settings ADD COLUMN IF NOT EXISTS require_subscription BOOLEAN NOT NULL DEFAULT true;
      ALTER TABLE loyalty_settings ADD COLUMN IF NOT EXISTS welcome_bonus INT NOT NULL DEFAULT 100;
      ALTER TABLE loyalty_settings ADD COLUMN IF NOT EXISTS silver_threshold INT NOT NULL DEFAULT 500;
      ALTER TABLE loyalty_settings ADD COLUMN IF NOT EXISTS gold_threshold INT NOT NULL DEFAULT 2000;
      ALTER TABLE loyalty_settings ADD COLUMN IF NOT EXISTS platinum_threshold INT NOT NULL DEFAULT 5000;
    `);
    const loyaltySettingsCheck = await client.query("SELECT COUNT(*) FROM loyalty_settings");
    if (parseInt(loyaltySettingsCheck.rows[0].count) === 0) {
      await client.query(
        `INSERT INTO loyalty_settings (cashback_percentage, points_per_euro, euro_per_point, min_points_redeem, max_cashback_per_order, program_active) VALUES (2.00, 10.00, 0.01, 500, 50.00, true)`
      );
    }
    await client.query(`
      CREATE TABLE IF NOT EXISTS wishlist_items (
        id SERIAL PRIMARY KEY,
        customer_id INT NOT NULL,
        product_id INT NOT NULL,
        product_name TEXT NOT NULL DEFAULT '',
        price_at_add DECIMAL(10,2) DEFAULT 0,
        notify_back_in_stock BOOLEAN DEFAULT FALSE,
        notified_back_in_stock BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT NOW(),
        UNIQUE(customer_id, product_id)
      );

      CREATE TABLE IF NOT EXISTS support_tickets (
        id SERIAL PRIMARY KEY,
        customer_id INT,
        customer_email TEXT NOT NULL,
        customer_name TEXT NOT NULL DEFAULT '',
        subject TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'other',
        status TEXT NOT NULL DEFAULT 'open',
        priority TEXT NOT NULL DEFAULT 'normal',
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS ticket_messages (
        id SERIAL PRIMARY KEY,
        ticket_id INT NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
        sender_type TEXT NOT NULL DEFAULT 'user',
        sender_name TEXT NOT NULL DEFAULT '',
        message TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      );

      ALTER TABLE support_tickets ADD COLUMN IF NOT EXISTS order_id INT;
      ALTER TABLE support_tickets ADD COLUMN IF NOT EXISTS order_number TEXT;

      -- Support 'ai' sender_type and 'waiting_for_customer' status (no ALTER needed, columns are TEXT)
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS ai_settings (
        id SERIAL PRIMARY KEY,
        auto_reply_enabled BOOLEAN NOT NULL DEFAULT true,
        system_prompt_extra TEXT NOT NULL DEFAULT '',
        policy_shipping TEXT NOT NULL DEFAULT 'Spedizione gratuita per ordini superiori a 39,99\u20AC. Per ordini inferiori il costo \xE8 5,99\u20AC. I prodotti disponibili vengono spediti in 1-3 giorni lavorativi dalla conferma dell''ordine. Per i pre-ordini la spedizione avviene nella data di rilascio ufficiale o nei giorni immediatamente successivi.',
        policy_returns TEXT NOT NULL DEFAULT 'Il cliente ha 14 giorni di tempo dalla ricezione del prodotto per richiedere un reso. Il prodotto deve essere integro, nella confezione originale e non utilizzato. Per avviare un reso il cliente deve contattare il supporto tramite ticket o email a info@hdgaming.it indicando il numero d''ordine. Il rimborso viene elaborato entro 5-10 giorni lavorativi dalla ricezione del reso.',
        policy_payments TEXT NOT NULL DEFAULT 'HDGaming.it accetta pagamenti tramite carta di credito/debito (Visa, Mastercard, American Express), PayPal e altri metodi sicuri gestiti da Stripe. I pagamenti sono protetti da crittografia SSL. Non vengono conservati dati di pagamento sui nostri server.',
        policy_warranty TEXT NOT NULL DEFAULT 'Tutti i prodotti venduti da HDGaming.it sono originali e coperti dalla garanzia legale di 2 anni prevista dalla normativa europea. In caso di prodotto difettoso il cliente deve contattare il supporto entro i termini di garanzia. Per prodotti con garanzia del produttore, HDGaming.it assiste il cliente nel processo di reclamo.',
        max_retry_attempts INT NOT NULL DEFAULT 4,
        updated_at TIMESTAMP DEFAULT NOW()
      );
    `);
    const aiSettingsCheck = await client.query("SELECT COUNT(*) FROM ai_settings");
    if (parseInt(aiSettingsCheck.rows[0].count) === 0) {
      await client.query(`INSERT INTO ai_settings DEFAULT VALUES`);
    }
    const featuredCheck = await client.query("SELECT COUNT(*) FROM featured_categories");
    if (parseInt(featuredCheck.rows[0].count) === 0) {
      await client.query(
        `INSERT INTO featured_categories (wc_category_id, category_name, icon, sort_order, active, image_url) VALUES
          (79, 'PS5', 'logo-playstation', 0, true, ''),
          (80, 'PS4', 'logo-playstation', 1, true, ''),
          (82, 'Xbox', 'logo-xbox', 2, true, ''),
          (81, 'Switch', 'game-controller', 3, true, ''),
          (97, 'Consoles', 'tv-outline', 4, true, ''),
          (78, 'Accessori', 'headset', 5, true, ''),
          (96, 'Controllers', 'game-controller-outline', 6, true, ''),
          (76, 'Informatica', 'laptop', 7, true, ''),
          (130, 'Trading Card', 'layers', 8, true, ''),
          (77, 'Merchandising', 'gift', 9, true, ''),
          (104, 'Prossime Uscite', 'time-outline', 10, true, ''),
          (137, 'Collector''s Edition', 'trophy', 11, true, '')`
      );
    }
    console.log("Database initialized successfully");
  } finally {
    client.release();
  }
}

// server/routes.ts
import { Expo } from "expo-server-sdk";
import Stripe from "stripe";

// server/loyalty-routes.ts
import crypto from "node:crypto";
function generateRedemptionCode() {
  return crypto.randomBytes(4).toString("hex").toUpperCase();
}
function generateCardNumber() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const code = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]);
  return "HD" + code.join("");
}
async function isCustomerSubscribed(customerId) {
  const result = await pool.query(
    `SELECT id FROM loyalty_cards WHERE customer_id = $1 AND active = true LIMIT 1`,
    [customerId]
  );
  return result.rows.length > 0;
}
var PAYMENT_METHOD_ALIASES = {
  stripe: ["stripe", "stripe_cc", "stripe_card", "card"],
  apple_pay: ["apple_pay", "applepay", "stripe_apple_pay"],
  google_pay: ["google_pay", "googlepay", "stripe_google_pay"]
};
function isPaymentMethodEligible(paymentMethod, eligible) {
  if (!paymentMethod) return false;
  const pm = paymentMethod.toLowerCase();
  if (eligible.includes("all")) return true;
  for (const method of eligible) {
    const aliases = PAYMENT_METHOD_ALIASES[method] || [method];
    if (aliases.some((a) => pm.includes(a))) return true;
  }
  return false;
}
var redeemRateLimit = /* @__PURE__ */ new Map();
function checkRedeemRateLimit(customerId) {
  const now = Date.now();
  const entry = redeemRateLimit.get(customerId);
  if (!entry || entry.resetAt < now) {
    redeemRateLimit.set(customerId, { count: 1, resetAt: now + 6e4 });
    return true;
  }
  if (entry.count >= 5) return false;
  entry.count++;
  return true;
}
async function getLoyaltySettings(client) {
  const result = await client.query(`SELECT * FROM loyalty_settings ORDER BY id LIMIT 1`);
  if (result.rows.length === 0) throw new Error("Loyalty settings not found");
  return result.rows[0];
}
function registerLoyaltyRoutes(app2) {
  app2.post("/api/loyalty/subscribe", async (req, res) => {
    try {
      const customerId = parseInt(req.body.customer_id);
      if (!customerId || isNaN(customerId)) {
        return res.status(400).json({ error: "customer_id richiesto" });
      }
      const existing = await pool.query(
        `SELECT * FROM loyalty_cards WHERE customer_id = $1 LIMIT 1`,
        [customerId]
      );
      if (existing.rows.length > 0) {
        return res.json({ already_subscribed: true, card: existing.rows[0] });
      }
      let cardNumber;
      let attempts = 0;
      do {
        cardNumber = generateCardNumber();
        const conflict = await pool.query(`SELECT id FROM loyalty_cards WHERE card_number = $1`, [cardNumber]);
        if (conflict.rows.length === 0) break;
        attempts++;
      } while (attempts < 10);
      const result = await pool.query(
        `INSERT INTO loyalty_cards (customer_id, card_number) VALUES ($1, $2) RETURNING *`,
        [customerId, cardNumber]
      );
      try {
        await pool.query(
          `INSERT INTO loyalty_points (customer_id, type, points, description, status)
           VALUES ($1, 'manual', 100, 'Bonus benvenuto \u2013 attivazione carta fedelt\xE0', 'confirmed')`,
          [customerId]
        );
      } catch {
      }
      res.json({ subscribed: true, card: result.rows[0] });
    } catch (error) {
      console.error("loyalty subscribe error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/loyalty/balance", async (req, res) => {
    try {
      const customerId = parseInt(req.query.customer_id);
      if (!customerId || isNaN(customerId)) {
        return res.status(400).json({ error: "customer_id richiesto" });
      }
      const client = await pool.connect();
      try {
        const settings = await getLoyaltySettings(client);
        if (!settings.program_active) {
          return res.json({
            program_active: false,
            points: 0,
            pending_points: 0,
            settings: {
              points_per_euro: parseFloat(settings.points_per_euro),
              euro_per_point: parseFloat(settings.euro_per_point),
              min_points_redeem: settings.min_points_redeem
            }
          });
        }
        const pointsResult = await client.query(`
          SELECT
            COALESCE(SUM(CASE WHEN status = 'confirmed' AND points > 0 THEN points ELSE 0 END), 0) AS confirmed_earned,
            COALESCE(SUM(CASE WHEN status = 'confirmed' AND points < 0 THEN ABS(points) ELSE 0 END), 0) AS confirmed_spent,
            COALESCE(SUM(CASE WHEN status = 'pending' AND points > 0 THEN points ELSE 0 END), 0) AS pending_earned
          FROM loyalty_points
          WHERE customer_id = $1 AND status != 'cancelled'
        `, [customerId]);
        const pr = pointsResult.rows[0];
        const confirmedBalance = parseInt(pr.confirmed_earned) - parseInt(pr.confirmed_spent);
        const pendingBalance = parseInt(pr.pending_earned);
        res.json({
          program_active: true,
          points: Math.max(0, confirmedBalance),
          pending_points: pendingBalance,
          settings: {
            points_per_euro: parseFloat(settings.points_per_euro),
            euro_per_point: parseFloat(settings.euro_per_point),
            min_points_redeem: settings.min_points_redeem,
            max_discount_per_order: parseFloat(settings.max_cashback_per_order)
          }
        });
      } finally {
        client.release();
      }
    } catch (error) {
      console.error("loyalty balance error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/loyalty/history", async (req, res) => {
    try {
      const customerId = parseInt(req.query.customer_id);
      if (!customerId || isNaN(customerId)) {
        return res.status(400).json({ error: "customer_id richiesto" });
      }
      const limit = Math.min(parseInt(req.query.limit) || 50, 100);
      const offset = parseInt(req.query.offset) || 0;
      const client = await pool.connect();
      try {
        const points = await client.query(`
          SELECT id, type, points, description, status, order_id, created_at
          FROM loyalty_points
          WHERE customer_id = $1
          ORDER BY created_at DESC
          LIMIT $2 OFFSET $3
        `, [customerId, limit, offset]);
        const redemptions = await client.query(`
          SELECT id, points_used, discount_euro, code, used, order_id, expires_at, created_at
          FROM loyalty_redemptions
          WHERE customer_id = $1
          ORDER BY created_at DESC
          LIMIT 20
        `, [customerId]);
        res.json({
          points: points.rows,
          redemptions: redemptions.rows
        });
      } finally {
        client.release();
      }
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/loyalty/card", async (req, res) => {
    try {
      const customerId = parseInt(req.query.customer_id);
      if (!customerId || isNaN(customerId)) {
        return res.status(400).json({ error: "customer_id richiesto" });
      }
      const client = await pool.connect();
      try {
        const settings = await getLoyaltySettings(client);
        const cardRow = await client.query(
          `SELECT * FROM loyalty_cards WHERE customer_id = $1 LIMIT 1`,
          [customerId]
        );
        const loyaltyCard = cardRow.rows[0] || null;
        const subscribed = !!loyaltyCard;
        const cardActive = loyaltyCard?.active === true;
        if (!settings.program_active) {
          return res.json({ program_active: false, subscribed, card_active: cardActive });
        }
        if (!subscribed) {
          const silverThreshold = settings.silver_threshold ?? 500;
          const goldThreshold = settings.gold_threshold ?? 2e3;
          const platinumThreshold = settings.platinum_threshold ?? 5e3;
          const welcomeBonus = settings.welcome_bonus ?? 100;
          return res.json({
            program_active: true,
            subscribed: false,
            settings: {
              points_per_euro: parseFloat(settings.points_per_euro),
              euro_per_point: parseFloat(settings.euro_per_point),
              min_points_redeem: settings.min_points_redeem,
              max_discount_per_order: parseFloat(settings.max_cashback_per_order),
              eligible_payment_methods: settings.eligible_payment_methods || ["stripe"],
              require_subscription: settings.require_subscription !== false
            },
            tiers: [
              { name: "Bronzo", threshold: 0, multiplier_label: "1x", perks: "Accumula punti su ogni acquisto" },
              { name: "Argento", threshold: silverThreshold, multiplier_label: "1.2x", perks: "Priorit\xE0 nel supporto + 20% punti extra" },
              { name: "Oro", threshold: goldThreshold, multiplier_label: "1.5x", perks: "Accesso anticipato alle offerte + 50% punti extra" },
              { name: "Platino", threshold: platinumThreshold, multiplier_label: "2x", perks: "Vantaggi VIP, offerte dedicate e punti raddoppiati" }
            ],
            welcome_bonus: welcomeBonus
          });
        }
        const pointsResult = await client.query(`
          SELECT
            COALESCE(SUM(CASE WHEN status = 'confirmed' AND points > 0 THEN points ELSE 0 END), 0) AS confirmed_earned,
            COALESCE(SUM(CASE WHEN status = 'confirmed' AND points < 0 THEN ABS(points) ELSE 0 END), 0) AS confirmed_spent,
            COALESCE(SUM(CASE WHEN status = 'pending' AND points > 0 THEN points ELSE 0 END), 0) AS pending_earned,
            COALESCE(SUM(CASE WHEN type = 'earn' AND status != 'cancelled' THEN ABS(points) ELSE 0 END), 0) AS total_ever_earned
          FROM loyalty_points
          WHERE customer_id = $1
        `, [customerId]);
        const pr = pointsResult.rows[0];
        const confirmedBalance = Math.max(0, parseInt(pr.confirmed_earned) - parseInt(pr.confirmed_spent));
        const totalEverEarned = parseInt(pr.total_ever_earned);
        const recentPoints = await client.query(`
          SELECT id, type, points, description, status, order_id, created_at
          FROM loyalty_points
          WHERE customer_id = $1
          ORDER BY created_at DESC
          LIMIT 5
        `, [customerId]);
        let level = "Bronzo";
        let levelColor = "#CD7F32";
        if (totalEverEarned >= 5e3) {
          level = "Platino";
          levelColor = "#E5E4E2";
        } else if (totalEverEarned >= 2e3) {
          level = "Oro";
          levelColor = "#FFD700";
        } else if (totalEverEarned >= 500) {
          level = "Argento";
          levelColor = "#C0C0C0";
        }
        const nextLevelThresholds = { "Bronzo": 500, "Argento": 2e3, "Oro": 5e3, "Platino": null };
        const nextThreshold = nextLevelThresholds[level];
        const progressToNext = nextThreshold ? Math.min(100, Math.round(totalEverEarned / nextThreshold * 100)) : 100;
        res.json({
          program_active: settings.program_active,
          subscribed: true,
          card_active: cardActive,
          card_number: loyaltyCard.card_number,
          subscribed_at: loyaltyCard.subscribed_at,
          points: confirmedBalance,
          pending_points: parseInt(pr.pending_earned),
          level,
          level_color: levelColor,
          total_ever_earned: totalEverEarned,
          next_level_threshold: nextThreshold,
          progress_to_next: progressToNext,
          recent_transactions: recentPoints.rows,
          settings: {
            points_per_euro: parseFloat(settings.points_per_euro),
            euro_per_point: parseFloat(settings.euro_per_point),
            min_points_redeem: settings.min_points_redeem,
            max_discount_per_order: parseFloat(settings.max_cashback_per_order),
            eligible_payment_methods: settings.eligible_payment_methods || ["stripe"],
            require_subscription: settings.require_subscription !== false
          }
        });
      } finally {
        client.release();
      }
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/loyalty/redeem", async (req, res) => {
    try {
      const { customer_id, points_to_redeem } = req.body;
      const customerId = parseInt(customer_id);
      const pointsToRedeem = parseInt(points_to_redeem);
      if (!customerId || isNaN(customerId)) {
        return res.status(400).json({ error: "customer_id richiesto" });
      }
      if (!pointsToRedeem || isNaN(pointsToRedeem) || pointsToRedeem <= 0) {
        return res.status(400).json({ error: "Punti da riscattare non validi" });
      }
      if (!checkRedeemRateLimit(customerId)) {
        return res.status(429).json({ error: "Troppi tentativi. Riprova tra un minuto." });
      }
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const settings = await getLoyaltySettings(client);
        if (!settings.program_active) {
          await client.query("ROLLBACK");
          return res.status(400).json({ error: "Il programma fedelt\xE0 non \xE8 attivo" });
        }
        if (pointsToRedeem < settings.min_points_redeem) {
          await client.query("ROLLBACK");
          return res.status(400).json({ error: `Minimo ${settings.min_points_redeem} punti per il riscatto` });
        }
        const balanceResult = await client.query(`
          SELECT
            COALESCE(SUM(CASE WHEN status = 'confirmed' AND points > 0 THEN points ELSE 0 END), 0) -
            COALESCE(SUM(CASE WHEN status = 'confirmed' AND points < 0 THEN ABS(points) ELSE 0 END), 0) AS balance
          FROM loyalty_points
          WHERE customer_id = $1 AND status != 'cancelled'
        `, [customerId]);
        const currentBalance = parseInt(balanceResult.rows[0].balance);
        if (pointsToRedeem > currentBalance) {
          await client.query("ROLLBACK");
          return res.status(400).json({ error: `Punti insufficienti. Saldo disponibile: ${currentBalance}` });
        }
        const maxDiscount = parseFloat(settings.max_cashback_per_order);
        const discountEuro = parseFloat((pointsToRedeem * parseFloat(settings.euro_per_point)).toFixed(2));
        const finalDiscount = Math.min(discountEuro, maxDiscount);
        const actualPointsUsed = finalDiscount < discountEuro ? Math.ceil(finalDiscount / parseFloat(settings.euro_per_point)) : pointsToRedeem;
        const code = generateRedemptionCode() + "-" + generateRedemptionCode();
        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1e3);
        const redemptionResult = await client.query(`
          INSERT INTO loyalty_redemptions (customer_id, points_used, discount_euro, code, expires_at)
          VALUES ($1, $2, $3, $4, $5)
          RETURNING *
        `, [customerId, actualPointsUsed, finalDiscount, code, expiresAt]);
        await client.query(`
          INSERT INTO loyalty_points (customer_id, type, points, description, status)
          VALUES ($1, 'redeem', $2, $3, 'confirmed')
        `, [customerId, -actualPointsUsed, `Riscatto codice sconto: ${code}`]);
        await client.query("COMMIT");
        res.json({
          success: true,
          code,
          points_used: actualPointsUsed,
          discount_euro: finalDiscount,
          expires_at: expiresAt,
          redemption: redemptionResult.rows[0]
        });
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    } catch (error) {
      console.error("loyalty redeem error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/loyalty/validate-code", async (req, res) => {
    try {
      const { code, customer_id } = req.body;
      if (!code) return res.status(400).json({ error: "Codice richiesto" });
      const client = await pool.connect();
      try {
        const result = await client.query(`
          SELECT * FROM loyalty_redemptions
          WHERE code = $1
        `, [code.trim().toUpperCase()]);
        if (result.rows.length === 0) {
          return res.json({ valid: false, error: "Codice non trovato" });
        }
        const redemption = result.rows[0];
        if (redemption.used) {
          return res.json({ valid: false, error: "Codice gi\xE0 utilizzato" });
        }
        if (new Date(redemption.expires_at) < /* @__PURE__ */ new Date()) {
          return res.json({ valid: false, error: "Codice scaduto" });
        }
        if (customer_id && redemption.customer_id !== parseInt(customer_id)) {
          return res.json({ valid: false, error: "Codice non valido per questo account" });
        }
        res.json({
          valid: true,
          discount_euro: parseFloat(redemption.discount_euro),
          points_used: redemption.points_used,
          expires_at: redemption.expires_at,
          code: redemption.code
        });
      } finally {
        client.release();
      }
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
}
async function assignLoyaltyPoints(orderId, customerId, orderTotal, status = "pending", paymentMethod = "stripe", adminOverride = false) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query(`
      SELECT id FROM loyalty_points
      WHERE order_id = $1 AND type = 'earn' AND status != 'cancelled'
      FOR UPDATE
    `, [orderId]);
    if (existing.rows.length > 0) {
      await client.query("ROLLBACK");
      console.log(`Loyalty: points already assigned for order ${orderId}`);
      return;
    }
    const settingsResult = await client.query(`SELECT * FROM loyalty_settings ORDER BY id LIMIT 1`);
    if (settingsResult.rows.length === 0 || !settingsResult.rows[0].program_active) {
      await client.query("ROLLBACK");
      return;
    }
    const settings = settingsResult.rows[0];
    if (!adminOverride) {
      if (settings.require_subscription !== false) {
        const subscribed = await isCustomerSubscribed(customerId);
        if (!subscribed) {
          await client.query("ROLLBACK");
          console.log(`Loyalty: customer ${customerId} not subscribed, skipping points for order ${orderId}`);
          return;
        }
      }
      const eligibleMethods = settings.eligible_payment_methods || ["stripe"];
      if (!isPaymentMethodEligible(paymentMethod, eligibleMethods)) {
        await client.query("ROLLBACK");
        console.log(`Loyalty: payment method '${paymentMethod}' not eligible for order ${orderId}`);
        return;
      }
    }
    const points = Math.floor(orderTotal * parseFloat(settings.points_per_euro));
    if (points > 0) {
      await client.query(`
        INSERT INTO loyalty_points (customer_id, order_id, type, points, description, status)
        VALUES ($1, $2, 'earn', $3, $4, $5)
      `, [customerId, orderId, points, `Punti per ordine #${orderId}`, status]);
    }
    await client.query("COMMIT");
    console.log(`Loyalty: assigned ${points} points for order ${orderId} (customer ${customerId}), status: ${status}`);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(`Loyalty: error assigning points for order ${orderId}:`, err);
  } finally {
    client.release();
  }
}
async function confirmLoyaltyPoints(orderId) {
  const client = await pool.connect();
  try {
    await client.query(`
      UPDATE loyalty_points SET status = 'confirmed'
      WHERE order_id = $1 AND status = 'pending'
    `, [orderId]);
    console.log(`Loyalty: confirmed points for order ${orderId}`);
  } finally {
    client.release();
  }
}
async function cancelLoyaltyPoints(orderId) {
  const client = await pool.connect();
  try {
    await client.query(`
      UPDATE loyalty_points SET status = 'cancelled'
      WHERE order_id = $1 AND status IN ('pending','confirmed')
    `, [orderId]);
    console.log(`Loyalty: cancelled points for order ${orderId}`);
  } finally {
    client.release();
  }
}
async function markRedemptionUsed(code, orderId) {
  const client = await pool.connect();
  try {
    await client.query(`
      UPDATE loyalty_redemptions SET used = true, order_id = $1
      WHERE code = $2 AND used = false
    `, [orderId, code]);
  } finally {
    client.release();
  }
}

// server/routes.ts
var expoServer = new Expo();
var stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: "2026-02-25.clover" }) : null;
var WC_BASE_URL2 = (process.env.WC_STORE_URL || "https://hdgaming.it") + "/wp-json/wc/v3";
var WC_KEY2 = process.env.WC_CONSUMER_KEY || "";
var WC_SECRET2 = process.env.WC_CONSUMER_SECRET || "";
var GOOGLE_PLACES_API_KEY = process.env.GOOGLE_PLACES_API_KEY || "";
var GOOGLE_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || "205844685621-2lfaghlneggtfsa1tb0abdolkkr87ofv.apps.googleusercontent.com";
var GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || "";
async function wcFetch(endpoint, params = {}) {
  const url = new URL(`${WC_BASE_URL2}${endpoint}`);
  url.searchParams.set("consumer_key", WC_KEY2);
  url.searchParams.set("consumer_secret", WC_SECRET2);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  const res = await fetch(url.toString());
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`WC API ${res.status}: ${text}`);
  }
  const totalPages = res.headers.get("x-wp-totalpages");
  const total = res.headers.get("x-wp-total");
  const data = await res.json();
  return {
    data,
    totalPages: totalPages ? parseInt(totalPages) : null,
    total: total ? parseInt(total) : null
  };
}
async function wcPost(endpoint, body) {
  const url = new URL(`${WC_BASE_URL2}${endpoint}`);
  url.searchParams.set("consumer_key", WC_KEY2);
  url.searchParams.set("consumer_secret", WC_SECRET2);
  const res = await fetch(url.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`WC API ${res.status}: ${text}`);
  }
  return await res.json();
}
async function wcPut(endpoint, body) {
  const url = new URL(`${WC_BASE_URL2}${endpoint}`);
  url.searchParams.set("consumer_key", WC_KEY2);
  url.searchParams.set("consumer_secret", WC_SECRET2);
  const res = await fetch(url.toString(), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`WC API ${res.status}: ${text}`);
  }
  return await res.json();
}
async function registerRoutes(app2) {
  app2.get("/api/products", async (req, res) => {
    try {
      const params = {
        per_page: req.query.per_page || "20",
        page: req.query.page || "1",
        status: "publish"
      };
      if (req.query.search) params.search = req.query.search;
      if (req.query.category) params.category = req.query.category;
      if (req.query.orderby) params.orderby = req.query.orderby;
      if (req.query.order) params.order = req.query.order;
      if (req.query.on_sale) params.on_sale = req.query.on_sale;
      if (req.query.featured) params.featured = req.query.featured;
      if (req.query.min_price) params.min_price = req.query.min_price;
      if (req.query.max_price) params.max_price = req.query.max_price;
      const stockFilter = req.query.stock_status;
      if (stockFilter && !stockFilter.includes(",")) {
        params.stock_status = stockFilter;
      }
      const result = await wcFetch("/products", params);
      let products = result.data;
      if (stockFilter && stockFilter.includes(",")) {
        const allowedStatuses = stockFilter.split(",");
        products = products.filter((p) => allowedStatuses.includes(p.stock_status));
      }
      res.json({ products, totalPages: result.totalPages, total: result.total });
    } catch (error) {
      console.error("Products error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/products/batch", async (req, res) => {
    try {
      const ids = req.query.ids || "";
      if (!ids) return res.json([]);
      const { data } = await wcFetch("/products", { include: ids, per_page: "50" });
      res.json(data);
    } catch (error) {
      console.error("Products batch error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/products/:id", async (req, res) => {
    try {
      const { data } = await wcFetch(`/products/${req.params.id}`);
      res.json(data);
    } catch (error) {
      console.error("Product detail error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/categories", async (req, res) => {
    try {
      const params = {
        per_page: "100",
        hide_empty: "true",
        orderby: "count",
        order: "desc"
      };
      if (req.query.parent) params.parent = req.query.parent;
      const { data } = await wcFetch("/products/categories", params);
      if (req.query.include_hidden === "1") {
        res.json(data);
        return;
      }
      let hiddenIds = [];
      try {
        const hiddenResult = await pool.query("SELECT value FROM app_settings WHERE key = 'hidden_categories'");
        if (hiddenResult.rows.length > 0) {
          const val = hiddenResult.rows[0].value;
          const parsed = Array.isArray(val) ? val : typeof val === "string" ? JSON.parse(val) : [];
          hiddenIds = Array.isArray(parsed) ? parsed.map(Number) : [];
        }
      } catch {
      }
      const filtered = hiddenIds.length > 0 ? data.filter((c) => !hiddenIds.includes(c.id)) : data;
      res.json(filtered);
    } catch (error) {
      console.error("Categories error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/auth/login", async (req, res) => {
    try {
      const { email, password } = req.body;
      if (!email) return res.status(400).json({ error: "Email obbligatoria" });
      if (!password) return res.status(400).json({ error: "Password obbligatoria" });
      const { data } = await wcFetch("/customers", { email, per_page: "1" });
      if (!Array.isArray(data) || data.length === 0) {
        return res.status(404).json({ error: "Account non trovato" });
      }
      const customer = data[0];
      const pwRow = await pool.query(
        "SELECT password_hash FROM customer_passwords WHERE customer_id = $1",
        [customer.id]
      );
      if (pwRow.rows.length === 0) {
        return res.status(401).json({ error: "Account non configurato. Contatta l'assistenza." });
      }
      const valid = await bcrypt.compare(password, pwRow.rows[0].password_hash);
      if (!valid) {
        return res.status(401).json({ error: "Password errata" });
      }
      res.json(customer);
    } catch (error) {
      console.error("Login error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  const googleOAuthTokens = /* @__PURE__ */ new Map();
  app2.get("/api/auth/google/start", (req, res) => {
    const domain = process.env.REPLIT_DEV_DOMAIN || process.env.REPLIT_DOMAINS?.split(",")[0] || req.headers.host || "";
    const callbackUrl = `https://${domain}/google-callback`;
    console.log("Google OAuth redirect_uri:", callbackUrl);
    const state = crypto2.randomBytes(32).toString("hex");
    const params = new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      redirect_uri: callbackUrl,
      response_type: "code",
      scope: "openid profile email",
      state,
      access_type: "offline",
      prompt: "select_account"
    });
    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  });
  app2.post("/api/auth/google/complete", async (req, res) => {
    try {
      const { code, redirect_uri } = req.body;
      if (!code) {
        return res.status(400).json({ error: "Codice mancante" });
      }
      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code: String(code),
          client_id: GOOGLE_CLIENT_ID,
          client_secret: GOOGLE_CLIENT_SECRET,
          redirect_uri: redirect_uri || "",
          grant_type: "authorization_code"
        })
      });
      const tokenData = await tokenRes.json();
      if (!tokenData.access_token) {
        console.error("Google token exchange failed:", tokenData);
        return res.status(400).json({ error: "Errore scambio token con Google" });
      }
      const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` }
      });
      const userInfo = await userInfoRes.json();
      if (!userInfo.email) {
        return res.status(400).json({ error: "Email non disponibile dal profilo Google" });
      }
      const { data } = await wcFetch("/customers", { email: userInfo.email, per_page: "1" });
      let customer;
      if (Array.isArray(data) && data.length > 0) {
        customer = data[0];
      } else {
        const username = userInfo.email.split("@")[0].replace(/[^a-zA-Z0-9._-]/g, "") + "_" + crypto2.randomBytes(3).toString("hex");
        const wcPassword = crypto2.randomBytes(16).toString("hex");
        try {
          customer = await wcPost("/customers", {
            email: userInfo.email,
            first_name: userInfo.given_name || "",
            last_name: userInfo.family_name || "",
            username,
            password: wcPassword
          });
        } catch (wcError) {
          const msg = wcError.message || "";
          if (msg.includes("registration-error-email-exists") || msg.includes("account is already registered")) {
            const retry = await wcFetch("/customers", { email: userInfo.email, per_page: "1" });
            if (Array.isArray(retry.data) && retry.data.length > 0) {
              customer = retry.data[0];
            }
          }
          if (!customer) throw wcError;
        }
      }
      const onetimeToken = crypto2.randomBytes(32).toString("hex");
      googleOAuthTokens.set(onetimeToken, { customer, expires: Date.now() + 12e4 });
      res.json({ token: onetimeToken });
    } catch (error) {
      console.error("Google complete error:", error.message);
      res.status(500).json({ error: "Errore durante il login con Google" });
    }
  });
  app2.get("/api/auth/google/exchange", (req, res) => {
    const { token } = req.query;
    if (!token || typeof token !== "string") {
      return res.status(400).json({ error: "Token mancante" });
    }
    const entry = googleOAuthTokens.get(token);
    googleOAuthTokens.delete(token);
    if (!entry || Date.now() > entry.expires) {
      return res.status(401).json({ error: "Token scaduto o non valido" });
    }
    res.json(entry.customer);
  });
  app2.post("/api/auth/google", async (req, res) => {
    try {
      const { email, first_name, last_name, google_id } = req.body;
      if (!email) return res.status(400).json({ error: "Email obbligatoria" });
      const { data } = await wcFetch("/customers", { email, per_page: "1" });
      if (Array.isArray(data) && data.length > 0) {
        return res.json(data[0]);
      }
      const username = email.split("@")[0].replace(/[^a-zA-Z0-9._-]/g, "") + "_" + crypto2.randomBytes(3).toString("hex");
      const wcPassword = crypto2.randomBytes(16).toString("hex");
      let customer;
      try {
        customer = await wcPost("/customers", {
          email,
          first_name: first_name || "",
          last_name: last_name || "",
          username,
          password: wcPassword
        });
      } catch (wcError) {
        const msg = wcError.message || "";
        if (msg.includes("registration-error-email-exists") || msg.includes("account is already registered")) {
          const retry = await wcFetch("/customers", { email, per_page: "1" });
          if (Array.isArray(retry.data) && retry.data.length > 0) {
            return res.json(retry.data[0]);
          }
        }
        throw wcError;
      }
      res.json(customer);
    } catch (error) {
      console.error("Google login error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/auth/register", async (req, res) => {
    try {
      const { email, first_name, last_name, password } = req.body;
      if (!email) return res.status(400).json({ error: "Email obbligatoria" });
      if (!password || password.length < 6) {
        return res.status(400).json({ error: "La password deve essere di almeno 6 caratteri" });
      }
      const username = email.split("@")[0].replace(/[^a-zA-Z0-9._-]/g, "") + "_" + crypto2.randomBytes(3).toString("hex");
      const wcPassword = crypto2.randomBytes(16).toString("hex");
      let customer;
      try {
        customer = await wcPost("/customers", {
          email,
          first_name: first_name || "",
          last_name: last_name || "",
          username,
          password: wcPassword
        });
      } catch (wcError) {
        const msg = wcError.message || "";
        if (msg.includes("registration-error-email-exists") || msg.includes("account is already registered")) {
          const existing = await wcFetch("/customers", { email, per_page: "1" });
          if (Array.isArray(existing.data) && existing.data.length > 0) {
            customer = existing.data[0];
          } else {
            return res.status(409).json({ error: "Account esistente ma non trovato. Contatta l'assistenza." });
          }
        } else {
          console.error("WooCommerce register error:", msg);
          return res.status(400).json({ error: "Errore durante la registrazione. Riprova." });
        }
      }
      const hash = await bcrypt.hash(password, 10);
      await pool.query(
        "INSERT INTO customer_passwords (customer_id, email, password_hash) VALUES ($1, $2, $3) ON CONFLICT (customer_id) DO UPDATE SET password_hash = $3",
        [customer.id, email, hash]
      );
      res.json(customer);
    } catch (error) {
      console.error("Register error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/customers/:id", async (req, res) => {
    try {
      const { data } = await wcFetch(`/customers/${req.params.id}`);
      res.json(data);
    } catch (error) {
      console.error("Customer error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.put("/api/customers/:id", async (req, res) => {
    try {
      const data = await wcPut(`/customers/${req.params.id}`, req.body);
      res.json(data);
    } catch (error) {
      console.error("Update customer error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/orders", async (req, res) => {
    try {
      const params = {
        per_page: req.query.per_page || "20",
        page: req.query.page || "1"
      };
      if (req.query.customer) params.customer = req.query.customer;
      const result = await wcFetch("/orders", params);
      res.json({ orders: result.data, totalPages: result.totalPages, total: result.total });
    } catch (error) {
      console.error("Orders error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/orders/:id", async (req, res) => {
    try {
      const { data } = await wcFetch(`/orders/${req.params.id}`);
      const order = data;
      if (order && order.customer_id === 0 && (order.status === "processing" || order.status === "completed")) {
        const appCustomerMeta = (order.meta_data || []).find((m) => m.key === "_app_customer_id");
        if (appCustomerMeta && appCustomerMeta.value) {
          try {
            await wcPut(`/orders/${req.params.id}`, {
              customer_id: parseInt(appCustomerMeta.value, 10)
            });
          } catch (e) {
            console.error("Failed to re-associate order with customer:", e.message);
          }
        }
      }
      if (order && Array.isArray(order.line_items) && order.line_items.length > 0) {
        const productIds = [...new Set(order.line_items.map((li) => li.product_id).filter(Boolean))];
        try {
          const productFetches = productIds.map((pid) => wcFetch(`/products/${pid}`).catch(() => null));
          const variationFetches = order.line_items.filter((li) => li.variation_id && li.variation_id > 0).map((li) => wcFetch(`/products/${li.product_id}/variations/${li.variation_id}`).catch(() => null));
          const allResults = await Promise.all([...productFetches, ...variationFetches]);
          const productResults = allResults.slice(0, productFetches.length);
          const variationResults = allResults.slice(productFetches.length);
          const productMap = /* @__PURE__ */ new Map();
          for (const result of productResults) {
            if (result?.data?.id) productMap.set(result.data.id, result.data);
          }
          const variationMap = /* @__PURE__ */ new Map();
          for (const result of variationResults) {
            if (result?.data?.id) variationMap.set(result.data.id, result.data);
          }
          for (const li of order.line_items) {
            const variation = li.variation_id ? variationMap.get(li.variation_id) : null;
            const product = productMap.get(li.product_id);
            const source = variation || product;
            if (source) {
              li.stock_status = source.stock_status || "instock";
              const metaSource = product || source;
              const releaseMeta = (metaSource.meta_data || []).find((m) => m.key === "data_di_rilascio_iso8601");
              li.release_date_iso = releaseMeta?.value || null;
            } else {
              li.stock_status = "instock";
              li.release_date_iso = null;
            }
          }
        } catch (e) {
          console.error("Failed to enrich line items with stock data:", e.message);
          for (const li of order.line_items) {
            li.stock_status = li.stock_status || "instock";
            li.release_date_iso = li.release_date_iso || null;
          }
        }
      }
      res.json(order);
    } catch (error) {
      console.error("Order detail error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/orders/:id/tracking", async (req, res) => {
    try {
      const orderId = req.params.id;
      try {
        const { data } = await wcFetch(`/orders/${orderId}/shipment-trackings`);
        if (Array.isArray(data) && data.length > 0) {
          return res.json(data);
        }
      } catch {
      }
      const { data: order } = await wcFetch(`/orders/${orderId}`);
      const trackingMeta = (order.meta_data || []).find((m) => m.key === "_wc_shipment_tracking_items");
      const items = trackingMeta?.value || [];
      res.json(Array.isArray(items) ? items : []);
    } catch (error) {
      console.error("Tracking fetch error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/payment-gateways", async (_req, res) => {
    try {
      const { data } = await wcFetch("/payment_gateways");
      const gateways = Array.isArray(data) ? data : [];
      const GATEWAY_ORDER = {
        "revolut_cc": 1,
        "revolut_payment_request": 2,
        "ppcp-gateway": 3,
        "scalapay": 4,
        "klarna_payments": 5,
        "bacs": 6,
        "cod": 7,
        "cheque": 8
      };
      const HIDDEN_GATEWAYS = [
        "revolut_pay",
        "woocommerce_payments_apple_pay",
        "woocommerce_payments_google_pay",
        "local_pickup",
        "cheque"
      ];
      const enabledGateways = gateways.filter((g) => g.enabled === true && !HIDDEN_GATEWAYS.includes(g.id) && g.title).map((g) => ({
        id: g.id,
        title: g.title,
        description: (g.description || "").replace(/<[^>]*>/g, ""),
        order: GATEWAY_ORDER[g.id] ?? 50
      }));
      enabledGateways.sort((a, b) => a.order - b.order);
      res.json(enabledGateways);
    } catch (error) {
      console.error("Payment gateways error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/shipping-methods", async (req, res) => {
    try {
      const country = req.query.country || "IT";
      const postcode = req.query.postcode || "";
      const subtotal = parseFloat(req.query.subtotal || "0");
      const { data: zones } = await wcFetch("/shipping/zones");
      if (!Array.isArray(zones)) {
        return res.json([]);
      }
      const matchPostcode = (pattern, pc) => {
        if (!pc) return false;
        if (pattern.includes("...")) {
          const [start, end] = pattern.split("...");
          return pc >= start && pc <= end;
        }
        if (pattern.includes("*")) {
          const prefix = pattern.replace("*", "");
          return pc.startsWith(prefix);
        }
        return pattern === pc;
      };
      let bestZone = null;
      for (const zone of zones) {
        if (zone.id === 0) continue;
        const { data: locations } = await wcFetch(`/shipping/zones/${zone.id}/locations`);
        if (!Array.isArray(locations)) continue;
        let matchPriority = -1;
        for (const loc of locations) {
          if (loc.type === "postcode" && matchPostcode(loc.code, postcode)) {
            matchPriority = Math.max(matchPriority, 3);
          } else if (loc.type === "state" && loc.code.startsWith(country)) {
            matchPriority = Math.max(matchPriority, 2);
          } else if (loc.type === "country" && loc.code === country) {
            matchPriority = Math.max(matchPriority, 1);
          } else if (loc.type === "continent") {
            const euCountries = ["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE"];
            if (loc.code === "EU" && euCountries.includes(country)) {
              matchPriority = Math.max(matchPriority, 0);
            }
          }
        }
        if (matchPriority >= 0 && (!bestZone || matchPriority > bestZone.priority)) {
          bestZone = { id: zone.id, priority: matchPriority };
        }
      }
      const matchedZoneId = bestZone?.id ?? 0;
      const { data: methods } = await wcFetch(`/shipping/zones/${matchedZoneId}/methods`);
      if (!Array.isArray(methods)) {
        return res.json([]);
      }
      const result = [];
      for (const m of methods) {
        if (!m.enabled) continue;
        const methodType = m.method_id || m.id;
        const settings = m.settings || {};
        const parseCost = (costStr) => {
          if (!costStr) return 0;
          const num = parseFloat(costStr);
          if (!isNaN(num) && /^[\d.]+$/.test(costStr.trim())) return num;
          return num || 0;
        };
        const taxStatus = settings.tax_status?.value || m.tax_status || "taxable";
        const IVA_RATE = 0.22;
        const applyCost = (baseCost) => {
          if (taxStatus === "taxable" && baseCost > 0) {
            return Math.round(baseCost * (1 + IVA_RATE) * 100) / 100;
          }
          return baseCost;
        };
        if (methodType === "free_shipping") {
          const minAmount = parseFloat(settings.min_amount?.value || "0");
          const requires = settings.requires?.value || "";
          let eligible = true;
          if (requires === "coupon" || requires === "both") {
            eligible = false;
          } else if (requires === "min_amount" || requires === "either" || requires === "") {
            if (minAmount > 0 && subtotal < minAmount) {
              eligible = false;
            }
          }
          result.push({
            id: m.instance_id || m.id,
            method_id: "free_shipping",
            title: m.title || "Spedizione gratuita",
            cost: 0,
            eligible,
            min_amount: minAmount > 0 ? minAmount : null
          });
        } else if (methodType === "flat_rate") {
          const baseCost = parseCost(settings.cost?.value || "0");
          result.push({
            id: m.instance_id || m.id,
            method_id: "flat_rate",
            title: m.title || "Tariffa fissa",
            cost: applyCost(baseCost),
            eligible: true,
            min_amount: null
          });
        } else if (methodType === "local_pickup") {
          const baseCost = parseCost(settings.cost?.value || "0");
          result.push({
            id: m.instance_id || m.id,
            method_id: "local_pickup",
            title: m.title || "Ritiro in sede",
            cost: applyCost(baseCost),
            eligible: true,
            min_amount: null
          });
        }
      }
      res.json(result);
    } catch (error) {
      console.error("Shipping methods error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/express-checkout", async (req, res) => {
    try {
      const { customer_id, payment_method, payment_method_title, items, total } = req.body;
      if (!payment_method || !items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: "Dati mancanti per express checkout" });
      }
      let billing = {
        first_name: "",
        last_name: "",
        email: "",
        phone: "",
        address_1: "",
        city: "",
        state: "",
        postcode: "",
        country: "IT"
      };
      let shipping = { ...billing };
      if (customer_id > 0) {
        try {
          const { data: customer } = await wcFetch(`/customers/${customer_id}`);
          if (customer) {
            if (customer.billing?.address_1) {
              billing = {
                first_name: customer.billing.first_name || customer.first_name || "",
                last_name: customer.billing.last_name || customer.last_name || "",
                email: customer.billing.email || customer.email || "",
                phone: customer.billing.phone || "",
                address_1: customer.billing.address_1 || "",
                address_2: customer.billing.address_2 || "",
                city: customer.billing.city || "",
                state: customer.billing.state || "",
                postcode: customer.billing.postcode || "",
                country: customer.billing.country || "IT"
              };
            } else {
              billing.first_name = customer.first_name || "";
              billing.last_name = customer.last_name || "";
              billing.email = customer.email || "";
            }
            if (customer.shipping?.address_1) {
              shipping = {
                first_name: customer.shipping.first_name || billing.first_name,
                last_name: customer.shipping.last_name || billing.last_name,
                address_1: customer.shipping.address_1,
                address_2: customer.shipping.address_2 || "",
                city: customer.shipping.city || "",
                state: customer.shipping.state || "",
                postcode: customer.shipping.postcode || "",
                country: customer.shipping.country || "IT"
              };
            } else {
              shipping = { ...billing, email: void 0, phone: void 0 };
            }
          }
        } catch {
        }
      }
      const destCountry = shipping.country || billing.country || "IT";
      const destPostcode = shipping.postcode || billing.postcode || "";
      const subtotal = typeof total === "number" ? total : parseFloat(total || "0");
      let shippingLines = [];
      try {
        const { data: zones } = await wcFetch("/shipping/zones");
        if (Array.isArray(zones)) {
          const matchPostcode = (pattern, pc) => {
            if (!pc) return false;
            if (pattern.includes("...")) {
              const [start, end] = pattern.split("...");
              return pc >= start && pc <= end;
            }
            if (pattern.includes("*")) return pc.startsWith(pattern.replace("*", ""));
            return pattern === pc;
          };
          let bestZone = null;
          for (const zone of zones) {
            if (zone.id === 0) continue;
            const { data: locations } = await wcFetch(`/shipping/zones/${zone.id}/locations`);
            if (!Array.isArray(locations)) continue;
            let matchPriority = -1;
            for (const loc of locations) {
              if (loc.type === "postcode" && matchPostcode(loc.code, destPostcode)) {
                matchPriority = Math.max(matchPriority, 3);
              } else if (loc.type === "state" && loc.code.startsWith(destCountry)) {
                matchPriority = Math.max(matchPriority, 2);
              } else if (loc.type === "country" && loc.code === destCountry) {
                matchPriority = Math.max(matchPriority, 1);
              } else if (loc.type === "continent") {
                const euCountries = ["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE"];
                if (loc.code === "EU" && euCountries.includes(destCountry)) matchPriority = Math.max(matchPriority, 0);
              }
            }
            if (matchPriority >= 0 && (!bestZone || matchPriority > bestZone.priority)) {
              bestZone = { id: zone.id, priority: matchPriority };
            }
          }
          const zoneId = bestZone?.id ?? 0;
          const { data: methods } = await wcFetch(`/shipping/zones/${zoneId}/methods`);
          if (Array.isArray(methods)) {
            const IVA_RATE = 0.22;
            const parseCost = (s) => {
              const n = parseFloat(s);
              return isNaN(n) ? 0 : n;
            };
            const applyCost = (base, taxStatus) => taxStatus === "taxable" && base > 0 ? Math.round(base * (1 + IVA_RATE) * 100) / 100 : base;
            let chosen = null;
            for (const m of methods) {
              if (!m.enabled) continue;
              const mType = m.method_id || m.id;
              const settings = m.settings || {};
              const taxStatus = settings.tax_status?.value || "taxable";
              if (mType === "free_shipping") {
                const minAmount = parseFloat(settings.min_amount?.value || "0");
                const requires = settings.requires?.value || "";
                let eligible = true;
                if (requires === "coupon" || requires === "both") eligible = false;
                else if ((requires === "min_amount" || requires === "either" || requires === "") && minAmount > 0 && subtotal < minAmount) eligible = false;
                if (eligible && !chosen) {
                  chosen = { method_id: "free_shipping", method_title: m.title || "Spedizione gratuita", total: "0.00" };
                }
              } else if (mType === "flat_rate" && !chosen) {
                const base = parseCost(settings.cost?.value || "0");
                chosen = { method_id: "flat_rate", method_title: m.title || "Tariffa fissa", total: applyCost(base, taxStatus).toFixed(2) };
              }
            }
            if (!chosen) {
              const first = methods.find((m) => m.enabled);
              if (first) chosen = { method_id: first.method_id || first.id, method_title: first.title || "Spedizione", total: "0.00" };
            }
            if (chosen) shippingLines = [chosen];
          }
        }
      } catch {
      }
      const ONLINE_GATEWAYS = ["revolut_cc", "revolut_payment_request", "ppcp-gateway", "scalapay", "klarna_payments"];
      const orderBody = {
        payment_method,
        payment_method_title: payment_method_title || payment_method,
        set_paid: false,
        customer_id: 0,
        billing,
        shipping: { ...shipping, email: void 0, phone: void 0 },
        line_items: items.map((item) => ({ product_id: item.id, quantity: item.quantity })),
        shipping_lines: shippingLines
      };
      if (ONLINE_GATEWAYS.includes(payment_method) && customer_id > 0) {
        orderBody.meta_data = [{ key: "_app_customer_id", value: String(customer_id) }];
      }
      if (!orderBody.billing.email || !orderBody.billing.email.includes("@")) {
        orderBody.billing.email = `express-${Date.now()}@noreply.hdgaming.it`;
      }
      const order = await wcPost("/orders", orderBody);
      res.json(order);
    } catch (error) {
      console.error("Express checkout error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/orders", async (req, res) => {
    try {
      const body = { ...req.body };
      const loyaltyCode = body.loyalty_code;
      delete body.loyalty_code;
      if (loyaltyCode) {
        const codeUpper = loyaltyCode.trim().toUpperCase();
        const redemptionResult = await pool.query(
          `SELECT * FROM loyalty_redemptions WHERE code = $1 AND used = false AND expires_at > NOW()`,
          [codeUpper]
        );
        if (redemptionResult.rows.length > 0) {
          const redemption = redemptionResult.rows[0];
          const discountEuro = parseFloat(redemption.discount_euro);
          if (!body.meta_data) body.meta_data = [];
          body.meta_data.push({ key: "_loyalty_code", value: codeUpper });
          body.fee_lines = [
            ...body.fee_lines || [],
            {
              name: `Sconto fedelt\xE0 (${redemption.points_used} punti)`,
              total: (-discountEuro).toFixed(2),
              tax_class: "",
              tax_status: "none"
            }
          ];
        }
      }
      const ONLINE_GATEWAYS = ["revolut_cc", "revolut_payment_request", "ppcp-gateway", "scalapay", "klarna_payments"];
      if (ONLINE_GATEWAYS.includes(body.payment_method) && body.customer_id > 0) {
        if (!body.meta_data) body.meta_data = [];
        body.meta_data.push({ key: "_app_customer_id", value: String(body.customer_id) });
        body.customer_id = 0;
      }
      const order = await wcPost("/orders", body);
      if (loyaltyCode && order?.id) {
        const codeUpper = loyaltyCode.trim().toUpperCase();
        const customerId = order.customer_id || 0;
        const orderTotal = parseFloat(order.total || "0");
        await markRedemptionUsed(codeUpper, order.id);
        if (customerId > 0 && orderTotal > 0) {
          await assignLoyaltyPoints(order.id, customerId, orderTotal, "pending", body.payment_method || "");
        }
      }
      res.json(order);
    } catch (error) {
      console.error("Create order error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/wishlist/:customerId", async (req, res) => {
    try {
      const { customerId } = req.params;
      const result = await pool.query(
        "SELECT * FROM wishlist_items WHERE customer_id = $1 ORDER BY created_at DESC",
        [customerId]
      );
      res.json(result.rows);
    } catch (error) {
      console.error("Get wishlist error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/wishlist", async (req, res) => {
    try {
      const { customerId, productId, productName, priceAtAdd, notifyBackInStock } = req.body;
      if (!customerId || !productId) {
        return res.status(400).json({ error: "customerId e productId obbligatori" });
      }
      const result = await pool.query(
        `INSERT INTO wishlist_items (customer_id, product_id, product_name, price_at_add, notify_back_in_stock)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (customer_id, product_id) DO UPDATE SET
           product_name = COALESCE($3, wishlist_items.product_name),
           price_at_add = COALESCE($4, wishlist_items.price_at_add)
         RETURNING *`,
        [customerId, productId, productName || "", priceAtAdd || 0, notifyBackInStock || false]
      );
      res.json(result.rows[0]);
    } catch (error) {
      console.error("Add wishlist error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.delete("/api/wishlist/:customerId/:productId", async (req, res) => {
    try {
      const { customerId, productId } = req.params;
      await pool.query(
        "DELETE FROM wishlist_items WHERE customer_id = $1 AND product_id = $2",
        [customerId, productId]
      );
      res.json({ success: true });
    } catch (error) {
      console.error("Remove wishlist error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.patch("/api/wishlist/:customerId/:productId", async (req, res) => {
    try {
      const { customerId, productId } = req.params;
      const { notifyBackInStock } = req.body;
      const result = await pool.query(
        `UPDATE wishlist_items SET notify_back_in_stock = $1, notified_back_in_stock = CASE WHEN $1 = TRUE THEN FALSE ELSE notified_back_in_stock END
         WHERE customer_id = $2 AND product_id = $3 RETURNING *`,
        [notifyBackInStock, customerId, productId]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Elemento non trovato" });
      }
      res.json(result.rows[0]);
    } catch (error) {
      console.error("Update wishlist error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/wishlist/product/:productId/count", async (req, res) => {
    try {
      const { productId } = req.params;
      const result = await pool.query(
        "SELECT COUNT(*) FROM wishlist_items WHERE product_id = $1",
        [productId]
      );
      res.json({ count: parseInt(result.rows[0].count) });
    } catch (error) {
      console.error("Wishlist count error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/places/autocomplete", async (req, res) => {
    try {
      const input = req.query.input;
      if (!input || input.length < 3) {
        return res.json({ predictions: [] });
      }
      if (!GOOGLE_PLACES_API_KEY) {
        return res.status(500).json({ error: "Google Places API key not configured" });
      }
      const url = new URL("https://maps.googleapis.com/maps/api/place/autocomplete/json");
      url.searchParams.set("input", input);
      url.searchParams.set("key", GOOGLE_PLACES_API_KEY);
      url.searchParams.set("types", "address");
      url.searchParams.set("components", "country:it");
      url.searchParams.set("language", "it");
      const response = await fetch(url.toString());
      const data = await response.json();
      const predictions = (data.predictions || []).map((p) => ({
        description: p.description,
        place_id: p.place_id
      }));
      res.json({ predictions });
    } catch (error) {
      console.error("Places autocomplete error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/places/details", async (req, res) => {
    try {
      const placeId = req.query.place_id;
      if (!placeId) {
        return res.status(400).json({ error: "place_id required" });
      }
      if (!GOOGLE_PLACES_API_KEY) {
        return res.status(500).json({ error: "Google Places API key not configured" });
      }
      const url = new URL("https://maps.googleapis.com/maps/api/place/details/json");
      url.searchParams.set("place_id", placeId);
      url.searchParams.set("key", GOOGLE_PLACES_API_KEY);
      url.searchParams.set("fields", "address_components,formatted_address");
      url.searchParams.set("language", "it");
      const response = await fetch(url.toString());
      const data = await response.json();
      const components = data.result?.address_components || [];
      const get = (type) => components.find((c) => c.types.includes(type));
      const streetNumber = get("street_number")?.long_name || "";
      const route = get("route")?.long_name || "";
      const city = get("locality")?.long_name || get("administrative_area_level_3")?.long_name || "";
      const province = get("administrative_area_level_2")?.short_name || "";
      const postcode = get("postal_code")?.long_name || "";
      const country = get("country")?.short_name || "IT";
      const address_1 = route ? streetNumber ? `${route}, ${streetNumber}` : route : "";
      res.json({
        address_1,
        city,
        state: province,
        postcode,
        country,
        formatted_address: data.result?.formatted_address || ""
      });
    } catch (error) {
      console.error("Places details error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/stripe/config", (req, res) => {
    const publishableKey = process.env.STRIPE_PUBLISHABLE_KEY;
    if (!publishableKey) {
      return res.status(503).json({ error: "Stripe non configurato" });
    }
    res.json({ publishableKey });
  });
  app2.post("/api/stripe/payment-intent", async (req, res) => {
    try {
      if (!stripe) {
        return res.status(503).json({ error: "Stripe non configurato" });
      }
      const {
        billing,
        shipping,
        sameAsShipping,
        items,
        selectedShipping,
        shippingMethod,
        orderNotes,
        wantInvoice,
        invoiceVat,
        invoiceSdi,
        invoicePec,
        coupon,
        customer_id,
        loyalty_code
      } = req.body;
      if (!billing || !items || !items.length) {
        return res.status(400).json({ error: "Dati ordine mancanti" });
      }
      const shippingAddress = sameAsShipping ? { ...billing, email: void 0, phone: void 0 } : { ...shipping };
      const orderData = {
        payment_method: "stripe",
        payment_method_title: "Carta di credito / Apple Pay / Google Pay",
        set_paid: false,
        customer_id: customer_id || 0,
        billing: { ...billing, state: billing.state || "", country: billing.country || "IT" },
        shipping: { ...shippingAddress, state: shippingAddress.state || "", country: shippingAddress.country || "IT" },
        line_items: items.map((item) => ({
          product_id: item.id,
          quantity: item.quantity
        })),
        shipping_lines: shippingMethod ? [{ method_id: shippingMethod.method_id, method_title: shippingMethod.title, total: shippingMethod.cost.toFixed(2) }] : []
      };
      if (orderNotes?.trim()) {
        orderData.customer_note = orderNotes.trim();
      }
      if (coupon) {
        orderData.coupon_lines = [{ code: coupon }];
      }
      if (wantInvoice) {
        if (!orderData.meta_data) orderData.meta_data = [];
        orderData.meta_data.push(
          { key: "billing_vat_number", value: invoiceVat?.trim() || "" },
          { key: "billing_sdi_code", value: (invoiceSdi?.trim() || "").toUpperCase() },
          { key: "billing_pec", value: (invoicePec?.trim() || "").toLowerCase() },
          { key: "requires_invoice", value: "yes" }
        );
      }
      if (loyalty_code) {
        const codeUpper = loyalty_code.trim().toUpperCase();
        const redemptionCheck = await pool.query(
          `SELECT * FROM loyalty_redemptions WHERE code = $1 AND used = false AND expires_at > NOW()`,
          [codeUpper]
        );
        if (redemptionCheck.rows.length > 0) {
          const redemption = redemptionCheck.rows[0];
          const discountEuro = parseFloat(redemption.discount_euro);
          if (!orderData.meta_data) orderData.meta_data = [];
          orderData.meta_data.push({ key: "_loyalty_code", value: codeUpper });
          orderData.fee_lines = [
            ...orderData.fee_lines || [],
            {
              name: `Sconto fedelt\xE0 (${redemption.points_used} punti)`,
              total: (-discountEuro).toFixed(2),
              tax_class: "",
              tax_status: "none"
            }
          ];
        }
      }
      const wcOrder = await wcPost("/orders", orderData);
      if (!wcOrder || !wcOrder.id) {
        return res.status(500).json({ error: "Impossibile creare l'ordine" });
      }
      const totalCents = Math.round(parseFloat(wcOrder.total) * 100);
      const paymentIntent = await stripe.paymentIntents.create({
        amount: totalCents,
        currency: "eur",
        metadata: {
          wc_order_id: String(wcOrder.id),
          customer_email: billing.email || ""
        },
        receipt_email: billing.email || void 0
      });
      await wcPut(`/orders/${wcOrder.id}`, {
        meta_data: [
          ...wcOrder.meta_data || [],
          { key: "_stripe_payment_intent_id", value: paymentIntent.id }
        ]
      });
      res.json({
        clientSecret: paymentIntent.client_secret,
        orderId: wcOrder.id,
        amount: totalCents,
        currency: "eur"
      });
    } catch (error) {
      console.error("Stripe payment-intent error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/stripe/webhook", async (req, res) => {
    try {
      if (!stripe) {
        return res.status(503).json({ error: "Stripe non configurato" });
      }
      let event;
      const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
      if (webhookSecret) {
        const sig = req.headers["stripe-signature"];
        try {
          const rawBody = req.rawBody;
          event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);
        } catch (err) {
          console.error("Stripe webhook signature error:", err.message);
          return res.status(400).json({ error: "Webhook signature invalida" });
        }
      } else {
        event = req.body;
      }
      if (event.type === "payment_intent.succeeded") {
        const pi = event.data.object;
        const wcOrderId = pi.metadata?.wc_order_id;
        if (wcOrderId) {
          try {
            const updatedOrder = await wcPut(`/orders/${wcOrderId}`, { status: "processing", set_paid: true });
            console.log(`Stripe webhook: order ${wcOrderId} \u2192 processing`);
            const customerId = updatedOrder?.customer_id || 0;
            const orderTotal = parseFloat(updatedOrder?.total || "0");
            if (customerId > 0 && orderTotal > 0) {
              const loyaltyCode = (updatedOrder?.meta_data || []).find((m) => m.key === "_loyalty_code")?.value;
              if (loyaltyCode) {
                await markRedemptionUsed(loyaltyCode, parseInt(wcOrderId));
              }
              await assignLoyaltyPoints(parseInt(wcOrderId), customerId, orderTotal, "pending", "stripe");
            }
          } catch (e) {
            console.error("Stripe webhook WC update error:", e.message);
          }
        }
      } else if (event.type === "payment_intent.payment_failed") {
        const pi = event.data.object;
        const wcOrderId = pi.metadata?.wc_order_id;
        if (wcOrderId) {
          try {
            await wcPut(`/orders/${wcOrderId}`, { status: "failed" });
            console.log(`Stripe webhook: order ${wcOrderId} \u2192 failed`);
          } catch (e) {
            console.error("Stripe webhook WC update error:", e.message);
          }
        }
      }
      res.json({ received: true });
    } catch (error) {
      console.error("Stripe webhook error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/wc-webhook/order-completed", async (req, res) => {
    try {
      const order = req.body;
      if (!order || !order.id) return res.json({ received: true });
      const orderId = parseInt(order.id);
      const customerId = parseInt(order.customer_id || "0");
      const orderTotal = parseFloat(order.total || "0");
      if (customerId > 0 && orderTotal > 0) {
        const existing = await pool.query(
          `SELECT id FROM loyalty_points WHERE order_id = $1 AND type = 'earn' AND status != 'cancelled'`,
          [orderId]
        );
        if (existing.rows.length > 0) {
          await confirmLoyaltyPoints(orderId);
        } else {
          const loyaltyCode = (order.meta_data || []).find((m) => m.key === "_loyalty_code")?.value;
          if (loyaltyCode) {
            await markRedemptionUsed(loyaltyCode, orderId);
          }
          const orderPaymentMethod = order.payment_method || "";
          await assignLoyaltyPoints(orderId, customerId, orderTotal, "confirmed", orderPaymentMethod);
        }
      }
      res.json({ received: true });
    } catch (error) {
      console.error("WC order-completed webhook error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/wc-webhook/order-cancelled", async (req, res) => {
    try {
      const order = req.body;
      if (!order || !order.id) return res.json({ received: true });
      await cancelLoyaltyPoints(parseInt(order.id));
      res.json({ received: true });
    } catch (error) {
      console.error("WC order-cancelled webhook error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });
  registerLoyaltyRoutes(app2);
  app2.post("/api/tickets", async (req, res) => {
    try {
      const { customer_id, customer_email, customer_name, subject, category, message, order_id, order_number } = req.body;
      if (!customer_email || !subject || !message) {
        return res.status(400).json({ error: "Email, soggetto e messaggio sono obbligatori" });
      }
      const validCategories = ["order_issue", "product_question", "shipping", "returns", "other"];
      const cat = validCategories.includes(category) ? category : "other";
      const ticketResult = await pool.query(
        `INSERT INTO support_tickets (customer_id, customer_email, customer_name, subject, category, order_id, order_number)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [customer_id || null, customer_email.toLowerCase().trim(), customer_name || "Utente", subject.trim(), cat, order_id || null, order_number || null]
      );
      const ticket = ticketResult.rows[0];
      await pool.query(
        `INSERT INTO ticket_messages (ticket_id, sender_type, sender_name, message)
         VALUES ($1, 'user', $2, $3)`,
        [ticket.id, customer_name || "Utente", message.trim()]
      );
      let aiReplyGenerated = false;
      try {
        const autoReplyCheck = await pool.query("SELECT auto_reply_enabled FROM ai_settings ORDER BY id LIMIT 1");
        const autoReplyEnabled = autoReplyCheck.rows.length === 0 || autoReplyCheck.rows[0].auto_reply_enabled !== false;
        if (!autoReplyEnabled) {
          console.log("AI auto-reply skipped: disabled in ai_settings");
        } else {
          const { generateTicketReply: generateTicketReply2 } = await Promise.resolve().then(() => (init_ai_service(), ai_service_exports));
          const trustedCustomerId = ticket.customer_id ? parseInt(String(ticket.customer_id)) : null;
          const trustedOrderId = ticket.order_id ? parseInt(String(ticket.order_id)) : null;
          const aiReply = await generateTicketReply2(
            {
              subject: subject.trim(),
              category: cat,
              customerName: customer_name || "Utente",
              customerEmail: ticket.customer_email,
              orderNumber: ticket.order_number || null,
              customerId: trustedCustomerId,
              orderId: trustedOrderId
            },
            message.trim(),
            pool
          );
          if (aiReply) {
            await pool.query(
              `INSERT INTO ticket_messages (ticket_id, sender_type, sender_name, message)
               VALUES ($1, 'ai', 'Assistente AI', $2)`,
              [ticket.id, aiReply]
            );
            await pool.query(
              `UPDATE support_tickets SET status = 'waiting_for_customer', updated_at = NOW() WHERE id = $1`,
              [ticket.id]
            );
            aiReplyGenerated = true;
          }
        }
      } catch (aiError) {
        console.error("AI auto-reply error (non-blocking):", aiError);
      }
      if (customer_id) {
        try {
          const tokensResult = await pool.query(
            `SELECT token FROM push_tokens WHERE customer_id = $1`,
            [customer_id]
          );
          const validTokens = tokensResult.rows.map((r) => r.token).filter((t) => expoServer.isExpoPushToken(t));
          if (validTokens.length > 0) {
            const notifBody = aiReplyGenerated ? `Il tuo ticket "${subject.trim()}" ha ricevuto una risposta automatica. Controlla i dettagli nell'app!` : `Il tuo ticket "${subject.trim()}" \xE8 stato ricevuto. Ti risponderemo al pi\xF9 presto!`;
            const messages = validTokens.map((token) => ({
              to: token,
              sound: "default",
              title: "Ticket ricevuto",
              body: notifBody,
              data: { type: "ticket_created", ticketId: String(ticket.id) }
            }));
            const chunks = expoServer.chunkPushNotifications(messages);
            for (const chunk of chunks) {
              await expoServer.sendPushNotificationsAsync(chunk).catch(() => {
              });
            }
          }
        } catch {
        }
      }
      const updatedTicket = aiReplyGenerated ? (await pool.query(`SELECT * FROM support_tickets WHERE id = $1`, [ticket.id])).rows[0] : ticket;
      res.json({ success: true, ticket: updatedTicket });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/tickets", async (req, res) => {
    try {
      const { customer_id, email } = req.query;
      if (!customer_id && !email) {
        return res.status(400).json({ error: "customer_id o email richiesto" });
      }
      let result;
      if (customer_id) {
        result = await pool.query(
          `SELECT st.*,
             (SELECT tm.sender_type FROM ticket_messages tm WHERE tm.ticket_id = st.id ORDER BY tm.created_at DESC LIMIT 1) AS last_sender_type,
             (SELECT tm.created_at FROM ticket_messages tm WHERE tm.ticket_id = st.id ORDER BY tm.created_at DESC LIMIT 1) AS last_message_at
           FROM support_tickets st
           WHERE st.customer_id = $1
           ORDER BY st.updated_at DESC`,
          [parseInt(customer_id)]
        );
      } else {
        result = await pool.query(
          `SELECT st.*,
             (SELECT tm.sender_type FROM ticket_messages tm WHERE tm.ticket_id = st.id ORDER BY tm.created_at DESC LIMIT 1) AS last_sender_type,
             (SELECT tm.created_at FROM ticket_messages tm WHERE tm.ticket_id = st.id ORDER BY tm.created_at DESC LIMIT 1) AS last_message_at
           FROM support_tickets st
           WHERE st.customer_email = $1
           ORDER BY st.updated_at DESC`,
          [email.toLowerCase().trim()]
        );
      }
      res.json(result.rows);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/tickets/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { customer_id, email } = req.query;
      const ticketResult = await pool.query(`SELECT * FROM support_tickets WHERE id = $1`, [id]);
      if (ticketResult.rows.length === 0) {
        return res.status(404).json({ error: "Ticket non trovato" });
      }
      const ticket = ticketResult.rows[0];
      if (customer_id && ticket.customer_id !== parseInt(customer_id)) {
        return res.status(403).json({ error: "Non autorizzato" });
      }
      if (email && ticket.customer_email !== email.toLowerCase().trim()) {
        return res.status(403).json({ error: "Non autorizzato" });
      }
      const messagesResult = await pool.query(
        `SELECT * FROM ticket_messages WHERE ticket_id = $1 ORDER BY created_at ASC`,
        [id]
      );
      res.json({ ...ticket, messages: messagesResult.rows });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/tickets/:id/messages", async (req, res) => {
    try {
      const { id } = req.params;
      const { customer_id, email, sender_name, message } = req.body;
      if (!message) {
        return res.status(400).json({ error: "Messaggio obbligatorio" });
      }
      const ticketResult = await pool.query(`SELECT * FROM support_tickets WHERE id = $1`, [id]);
      if (ticketResult.rows.length === 0) {
        return res.status(404).json({ error: "Ticket non trovato" });
      }
      const ticket = ticketResult.rows[0];
      if (ticket.status === "closed") {
        return res.status(400).json({ error: "Il ticket \xE8 chiuso" });
      }
      if (customer_id && ticket.customer_id !== parseInt(customer_id)) {
        return res.status(403).json({ error: "Non autorizzato" });
      }
      if (email && ticket.customer_email !== email.toLowerCase().trim()) {
        return res.status(403).json({ error: "Non autorizzato" });
      }
      const msgResult = await pool.query(
        `INSERT INTO ticket_messages (ticket_id, sender_type, sender_name, message)
         VALUES ($1, 'user', $2, $3) RETURNING *`,
        [id, sender_name || ticket.customer_name, message.trim()]
      );
      await pool.query(
        `UPDATE support_tickets SET updated_at = NOW(), status = CASE WHEN status = 'closed' THEN 'open' ELSE status END WHERE id = $1`,
        [id]
      );
      let aiReplyGenerated = false;
      try {
        const autoReplyCheck = await pool.query("SELECT auto_reply_enabled FROM ai_settings ORDER BY id LIMIT 1");
        const autoReplyEnabled = autoReplyCheck.rows.length === 0 || autoReplyCheck.rows[0].auto_reply_enabled !== false;
        if (autoReplyEnabled) {
          const historyResult = await pool.query(
            `SELECT sender_type, message FROM ticket_messages WHERE ticket_id = $1 ORDER BY created_at ASC`,
            [id]
          );
          const allMessages = historyResult.rows;
          const previousMessages = allMessages.slice(0, allMessages.length - 1);
          const { generateTicketReply: generateTicketReply2 } = await Promise.resolve().then(() => (init_ai_service(), ai_service_exports));
          const conversationHistory = previousMessages.map((m) => ({
            role: m.sender_type,
            content: m.message
          }));
          const trustedCustomerId = ticket.customer_id ? parseInt(String(ticket.customer_id)) : null;
          const trustedOrderId = ticket.order_id ? parseInt(String(ticket.order_id)) : null;
          const aiReply = await generateTicketReply2(
            {
              subject: ticket.subject,
              category: ticket.category,
              customerName: ticket.customer_name,
              customerEmail: ticket.customer_email,
              orderNumber: ticket.order_number || null,
              customerId: trustedCustomerId,
              orderId: trustedOrderId,
              conversationHistory
            },
            message.trim(),
            pool
          );
          if (aiReply) {
            await pool.query(
              `INSERT INTO ticket_messages (ticket_id, sender_type, sender_name, message)
               VALUES ($1, 'ai', 'Assistente AI', $2)`,
              [id, aiReply]
            );
            await pool.query(
              `UPDATE support_tickets SET status = 'waiting_for_customer', updated_at = NOW() WHERE id = $1`,
              [id]
            );
            aiReplyGenerated = true;
            if (ticket.customer_id) {
              try {
                const tokensResult = await pool.query(
                  `SELECT token FROM push_tokens WHERE customer_id = $1`,
                  [ticket.customer_id]
                );
                const validTokens = tokensResult.rows.map((r) => r.token).filter((t) => expoServer.isExpoPushToken(t));
                if (validTokens.length > 0) {
                  const pushMsgs = validTokens.map((token) => ({
                    to: token,
                    sound: "default",
                    title: "Nuova risposta al tuo ticket",
                    body: `Il tuo ticket "${ticket.subject}" ha ricevuto una risposta. Controlla nell'app!`,
                    data: { type: "ticket_reply", ticketId: String(id) }
                  }));
                  const chunks = expoServer.chunkPushNotifications(pushMsgs);
                  for (const chunk of chunks) {
                    await expoServer.sendPushNotificationsAsync(chunk).catch(() => {
                    });
                  }
                }
              } catch {
              }
            }
          }
        }
      } catch (aiError) {
        console.error("AI auto-reply error (non-blocking):", aiError);
      }
      res.json({ success: true, message: msgResult.rows[0], aiReplyGenerated });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  const httpServer = createServer(app2);
  startBackInStockChecker();
  return httpServer;
}
async function checkBackInStock() {
  const client = await pool.connect();
  try {
    const lockResult = await client.query("SELECT pg_try_advisory_lock(42424242)");
    if (!lockResult.rows[0].pg_try_advisory_lock) {
      client.release();
      return;
    }
    const pendingItems = await pool.query(
      `SELECT wi.product_id, wi.product_name, wi.customer_id
       FROM wishlist_items wi
       WHERE wi.notify_back_in_stock = TRUE AND wi.notified_back_in_stock = FALSE`
    );
    if (pendingItems.rows.length === 0) return;
    const productIds = [...new Set(pendingItems.rows.map((r) => r.product_id))];
    const productStatuses = {};
    for (let i = 0; i < productIds.length; i += 10) {
      const batch = productIds.slice(i, i + 10);
      try {
        const { data } = await wcFetch("/products", {
          include: batch.join(","),
          per_page: "10"
        });
        for (const p of data) {
          productStatuses[p.id] = p.stock_status;
        }
      } catch (e) {
        console.error("Back-in-stock WC fetch error:", e.message);
      }
    }
    const restockedProducts = productIds.filter(
      (pid) => productStatuses[pid] === "instock" || productStatuses[pid] === "onbackorder"
    );
    if (restockedProducts.length === 0) return;
    for (const productId of restockedProducts) {
      const watchers = pendingItems.rows.filter((r) => r.product_id === productId);
      const customerIds = watchers.map((w) => w.customer_id);
      const productName = watchers[0]?.product_name || "Prodotto";
      const tokensResult = await pool.query(
        `SELECT token FROM push_tokens WHERE customer_id = ANY($1)`,
        [customerIds]
      );
      const validTokens = tokensResult.rows.map((r) => r.token).filter((t) => Expo.isExpoPushToken(t));
      if (validTokens.length > 0) {
        const messages = validTokens.map((token) => ({
          to: token,
          sound: "default",
          title: "Tornato disponibile!",
          body: `${productName} \xE8 tornato disponibile!`,
          data: { type: "back_in_stock", productId, screen: `/product/${productId}` }
        }));
        const chunks = expoServer.chunkPushNotifications(messages);
        for (const chunk of chunks) {
          try {
            await expoServer.sendPushNotificationsAsync(chunk);
          } catch (e) {
            console.error("Back-in-stock push error:", e);
          }
        }
      }
      await pool.query(
        `UPDATE wishlist_items SET notified_back_in_stock = TRUE
         WHERE product_id = $1 AND notify_back_in_stock = TRUE AND notified_back_in_stock = FALSE`,
        [productId]
      );
      console.log(`Back-in-stock notification sent for product ${productId} to ${validTokens.length} users`);
    }
  } catch (error) {
    console.error("Back-in-stock checker error:", error.message);
  } finally {
    try {
      await client.query("SELECT pg_advisory_unlock(42424242)");
    } catch {
    }
    client.release();
  }
}
function startBackInStockChecker() {
  setTimeout(() => checkBackInStock(), 6e4);
  setInterval(() => checkBackInStock(), 30 * 60 * 1e3);
  console.log("Back-in-stock checker started (runs every 30 minutes)");
}

// server/admin-routes.ts
import bcrypt2 from "bcryptjs";
import { Expo as Expo2 } from "expo-server-sdk";
var WC_BASE_URL3 = (process.env.WC_STORE_URL || "https://hdgaming.it") + "/wp-json/wc/v3";
var WC_KEY3 = process.env.WC_CONSUMER_KEY || "";
var WC_SECRET3 = process.env.WC_CONSUMER_SECRET || "";
async function wcAdminFetch(endpoint) {
  const url = new URL(`${WC_BASE_URL3}${endpoint}`);
  url.searchParams.set("consumer_key", WC_KEY3);
  url.searchParams.set("consumer_secret", WC_SECRET3);
  const res = await fetch(url.toString());
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`WC ${res.status}: ${t}`);
  }
  return { data: await res.json() };
}
async function wcAdminPost(endpoint, body) {
  const url = new URL(`${WC_BASE_URL3}${endpoint}`);
  url.searchParams.set("consumer_key", WC_KEY3);
  url.searchParams.set("consumer_secret", WC_SECRET3);
  const res = await fetch(url.toString(), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`WC ${res.status}: ${t}`);
  }
  return res.json();
}
async function wcAdminPut(endpoint, body) {
  const url = new URL(`${WC_BASE_URL3}${endpoint}`);
  url.searchParams.set("consumer_key", WC_KEY3);
  url.searchParams.set("consumer_secret", WC_SECRET3);
  const res = await fetch(url.toString(), { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`WC ${res.status}: ${t}`);
  }
  return res.json();
}
async function wcAdminDelete(endpoint) {
  const url = new URL(`${WC_BASE_URL3}${endpoint}`);
  url.searchParams.set("consumer_key", WC_KEY3);
  url.searchParams.set("consumer_secret", WC_SECRET3);
  const res = await fetch(url.toString(), { method: "DELETE" });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`WC ${res.status}: ${t}`);
  }
  return res.json();
}
var expo = new Expo2();
function generateSessionId() {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  for (let i = 0; i < 64; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}
async function requireAdmin(req, res, next) {
  const sessionId = req.headers["x-admin-session"] || req.query.session;
  if (!sessionId) {
    return res.status(401).json({ error: "Non autenticato" });
  }
  try {
    const result = await pool.query(
      `SELECT username FROM admin_sessions WHERE id = $1 AND expires_at > NOW()`,
      [sessionId]
    );
    if (result.rows.length === 0) {
      return res.status(401).json({ error: "Sessione scaduta" });
    }
    await pool.query(
      `UPDATE admin_sessions SET expires_at = NOW() + interval '24 hours' WHERE id = $1`,
      [sessionId]
    );
    next();
  } catch (e) {
    return res.status(500).json({ error: "Errore verifica sessione" });
  }
}
function registerAdminRoutes(app2) {
  app2.post("/api/admin/login", async (req, res) => {
    try {
      const { username, password } = req.body;
      if (!username || !password) {
        return res.status(400).json({ error: "Credenziali mancanti" });
      }
      const result = await pool.query("SELECT * FROM admin_users WHERE username = $1", [username]);
      if (result.rows.length === 0) {
        return res.status(401).json({ error: "Credenziali non valide" });
      }
      const valid = await bcrypt2.compare(password, result.rows[0].password_hash);
      if (!valid) {
        return res.status(401).json({ error: "Credenziali non valide" });
      }
      const sessionId = generateSessionId();
      await pool.query(
        `INSERT INTO admin_sessions (id, username, expires_at) VALUES ($1, $2, NOW() + interval '24 hours')`,
        [sessionId, username]
      );
      res.json({ session: sessionId, username });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/admin/change-password", requireAdmin, async (req, res) => {
    try {
      const { current_password, new_password } = req.body;
      const sessionId = req.headers["x-admin-session"];
      const sessionResult = await pool.query(
        `SELECT username FROM admin_sessions WHERE id = $1 AND expires_at > NOW()`,
        [sessionId]
      );
      if (sessionResult.rows.length === 0) return res.status(401).json({ error: "Non autenticato" });
      const username = sessionResult.rows[0].username;
      const result = await pool.query("SELECT * FROM admin_users WHERE username = $1", [username]);
      const valid = await bcrypt2.compare(current_password, result.rows[0].password_hash);
      if (!valid) return res.status(400).json({ error: "Password attuale non corretta" });
      const hash = await bcrypt2.hash(new_password, 10);
      await pool.query("UPDATE admin_users SET password_hash = $1 WHERE username = $2", [hash, username]);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/admin/banners", requireAdmin, async (_req, res) => {
    try {
      const result = await pool.query("SELECT * FROM slider_banners ORDER BY sort_order ASC");
      res.json(result.rows);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/admin/banners", requireAdmin, async (req, res) => {
    try {
      const { title, subtitle, image_url, link_type, link_value, button_text, sort_order, active } = req.body;
      const result = await pool.query(
        `INSERT INTO slider_banners (title, subtitle, image_url, link_type, link_value, button_text, sort_order, active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
        [title || "", subtitle || "", image_url || "", link_type || "search", link_value || "", button_text || "Scopri", sort_order || 0, active !== false]
      );
      res.json(result.rows[0]);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.put("/api/admin/banners/:id", requireAdmin, async (req, res) => {
    try {
      const { title, subtitle, image_url, link_type, link_value, button_text, sort_order, active } = req.body;
      const result = await pool.query(
        `UPDATE slider_banners SET title=$1, subtitle=$2, image_url=$3, link_type=$4, link_value=$5, 
         button_text=$6, sort_order=$7, active=$8 WHERE id=$9 RETURNING *`,
        [title, subtitle, image_url, link_type, link_value, button_text, sort_order, active, req.params.id]
      );
      res.json(result.rows[0]);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.delete("/api/admin/banners/:id", requireAdmin, async (req, res) => {
    try {
      await pool.query("DELETE FROM slider_banners WHERE id = $1", [req.params.id]);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/admin/featured-categories", requireAdmin, async (_req, res) => {
    try {
      const result = await pool.query("SELECT * FROM featured_categories ORDER BY sort_order ASC");
      res.json(result.rows);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/admin/featured-categories", requireAdmin, async (req, res) => {
    try {
      const { wc_category_id, category_name, icon, sort_order, active, image_url } = req.body;
      const result = await pool.query(
        `INSERT INTO featured_categories (wc_category_id, category_name, icon, sort_order, active, image_url)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [wc_category_id, category_name || "", icon || "grid-outline", sort_order || 0, active !== false, image_url || ""]
      );
      res.json(result.rows[0]);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.put("/api/admin/featured-categories/:id", requireAdmin, async (req, res) => {
    try {
      const { wc_category_id, category_name, icon, sort_order, active, image_url } = req.body;
      const result = await pool.query(
        `UPDATE featured_categories SET wc_category_id=$1, category_name=$2, icon=$3, sort_order=$4, active=$5, image_url=$6 WHERE id=$7 RETURNING *`,
        [wc_category_id, category_name, icon, sort_order, active, image_url || "", req.params.id]
      );
      res.json(result.rows[0]);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.delete("/api/admin/featured-categories/:id", requireAdmin, async (req, res) => {
    try {
      await pool.query("DELETE FROM featured_categories WHERE id = $1", [req.params.id]);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/admin/faq", requireAdmin, async (_req, res) => {
    try {
      const result = await pool.query("SELECT * FROM faq_items ORDER BY sort_order ASC");
      res.json(result.rows);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/admin/faq", requireAdmin, async (req, res) => {
    try {
      const { question, answer, sort_order, active } = req.body;
      const result = await pool.query(
        `INSERT INTO faq_items (question, answer, sort_order, active) VALUES ($1, $2, $3, $4) RETURNING *`,
        [question, answer, sort_order || 0, active !== false]
      );
      res.json(result.rows[0]);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.put("/api/admin/faq/:id", requireAdmin, async (req, res) => {
    try {
      const { question, answer, sort_order, active } = req.body;
      const result = await pool.query(
        `UPDATE faq_items SET question=$1, answer=$2, sort_order=$3, active=$4 WHERE id=$5 RETURNING *`,
        [question, answer, sort_order, active, req.params.id]
      );
      res.json(result.rows[0]);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.delete("/api/admin/faq/:id", requireAdmin, async (req, res) => {
    try {
      await pool.query("DELETE FROM faq_items WHERE id = $1", [req.params.id]);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/admin/settings", requireAdmin, async (_req, res) => {
    try {
      const result = await pool.query("SELECT * FROM app_settings");
      const settings = {};
      result.rows.forEach((row) => {
        settings[row.key] = row.value;
      });
      res.json(settings);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.put("/api/admin/settings/:key", requireAdmin, async (req, res) => {
    try {
      const result = await pool.query(
        `INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2, NOW())
         ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = NOW() RETURNING *`,
        [req.params.key, JSON.stringify(req.body)]
      );
      res.json(result.rows[0]);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/admin/notifications", requireAdmin, async (_req, res) => {
    try {
      const result = await pool.query("SELECT * FROM push_notifications_log ORDER BY created_at DESC LIMIT 50");
      const tokenCount = await pool.query("SELECT COUNT(*) FROM push_tokens");
      res.json({ notifications: result.rows, subscriberCount: parseInt(tokenCount.rows[0].count) });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/admin/notifications/send", requireAdmin, async (req, res) => {
    try {
      const { title, body, data, category } = req.body;
      if (!title || !body) {
        return res.status(400).json({ error: "Titolo e messaggio sono obbligatori" });
      }
      const notifCategory = category || "all";
      const CATEGORY_PREF_MAP = {
        "orders": "ordersEnabled",
        "promotions": "promotionsEnabled",
        "news": "newsEnabled",
        "all": ""
      };
      const tokensResult = await pool.query("SELECT token, prefs FROM push_tokens");
      const prefKey = CATEGORY_PREF_MAP[notifCategory] || "";
      const eligibleTokens = tokensResult.rows.filter((r) => {
        if (!Expo2.isExpoPushToken(r.token)) return false;
        if (!prefKey) return true;
        const userPrefs = r.prefs || {};
        return userPrefs[prefKey] !== false;
      }).map((r) => r.token);
      const messages = eligibleTokens.map((token) => ({
        to: token,
        sound: "default",
        title,
        body,
        data: { ...data || {}, category: notifCategory }
      }));
      let sentCount = 0;
      const invalidTokens = [];
      const chunks = expo.chunkPushNotifications(messages);
      for (const chunk of chunks) {
        try {
          const tickets = await expo.sendPushNotificationsAsync(chunk);
          for (let i = 0; i < tickets.length; i++) {
            const ticket = tickets[i];
            if (ticket.status === "ok") {
              sentCount++;
            } else if (ticket.status === "error" && ticket.details?.error === "DeviceNotRegistered") {
              invalidTokens.push(chunk[i].to);
            }
          }
        } catch (e) {
          console.error("Push notification chunk error:", e);
        }
      }
      if (invalidTokens.length > 0) {
        await pool.query(
          `DELETE FROM push_tokens WHERE token = ANY($1)`,
          [invalidTokens]
        );
        console.log(`Cleaned ${invalidTokens.length} invalid push tokens`);
      }
      await pool.query(
        `INSERT INTO push_notifications_log (title, body, data, sent_count, category) VALUES ($1, $2, $3, $4, $5)`,
        [title, body, JSON.stringify(data || {}), sentCount, notifCategory]
      );
      res.json({ success: true, sent: sentCount, total: eligibleTokens.length, cleaned: invalidTokens.length });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  const DEFAULT_HOME_SECTIONS_CONFIG = [
    { key: "new", label: "Novit\xE0", visible: true },
    { key: "offers", label: "Offerte", visible: true },
    { key: "preorder", label: "Pre-ordini", visible: true },
    { key: "incoming", label: "In arrivo", visible: true },
    { key: "popular", label: "Pi\xF9 venduti", visible: true },
    { key: "recent", label: "Visti di recente", visible: true }
  ];
  app2.get("/api/app-config", async (_req, res) => {
    try {
      const [banners, settings, faq, featuredCats] = await Promise.all([
        pool.query("SELECT * FROM slider_banners WHERE active = true ORDER BY sort_order ASC"),
        pool.query("SELECT * FROM app_settings"),
        pool.query("SELECT * FROM faq_items WHERE active = true ORDER BY sort_order ASC"),
        pool.query("SELECT * FROM featured_categories WHERE active = true ORDER BY sort_order ASC")
      ]);
      const settingsMap = {};
      settings.rows.forEach((row) => {
        settingsMap[row.key] = row.value;
      });
      let homeSections = DEFAULT_HOME_SECTIONS_CONFIG;
      const hsRow = settings.rows.find((r) => r.key === "home_sections");
      if (hsRow) {
        try {
          const parsed = typeof hsRow.value === "string" ? JSON.parse(hsRow.value) : hsRow.value;
          if (Array.isArray(parsed) && parsed.length > 0) homeSections = parsed;
        } catch {
        }
      }
      res.json({
        banners: banners.rows,
        settings: settingsMap,
        faq: faq.rows,
        featured_categories: featuredCats.rows,
        home_sections: homeSections
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/push-token", async (req, res) => {
    try {
      const { token, platform, customer_id } = req.body;
      if (!token) return res.status(400).json({ error: "Token mancante" });
      await pool.query(
        `INSERT INTO push_tokens (token, platform, customer_id, updated_at) VALUES ($1, $2, $3, NOW())
         ON CONFLICT (token) DO UPDATE SET platform = $2, customer_id = $3, updated_at = NOW()`,
        [token, platform || null, customer_id || null]
      );
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/push-token/prefs", async (req, res) => {
    try {
      const { token, prefs } = req.body;
      if (!token) return res.status(400).json({ error: "Token mancante" });
      await pool.query(
        `UPDATE push_tokens SET prefs = $1, updated_at = NOW() WHERE token = $2`,
        [JSON.stringify(prefs), token]
      );
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/admin/hidden-categories", requireAdmin, async (_req, res) => {
    try {
      const result = await pool.query("SELECT value FROM app_settings WHERE key = 'hidden_categories'");
      let hidden = [];
      if (result.rows.length > 0) {
        const val = result.rows[0].value;
        try {
          hidden = Array.isArray(val) ? val : JSON.parse(val);
        } catch {
          hidden = [];
        }
      }
      res.json(Array.isArray(hidden) ? hidden : []);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.put("/api/admin/hidden-categories", requireAdmin, async (req, res) => {
    try {
      const { hidden_ids } = req.body;
      if (!Array.isArray(hidden_ids)) {
        return res.status(400).json({ error: "hidden_ids deve essere un array" });
      }
      const result = await pool.query(
        `INSERT INTO app_settings (key, value, updated_at) VALUES ('hidden_categories', $1, NOW())
         ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = NOW() RETURNING *`,
        [JSON.stringify(hidden_ids)]
      );
      res.json(result.rows[0]);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/admin/stats", requireAdmin, async (_req, res) => {
    try {
      const [tokenCount, notifCount, bannerCount, faqCount, wishlistCount] = await Promise.all([
        pool.query("SELECT COUNT(*) FROM push_tokens"),
        pool.query("SELECT COUNT(*) FROM push_notifications_log"),
        pool.query("SELECT COUNT(*) FROM slider_banners WHERE active = true"),
        pool.query("SELECT COUNT(*) FROM faq_items WHERE active = true"),
        pool.query("SELECT COUNT(*) FROM wishlist_items")
      ]);
      res.json({
        subscribers: parseInt(tokenCount.rows[0].count),
        notifications_sent: parseInt(notifCount.rows[0].count),
        active_banners: parseInt(bannerCount.rows[0].count),
        active_faq: parseInt(faqCount.rows[0].count),
        total_wishlist_items: parseInt(wishlistCount.rows[0].count)
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/admin/wishlist/stats", requireAdmin, async (_req, res) => {
    try {
      const [topProducts, totalItems, watchingOutOfStock, uniqueUsers] = await Promise.all([
        pool.query(
          `SELECT product_id, product_name, COUNT(*) as wishlist_count,
           SUM(CASE WHEN notify_back_in_stock = TRUE THEN 1 ELSE 0 END) as notify_count
           FROM wishlist_items GROUP BY product_id, product_name
           ORDER BY wishlist_count DESC LIMIT 50`
        ),
        pool.query("SELECT COUNT(*) FROM wishlist_items"),
        pool.query("SELECT COUNT(*) FROM wishlist_items WHERE notify_back_in_stock = TRUE"),
        pool.query("SELECT COUNT(DISTINCT customer_id) FROM wishlist_items")
      ]);
      res.json({
        top_products: topProducts.rows,
        total_items: parseInt(totalItems.rows[0].count),
        watching_out_of_stock: parseInt(watchingOutOfStock.rows[0].count),
        unique_users: parseInt(uniqueUsers.rows[0].count)
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/admin/wishlist/notify-product", requireAdmin, async (req, res) => {
    try {
      const { productId, title, body } = req.body;
      if (!productId || !title || !body) {
        return res.status(400).json({ error: "productId, title e body sono obbligatori" });
      }
      const wishlistUsers = await pool.query(
        `SELECT DISTINCT wi.customer_id FROM wishlist_items wi WHERE wi.product_id = $1`,
        [productId]
      );
      if (wishlistUsers.rows.length === 0) {
        return res.json({ success: true, sent: 0, total: 0 });
      }
      const customerIds = wishlistUsers.rows.map((r) => r.customer_id);
      const tokensResult = await pool.query(
        `SELECT token FROM push_tokens WHERE customer_id = ANY($1)`,
        [customerIds]
      );
      const validTokens = tokensResult.rows.map((r) => r.token).filter((t) => Expo2.isExpoPushToken(t));
      if (validTokens.length === 0) {
        return res.json({ success: true, sent: 0, total: 0 });
      }
      const messages = validTokens.map((token) => ({
        to: token,
        sound: "default",
        title,
        body,
        data: { type: "wishlist_notification", productId, screen: `/product/${productId}` }
      }));
      let sentCount = 0;
      const invalidTokens = [];
      const chunks = expo.chunkPushNotifications(messages);
      for (const chunk of chunks) {
        try {
          const tickets = await expo.sendPushNotificationsAsync(chunk);
          for (let i = 0; i < tickets.length; i++) {
            const ticket = tickets[i];
            if (ticket.status === "ok") {
              sentCount++;
            } else if (ticket.status === "error" && ticket.details?.error === "DeviceNotRegistered") {
              invalidTokens.push(chunk[i].to);
            }
          }
        } catch (e) {
          console.error("Wishlist push chunk error:", e);
        }
      }
      if (invalidTokens.length > 0) {
        await pool.query(`DELETE FROM push_tokens WHERE token = ANY($1)`, [invalidTokens]);
      }
      await pool.query(
        `INSERT INTO push_notifications_log (title, body, data, sent_count, category) VALUES ($1, $2, $3, $4, $5)`,
        [title, body, JSON.stringify({ type: "wishlist_targeted", productId }), sentCount, "wishlist"]
      );
      res.json({ success: true, sent: sentCount, total: validTokens.length, cleaned: invalidTokens.length });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  const DEFAULT_HOME_SECTIONS = [
    { key: "new", label: "Novit\xE0", visible: true },
    { key: "offers", label: "Offerte", visible: true },
    { key: "preorder", label: "Pre-ordini", visible: true },
    { key: "incoming", label: "In arrivo", visible: true },
    { key: "popular", label: "Pi\xF9 venduti", visible: true },
    { key: "recent", label: "Visti di recente", visible: true }
  ];
  async function getHomeSections() {
    try {
      const result = await pool.query("SELECT value FROM app_settings WHERE key = 'home_sections'");
      if (result.rows.length > 0) {
        const val = result.rows[0].value;
        const parsed = typeof val === "string" ? JSON.parse(val) : val;
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
    }
    return DEFAULT_HOME_SECTIONS;
  }
  app2.get("/api/admin/home-sections", requireAdmin, async (_req, res) => {
    try {
      res.json(await getHomeSections());
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.put("/api/admin/home-sections", requireAdmin, async (req, res) => {
    try {
      const sections = req.body;
      if (!Array.isArray(sections)) return res.status(400).json({ error: "Array richiesto" });
      await pool.query(
        `INSERT INTO app_settings (key, value, updated_at) VALUES ('home_sections', $1, NOW())
         ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = NOW()`,
        [JSON.stringify(sections)]
      );
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/admin/orders/:id/tracking", requireAdmin, async (req, res) => {
    try {
      const orderId = req.params.id;
      try {
        const { data } = await wcAdminFetch(`/orders/${orderId}/shipment-trackings`);
        return res.json(Array.isArray(data) ? data : []);
      } catch {
      }
      const { data: order } = await wcAdminFetch(`/orders/${orderId}`);
      const meta = (order.meta_data || []).find((m) => m.key === "_wc_shipment_tracking_items");
      const items = meta?.value || [];
      res.json(Array.isArray(items) ? items : []);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/admin/orders/:id/tracking", requireAdmin, async (req, res) => {
    try {
      const orderId = req.params.id;
      const { tracking_provider, tracking_number, date_shipped, custom_tracking_link } = req.body;
      if (!tracking_number) return res.status(400).json({ error: "tracking_number obbligatorio" });
      try {
        const result = await wcAdminPost(`/orders/${orderId}/shipment-trackings`, {
          tracking_provider: tracking_provider || "",
          tracking_number,
          date_shipped: date_shipped || (/* @__PURE__ */ new Date()).toISOString().split("T")[0],
          custom_tracking_link: custom_tracking_link || ""
        });
        return res.json(result);
      } catch {
      }
      const { data: order } = await wcAdminFetch(`/orders/${orderId}`);
      const existingMeta = order.meta_data || [];
      const trackingIdx = existingMeta.findIndex((m) => m.key === "_wc_shipment_tracking_items");
      const existing = trackingIdx >= 0 ? existingMeta[trackingIdx].value || [] : [];
      const newItem = {
        tracking_id: Date.now().toString(),
        tracking_provider: tracking_provider || "",
        tracking_number,
        tracking_link: custom_tracking_link || "",
        date_shipped: date_shipped || (/* @__PURE__ */ new Date()).toISOString().split("T")[0]
      };
      const updatedItems = [...Array.isArray(existing) ? existing : [], newItem];
      const updatedMeta = [...existingMeta];
      if (trackingIdx >= 0) {
        updatedMeta[trackingIdx] = { key: "_wc_shipment_tracking_items", value: updatedItems };
      } else {
        updatedMeta.push({ key: "_wc_shipment_tracking_items", value: updatedItems });
      }
      await wcAdminPut(`/orders/${orderId}`, { meta_data: updatedMeta });
      res.json(newItem);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.delete("/api/admin/orders/:id/tracking/:trackingId", requireAdmin, async (req, res) => {
    try {
      const { id: orderId, trackingId } = req.params;
      try {
        await wcAdminDelete(`/orders/${orderId}/shipment-trackings/${trackingId}`);
        return res.json({ success: true });
      } catch {
      }
      const { data: order } = await wcAdminFetch(`/orders/${orderId}`);
      const existingMeta = order.meta_data || [];
      const trackingIdx = existingMeta.findIndex((m) => m.key === "_wc_shipment_tracking_items");
      if (trackingIdx >= 0) {
        const existing = existingMeta[trackingIdx].value || [];
        const updated = existing.filter((t) => String(t.tracking_id) !== String(trackingId));
        const updatedMeta = [...existingMeta];
        updatedMeta[trackingIdx] = { key: "_wc_shipment_tracking_items", value: updated };
        await wcAdminPut(`/orders/${orderId}`, { meta_data: updatedMeta });
      }
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/admin/tickets/stats", requireAdmin, async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT
          COUNT(*) FILTER (WHERE status = 'open') AS open_count,
          COUNT(*) FILTER (WHERE status = 'in_progress') AS in_progress_count,
          COUNT(*) FILTER (WHERE status = 'waiting_for_customer') AS waiting_count,
          COUNT(*) FILTER (WHERE status = 'closed') AS closed_count,
          COUNT(*) AS total_count,
          COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days') AS this_week
        FROM support_tickets
      `);
      res.json(result.rows[0]);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/admin/tickets", requireAdmin, async (req, res) => {
    try {
      const { status } = req.query;
      let query = `
        SELECT t.*,
          (SELECT COUNT(*) FROM ticket_messages WHERE ticket_id = t.id) AS message_count,
          (SELECT created_at FROM ticket_messages WHERE ticket_id = t.id ORDER BY created_at DESC LIMIT 1) AS last_message_at,
          (SELECT sender_type FROM ticket_messages WHERE ticket_id = t.id ORDER BY created_at DESC LIMIT 1) AS last_sender_type
        FROM support_tickets t
      `;
      const params = [];
      if (status && status !== "all") {
        query += ` WHERE t.status = $1`;
        params.push(status);
      }
      query += ` ORDER BY t.updated_at DESC`;
      const result = await pool.query(query, params);
      res.json(result.rows);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/admin/tickets/:id", requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const ticketResult = await pool.query(`SELECT * FROM support_tickets WHERE id = $1`, [id]);
      if (ticketResult.rows.length === 0) {
        return res.status(404).json({ error: "Ticket non trovato" });
      }
      const messagesResult = await pool.query(
        `SELECT * FROM ticket_messages WHERE ticket_id = $1 ORDER BY created_at ASC`,
        [id]
      );
      res.json({ ...ticketResult.rows[0], messages: messagesResult.rows });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.put("/api/admin/tickets/:id/status", requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const { status } = req.body;
      const validStatuses = ["open", "in_progress", "waiting_for_customer", "closed"];
      if (!validStatuses.includes(status)) {
        return res.status(400).json({ error: "Stato non valido" });
      }
      const ticketResult = await pool.query(`SELECT * FROM support_tickets WHERE id = $1`, [id]);
      if (ticketResult.rows.length === 0) {
        return res.status(404).json({ error: "Ticket non trovato" });
      }
      const ticket = ticketResult.rows[0];
      await pool.query(
        `UPDATE support_tickets SET status = $1, updated_at = NOW() WHERE id = $2`,
        [status, id]
      );
      if (ticket.customer_id && (status === "closed" || status === "open")) {
        try {
          const tokensResult = await pool.query(
            `SELECT token FROM push_tokens WHERE customer_id = $1`,
            [ticket.customer_id]
          );
          const validTokens = tokensResult.rows.map((r) => r.token).filter((t) => expo.isExpoPushToken(t));
          if (validTokens.length > 0) {
            const notifTitle = status === "closed" ? "Ticket risolto \u2713" : "Ticket riaperto";
            const notifBody = status === "closed" ? `Il tuo ticket "${ticket.subject}" \xE8 stato chiuso dal nostro team` : `Il tuo ticket "${ticket.subject}" \xE8 stato riaperto`;
            const messages = validTokens.map((token) => ({
              to: token,
              sound: "default",
              title: notifTitle,
              body: notifBody,
              data: { type: "ticket_status", ticketId: String(id) }
            }));
            const chunks = expo.chunkPushNotifications(messages);
            for (const chunk of chunks) {
              await expo.sendPushNotificationsAsync(chunk).catch(() => {
              });
            }
          }
        } catch {
        }
      }
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/admin/tickets/:id/messages", requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const { message, new_status } = req.body;
      if (!message) {
        return res.status(400).json({ error: "Messaggio obbligatorio" });
      }
      const ticketResult = await pool.query(`SELECT * FROM support_tickets WHERE id = $1`, [id]);
      if (ticketResult.rows.length === 0) {
        return res.status(404).json({ error: "Ticket non trovato" });
      }
      const ticket = ticketResult.rows[0];
      const msgResult = await pool.query(
        `INSERT INTO ticket_messages (ticket_id, sender_type, sender_name, message)
         VALUES ($1, 'admin', 'HDGaming Support', $2) RETURNING *`,
        [id, message.trim()]
      );
      const validReplyStatuses = ["open", "in_progress", "waiting_for_customer", "closed"];
      const nextStatus = validReplyStatuses.includes(new_status) ? new_status : "in_progress";
      await pool.query(
        `UPDATE support_tickets SET status = $1, updated_at = NOW() WHERE id = $2`,
        [nextStatus, id]
      );
      if (ticket.customer_id) {
        try {
          const tokensResult = await pool.query(
            `SELECT token FROM push_tokens WHERE customer_id = $1`,
            [ticket.customer_id]
          );
          const validTokens = tokensResult.rows.map((r) => r.token).filter((t) => expo.isExpoPushToken(t));
          if (validTokens.length > 0) {
            const messages = validTokens.map((token) => ({
              to: token,
              sound: "default",
              title: "Risposta al tuo ticket",
              body: `Il tuo ticket "${ticket.subject}" ha una nuova risposta`,
              data: { type: "ticket_reply", ticketId: id, screen: `/ticket/${id}` }
            }));
            const chunks = expo.chunkPushNotifications(messages);
            for (const chunk of chunks) {
              await expo.sendPushNotificationsAsync(chunk).catch(() => {
              });
            }
          }
        } catch {
        }
      }
      res.json({ success: true, message: msgResult.rows[0] });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/admin/loyalty/settings", requireAdmin, async (_req, res) => {
    try {
      const result = await pool.query(`SELECT * FROM loyalty_settings ORDER BY id LIMIT 1`);
      res.json(result.rows[0] || {});
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.put("/api/admin/loyalty/settings", requireAdmin, async (req, res) => {
    try {
      const {
        points_per_euro,
        euro_per_point,
        min_points_redeem,
        max_cashback_per_order,
        program_active,
        eligible_payment_methods,
        require_subscription,
        welcome_bonus,
        silver_threshold,
        gold_threshold,
        platinum_threshold
      } = req.body;
      const ppe = parseFloat(points_per_euro);
      const epp = parseFloat(euro_per_point);
      const minR = parseInt(min_points_redeem);
      const maxC = parseFloat(max_cashback_per_order);
      const wb = parseInt(welcome_bonus ?? 100);
      const st = parseInt(silver_threshold ?? 500);
      const gt = parseInt(gold_threshold ?? 2e3);
      const pt = parseInt(platinum_threshold ?? 5e3);
      if (isNaN(ppe) || ppe <= 0) return res.status(400).json({ error: "points_per_euro deve essere positivo" });
      if (isNaN(epp) || epp <= 0) return res.status(400).json({ error: "euro_per_point deve essere positivo" });
      if (isNaN(minR) || minR < 0) return res.status(400).json({ error: "min_points_redeem deve essere >= 0" });
      if (isNaN(maxC) || maxC <= 0) return res.status(400).json({ error: "max_cashback_per_order deve essere positivo" });
      let eligibleMethods = eligible_payment_methods;
      if (!Array.isArray(eligibleMethods) || eligibleMethods.length === 0) {
        eligibleMethods = ["stripe"];
      }
      const result = await pool.query(`
        UPDATE loyalty_settings SET
          points_per_euro = $1, euro_per_point = $2,
          min_points_redeem = $3, max_cashback_per_order = $4, program_active = $5,
          eligible_payment_methods = $6, require_subscription = $7,
          welcome_bonus = $8, silver_threshold = $9, gold_threshold = $10, platinum_threshold = $11,
          updated_at = NOW()
        WHERE id = (SELECT id FROM loyalty_settings ORDER BY id LIMIT 1)
        RETURNING *
      `, [
        ppe,
        epp,
        minR,
        maxC,
        program_active === true || program_active === "true",
        JSON.stringify(eligibleMethods),
        require_subscription === true || require_subscription === "true",
        isNaN(wb) ? 100 : wb,
        isNaN(st) ? 500 : st,
        isNaN(gt) ? 2e3 : gt,
        isNaN(pt) ? 5e3 : pt
      ]);
      res.json(result.rows[0]);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/admin/ai/settings", requireAdmin, async (_req, res) => {
    try {
      const [settingsRes, faqRes, shippingRes, loyaltyRes] = await Promise.all([
        pool.query(`SELECT * FROM ai_settings ORDER BY id LIMIT 1`),
        pool.query(`SELECT question, answer FROM faq_items WHERE active = true ORDER BY sort_order ASC`),
        pool.query(`SELECT value FROM app_settings WHERE key = 'free_shipping_threshold'`),
        pool.query(`SELECT program_active, points_per_euro FROM loyalty_settings ORDER BY id LIMIT 1`)
      ]);
      const settings = settingsRes.rows[0] || {};
      const faq = faqRes.rows;
      let shippingThreshold = 39.99;
      if (shippingRes.rows.length > 0) {
        const val = shippingRes.rows[0].value;
        shippingThreshold = typeof val === "object" && val.value ? parseFloat(val.value) : parseFloat(val);
      }
      let loyaltyActive = true;
      let pointsPerEuro = 1;
      if (loyaltyRes.rows.length > 0) {
        loyaltyActive = loyaltyRes.rows[0].program_active !== false;
        pointsPerEuro = parseFloat(loyaltyRes.rows[0].points_per_euro) || 1;
      }
      res.json({
        ...settings,
        knowledge_base_preview: {
          faq_count: faq.length,
          faq_items: faq.slice(0, 5),
          shipping_threshold: shippingThreshold,
          loyalty_active: loyaltyActive,
          points_per_euro: pointsPerEuro,
          primary_model: "gemini-2.5-flash",
          fallback_model: "groq/llama-3.1-8b-instant",
          active_policies: {
            shipping: (settings.policy_shipping || "").substring(0, 150),
            returns: (settings.policy_returns || "").substring(0, 150),
            payments: (settings.policy_payments || "").substring(0, 150),
            warranty: (settings.policy_warranty || "").substring(0, 150)
          }
        }
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.put("/api/admin/ai/settings", requireAdmin, async (req, res) => {
    try {
      const {
        auto_reply_enabled,
        system_prompt_extra,
        policy_shipping,
        policy_returns,
        policy_payments,
        policy_warranty,
        max_retry_attempts
      } = req.body;
      const retries = parseInt(max_retry_attempts ?? 4);
      if (!Number.isFinite(retries) || retries < 1 || retries > 10) {
        return res.status(400).json({ error: "max_retry_attempts deve essere un numero intero tra 1 e 10" });
      }
      const autoReply = auto_reply_enabled === true || auto_reply_enabled === "true" || auto_reply_enabled === 1;
      if (typeof autoReply !== "boolean") {
        return res.status(400).json({ error: "auto_reply_enabled deve essere un valore booleano" });
      }
      const MAX_POLICY_LEN = 5e3;
      const MAX_PROMPT_LEN = 2e3;
      const sanitizeText = (val, maxLen) => String(val || "").trim().slice(0, maxLen);
      const result = await pool.query(`
        UPDATE ai_settings SET
          auto_reply_enabled = $1,
          system_prompt_extra = $2,
          policy_shipping = $3,
          policy_returns = $4,
          policy_payments = $5,
          policy_warranty = $6,
          max_retry_attempts = $7,
          updated_at = NOW()
        WHERE id = (SELECT id FROM ai_settings ORDER BY id LIMIT 1)
        RETURNING *
      `, [
        autoReply,
        sanitizeText(system_prompt_extra, MAX_PROMPT_LEN),
        sanitizeText(policy_shipping, MAX_POLICY_LEN),
        sanitizeText(policy_returns, MAX_POLICY_LEN),
        sanitizeText(policy_payments, MAX_POLICY_LEN),
        sanitizeText(policy_warranty, MAX_POLICY_LEN),
        retries
      ]);
      res.json(result.rows[0]);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/admin/loyalty/stats", requireAdmin, async (_req, res) => {
    try {
      const totalPoints = await pool.query(`
        SELECT COALESCE(SUM(points), 0) AS total FROM loyalty_points WHERE type = 'earn' AND status != 'cancelled'
      `);
      const redeemedPoints = await pool.query(`
        SELECT COALESCE(SUM(ABS(points)), 0) AS total FROM loyalty_points WHERE type = 'redeem' AND status != 'cancelled'
      `);
      const customersWithPoints = await pool.query(`
        SELECT COUNT(DISTINCT customer_id) AS total FROM loyalty_points WHERE status != 'cancelled'
      `);
      const activeRedemptions = await pool.query(`
        SELECT COUNT(*) AS total FROM loyalty_redemptions WHERE used = false AND expires_at > NOW()
      `);
      const topCustomers = await pool.query(`
        SELECT customer_id,
          SUM(CASE WHEN status = 'confirmed' AND points > 0 THEN points ELSE 0 END) -
          SUM(CASE WHEN status = 'confirmed' AND points < 0 THEN ABS(points) ELSE 0 END) AS balance,
          SUM(CASE WHEN type = 'earn' AND status != 'cancelled' THEN points ELSE 0 END) AS total_earned
        FROM loyalty_points
        WHERE status != 'cancelled'
        GROUP BY customer_id
        ORDER BY total_earned DESC
        LIMIT 10
      `);
      res.json({
        total_points_issued: parseInt(totalPoints.rows[0].total),
        total_points_redeemed: parseInt(redeemedPoints.rows[0].total),
        customers_with_points: parseInt(customersWithPoints.rows[0].total),
        active_redemption_codes: parseInt(activeRedemptions.rows[0].total),
        top_customers: topCustomers.rows
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/admin/loyalty/customers", requireAdmin, async (req, res) => {
    try {
      const limit = Math.min(parseInt(req.query.limit) || 50, 200);
      const offset = parseInt(req.query.offset) || 0;
      const result = await pool.query(`
        SELECT
          lp.customer_id,
          SUM(CASE WHEN lp.status = 'confirmed' AND lp.points > 0 THEN lp.points ELSE 0 END) -
          SUM(CASE WHEN lp.status = 'confirmed' AND lp.points < 0 THEN ABS(lp.points) ELSE 0 END) AS balance,
          SUM(CASE WHEN lp.type = 'earn' AND lp.status != 'cancelled' THEN lp.points ELSE 0 END) AS total_earned,
          MAX(lp.created_at) AS last_activity
        FROM loyalty_points lp
        WHERE lp.status != 'cancelled'
        GROUP BY lp.customer_id
        ORDER BY total_earned DESC
        LIMIT $1 OFFSET $2
      `, [limit, offset]);
      const customers = result.rows.map((r) => ({
        ...r,
        balance: Math.max(0, parseInt(r.balance)),
        total_earned: parseInt(r.total_earned)
      }));
      res.json(customers);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/admin/customers/lookup", requireAdmin, async (req, res) => {
    try {
      const email = (req.query.email || "").trim().toLowerCase();
      if (!email) return res.status(400).json({ error: "email richiesta" });
      const local = await pool.query(
        `SELECT customer_id, email FROM customer_passwords WHERE LOWER(email) = $1 LIMIT 1`,
        [email]
      );
      if (local.rows.length > 0) {
        const customerId = local.rows[0].customer_id;
        try {
          const { data: wc } = await wcAdminFetch(`/customers/${customerId}`);
          return res.json({
            customer_id: customerId,
            email: wc.email || local.rows[0].email,
            first_name: wc.first_name || "",
            last_name: wc.last_name || "",
            source: "local"
          });
        } catch {
          return res.json({
            customer_id: customerId,
            email: local.rows[0].email,
            first_name: "",
            last_name: "",
            source: "local"
          });
        }
      }
      try {
        const { data: results } = await wcAdminFetch(`/customers?email=${encodeURIComponent(email)}&per_page=1`);
        if (Array.isArray(results) && results.length > 0) {
          const wc = results[0];
          return res.json({
            customer_id: wc.id,
            email: wc.email,
            first_name: wc.first_name || "",
            last_name: wc.last_name || "",
            source: "woocommerce"
          });
        }
      } catch {
      }
      return res.status(404).json({ error: "Cliente non trovato con questa email" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/admin/loyalty/adjust", requireAdmin, async (req, res) => {
    try {
      const { customer_id, email, points, note, order_id } = req.body;
      let customerId = customer_id ? parseInt(customer_id) : null;
      const pointsVal = parseInt(points);
      const orderId = order_id ? parseInt(order_id) : null;
      if (!customerId && email) {
        const emailTrimmed = email.trim().toLowerCase();
        const local = await pool.query(
          `SELECT customer_id FROM customer_passwords WHERE LOWER(email) = $1 LIMIT 1`,
          [emailTrimmed]
        );
        if (local.rows.length > 0) {
          customerId = local.rows[0].customer_id;
        } else {
          try {
            const { data: results } = await wcAdminFetch(`/customers?email=${encodeURIComponent(emailTrimmed)}&per_page=1`);
            if (Array.isArray(results) && results.length > 0) {
              customerId = results[0].id;
            }
          } catch {
          }
        }
        if (!customerId) return res.status(404).json({ error: "Cliente non trovato con questa email" });
      }
      if (!customerId || isNaN(customerId)) return res.status(400).json({ error: "customer_id o email richiesti" });
      if (!pointsVal || isNaN(pointsVal)) return res.status(400).json({ error: "points richiesto (positivo per aggiunta, negativo per sottrazione)" });
      if (!note || note.trim().length < 3) return res.status(400).json({ error: "Nota obbligatoria (min. 3 caratteri)" });
      const result = await pool.query(`
        INSERT INTO loyalty_points (customer_id, order_id, type, points, description, status)
        VALUES ($1, $2, 'manual', $3, $4, 'confirmed')
        RETURNING *
      `, [customerId, orderId, pointsVal, `[Admin] ${note.trim()}`]);
      res.json({ success: true, transaction: result.rows[0] });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/admin/loyalty/transactions", requireAdmin, async (req, res) => {
    try {
      const limit = Math.min(parseInt(req.query.limit) || 50, 200);
      const offset = parseInt(req.query.offset) || 0;
      const statusFilter = req.query.status;
      const customerFilter = req.query.customer_id ? parseInt(req.query.customer_id) : null;
      let where = "WHERE 1=1";
      const params = [];
      if (statusFilter) {
        params.push(statusFilter);
        where += ` AND status = $${params.length}`;
      }
      if (customerFilter) {
        params.push(customerFilter);
        where += ` AND customer_id = $${params.length}`;
      }
      params.push(limit);
      params.push(offset);
      const result = await pool.query(
        `SELECT id, customer_id, order_id, type, points, description, status, created_at
         FROM loyalty_points ${where}
         ORDER BY created_at DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params
      );
      const total = await pool.query(
        `SELECT COUNT(*) AS cnt FROM loyalty_points ${where}`,
        params.slice(0, params.length - 2)
      );
      res.json({ transactions: result.rows, total: parseInt(total.rows[0].cnt) });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/admin/loyalty/transactions/:id/confirm", requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const result = await pool.query(
        `UPDATE loyalty_points SET status = 'confirmed' WHERE id = $1 AND status = 'pending' RETURNING *`,
        [id]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: "Transazione non trovata o gi\xE0 confermata" });
      res.json({ success: true, transaction: result.rows[0] });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/admin/loyalty/transactions/:id/cancel", requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const result = await pool.query(
        `UPDATE loyalty_points SET status = 'cancelled' WHERE id = $1 AND status != 'cancelled' RETURNING *`,
        [id]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: "Transazione non trovata o gi\xE0 annullata" });
      res.json({ success: true, transaction: result.rows[0] });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.get("/api/admin/loyalty/cards", requireAdmin, async (req, res) => {
    try {
      const limit = Math.min(parseInt(req.query.limit) || 50, 200);
      const offset = parseInt(req.query.offset) || 0;
      const search = (req.query.search || "").trim();
      let whereClause = "";
      const params = [];
      let paramIndex = 1;
      if (search) {
        const cleaned = search.toUpperCase().replace(/[^A-Z0-9]/g, "");
        const isNumeric = /^\d+$/.test(search);
        if (isNumeric) {
          whereClause = `WHERE (lc.customer_id = $${paramIndex} OR UPPER(lc.card_number) LIKE $${paramIndex + 1})`;
          params.push(parseInt(search), `%${cleaned}%`);
          paramIndex += 2;
        } else {
          whereClause = `WHERE UPPER(lc.card_number) LIKE $${paramIndex}`;
          params.push(`%${cleaned}%`);
          paramIndex++;
        }
      }
      params.push(limit, offset);
      const result = await pool.query(`
        SELECT lc.id, lc.customer_id, lc.card_number, lc.subscribed_at, lc.active,
               COALESCE(
                 (SELECT SUM(CASE WHEN status = 'confirmed' AND points > 0 THEN points ELSE 0 END) -
                         SUM(CASE WHEN status = 'confirmed' AND points < 0 THEN ABS(points) ELSE 0 END)
                  FROM loyalty_points WHERE customer_id = lc.customer_id AND status != 'cancelled'), 0
               ) AS balance
        FROM loyalty_cards lc
        ${whereClause}
        ORDER BY lc.subscribed_at DESC
        LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
      `, params);
      const cards = result.rows.map((r) => ({
        ...r,
        card_number_display: r.card_number.startsWith("HD") ? `HD-${r.card_number.slice(2)}` : r.card_number,
        balance: Math.max(0, parseInt(r.balance || 0))
      }));
      res.json(cards);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
  app2.post("/api/admin/loyalty/cards/:customerId/toggle", requireAdmin, async (req, res) => {
    try {
      const customerId = parseInt(req.params.customerId);
      const result = await pool.query(
        `UPDATE loyalty_cards SET active = NOT active WHERE customer_id = $1 RETURNING *`,
        [customerId]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: "Carta non trovata" });
      res.json({ success: true, card: result.rows[0] });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
}

// server/index.ts
import * as fs from "fs";
import * as path from "path";
var app = express();
var log = console.log;
function setupCors(app2) {
  app2.use((req, res, next) => {
    const origins = /* @__PURE__ */ new Set();
    if (process.env.REPLIT_DEV_DOMAIN) {
      origins.add(`https://${process.env.REPLIT_DEV_DOMAIN}`);
    }
    if (process.env.REPLIT_DOMAINS) {
      process.env.REPLIT_DOMAINS.split(",").forEach((d) => {
        origins.add(`https://${d.trim()}`);
      });
    }
    const origin = req.header("origin");
    const isLocalhost = origin?.startsWith("http://localhost:") || origin?.startsWith("http://127.0.0.1:");
    if (origin && (origins.has(origin) || isLocalhost)) {
      res.header("Access-Control-Allow-Origin", origin);
      res.header(
        "Access-Control-Allow-Methods",
        "GET, POST, PUT, DELETE, OPTIONS"
      );
      res.header("Access-Control-Allow-Headers", "Content-Type");
      res.header("Access-Control-Allow-Credentials", "true");
    }
    if (req.method === "OPTIONS") {
      return res.sendStatus(200);
    }
    next();
  });
}
function setupBodyParsing(app2) {
  app2.use(
    express.json({
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      }
    })
  );
  app2.use(express.urlencoded({ extended: false }));
}
function setupRequestLogging(app2) {
  app2.use((req, res, next) => {
    const start = Date.now();
    const path2 = req.path;
    let capturedJsonResponse = void 0;
    const originalResJson = res.json;
    res.json = function(bodyJson, ...args) {
      capturedJsonResponse = bodyJson;
      return originalResJson.apply(res, [bodyJson, ...args]);
    };
    res.on("finish", () => {
      if (!path2.startsWith("/api")) return;
      const duration = Date.now() - start;
      let logLine = `${req.method} ${path2} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }
      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "\u2026";
      }
      log(logLine);
    });
    next();
  });
}
function getAppName() {
  try {
    const appJsonPath = path.resolve(process.cwd(), "app.json");
    const appJsonContent = fs.readFileSync(appJsonPath, "utf-8");
    const appJson = JSON.parse(appJsonContent);
    return appJson.expo?.name || "App Landing Page";
  } catch {
    return "App Landing Page";
  }
}
function serveExpoManifest(platform, res) {
  const manifestPath = path.resolve(
    process.cwd(),
    "static-build",
    platform,
    "manifest.json"
  );
  if (!fs.existsSync(manifestPath)) {
    return res.status(404).json({ error: `Manifest not found for platform: ${platform}` });
  }
  res.setHeader("expo-protocol-version", "1");
  res.setHeader("expo-sfv-version", "0");
  res.setHeader("content-type", "application/json");
  const manifest = fs.readFileSync(manifestPath, "utf-8");
  res.send(manifest);
}
function serveLandingPage({
  req,
  res,
  landingPageTemplate,
  appName
}) {
  const forwardedProto = req.header("x-forwarded-proto");
  const protocol = forwardedProto || req.protocol || "https";
  const forwardedHost = req.header("x-forwarded-host");
  const host = forwardedHost || req.get("host");
  const baseUrl = `${protocol}://${host}`;
  const expsUrl = `${host}`;
  log(`baseUrl`, baseUrl);
  log(`expsUrl`, expsUrl);
  const html = landingPageTemplate.replace(/BASE_URL_PLACEHOLDER/g, baseUrl).replace(/EXPS_URL_PLACEHOLDER/g, expsUrl).replace(/APP_NAME_PLACEHOLDER/g, appName);
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.status(200).send(html);
}
function configureExpoAndLanding(app2) {
  const templatePath = path.resolve(
    process.cwd(),
    "server",
    "templates",
    "landing-page.html"
  );
  const landingPageTemplate = fs.readFileSync(templatePath, "utf-8");
  const appName = getAppName();
  log("Serving static Expo files with dynamic manifest routing");
  app2.use((req, res, next) => {
    if (req.path.startsWith("/api")) {
      return next();
    }
    if (req.path.startsWith("/admin")) {
      return next();
    }
    if (req.path !== "/" && req.path !== "/manifest") {
      return next();
    }
    const platform = req.header("expo-platform");
    if (platform && (platform === "ios" || platform === "android")) {
      return serveExpoManifest(platform, res);
    }
    if (req.path === "/") {
      return serveLandingPage({
        req,
        res,
        landingPageTemplate,
        appName
      });
    }
    next();
  });
  const adminTemplatePath = path.resolve(process.cwd(), "server", "templates", "admin.html");
  const adminHtml = fs.readFileSync(adminTemplatePath, "utf-8");
  app2.get("/admin", (_req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.status(200).send(adminHtml);
  });
  app2.use("/assets", express.static(path.resolve(process.cwd(), "assets")));
  app2.use(express.static(path.resolve(process.cwd(), "static-build")));
  log("Expo routing: Checking expo-platform header on / and /manifest");
}
function setupErrorHandler(app2) {
  app2.use((err, _req, res, next) => {
    const error = err;
    const status = error.status || error.statusCode || 500;
    const message = error.message || "Internal Server Error";
    console.error("Internal Server Error:", err);
    if (res.headersSent) {
      return next(err);
    }
    return res.status(status).json({ message });
  });
}
(async () => {
  await initDatabase();
  setupCors(app);
  setupBodyParsing(app);
  setupRequestLogging(app);
  configureExpoAndLanding(app);
  registerAdminRoutes(app);
  const server = await registerRoutes(app);
  setupErrorHandler(app);
  const port = parseInt(process.env.PORT || "5000", 10);
  server.listen(
    {
      port,
      host: "0.0.0.0",
      reusePort: true
    },
    () => {
      log(`express server serving on port ${port}`);
    }
  );
})();
