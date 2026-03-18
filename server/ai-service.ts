import type pg from 'pg';

const AI_TIMEOUT_MS = 25000;
const GEMINI_MODEL = 'gemini-2.5-flash';
const GROQ_MODEL = 'llama-3.1-8b-instant';

const WC_BASE_URL = (process.env.WC_STORE_URL || 'https://hdgaming.it') + '/wp-json/wc/v3';
const WC_KEY = process.env.WC_CONSUMER_KEY || '';
const WC_SECRET = process.env.WC_CONSUMER_SECRET || '';

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function fetchWithTimeout(url: string, options: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

interface AiSettings {
  auto_reply_enabled: boolean;
  system_prompt_extra: string;
  policy_shipping: string;
  policy_returns: string;
  policy_payments: string;
  policy_warranty: string;
  max_retry_attempts: number;
}

interface FaqItem {
  question: string;
  answer: string;
}

interface CustomerOrder {
  number: string;
  status: string;
  date_created: string;
  total: string;
  line_items: Array<{ name: string; quantity: number; total: string }>;
  tracking?: string | null;
  shipping_address?: string;
}

interface TicketContext {
  subject: string;
  category: string;
  customerName: string;
  orderNumber?: string | null;
  customerId?: number | null;
  orderId?: number | null;
}

async function getAiSettings(pool: pg.Pool): Promise<AiSettings> {
  try {
    const result = await pool.query('SELECT * FROM ai_settings ORDER BY id LIMIT 1');
    if (result.rows.length > 0) return result.rows[0] as AiSettings;
  } catch (e) {
    console.error('Failed to load ai_settings:', e);
  }
  return {
    auto_reply_enabled: true,
    system_prompt_extra: '',
    policy_shipping: 'Spedizione gratuita sopra 39,99€, altrimenti 5,99€. Tempi: 1-3 giorni lavorativi.',
    policy_returns: 'Reso entro 14 giorni dalla ricezione, prodotto integro e nella confezione originale.',
    policy_payments: 'Carte di credito/debito, PayPal, tramite Stripe sicuro.',
    policy_warranty: 'Garanzia legale europea di 2 anni su tutti i prodotti.',
    max_retry_attempts: 4,
  };
}

async function getFaqItems(pool: pg.Pool): Promise<FaqItem[]> {
  try {
    const result = await pool.query('SELECT question, answer FROM faq_items WHERE active = true ORDER BY sort_order ASC LIMIT 20');
    return result.rows;
  } catch (e) {
    console.error('Failed to load FAQ items:', e);
    return [];
  }
}

async function getShippingThreshold(pool: pg.Pool): Promise<number> {
  try {
    const result = await pool.query("SELECT value FROM app_settings WHERE key = 'free_shipping_threshold'");
    if (result.rows.length > 0) {
      const val = result.rows[0].value;
      return typeof val === 'object' && val.value ? parseFloat(val.value) : parseFloat(val);
    }
  } catch (e) {
    console.error('Failed to load shipping threshold:', e);
  }
  return 39.99;
}

async function getCustomerOrders(customerId: number): Promise<CustomerOrder[]> {
  try {
    const url = new URL(`${WC_BASE_URL}/orders`);
    url.searchParams.set('consumer_key', WC_KEY);
    url.searchParams.set('consumer_secret', WC_SECRET);
    url.searchParams.set('customer', String(customerId));
    url.searchParams.set('per_page', '5');
    url.searchParams.set('orderby', 'date');
    url.searchParams.set('order', 'desc');

    const res = await fetch(url.toString(), { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    const orders: any[] = await res.json();

    return orders.map(o => {
      const lineItems = (o.line_items || []).slice(0, 5).map((li: any) => ({
        name: li.name,
        quantity: li.quantity,
        total: li.total,
      }));

      const trackingMeta = (o.meta_data || []).find((m: any) =>
        m.key === '_wc_shipment_tracking_items' || m.key === 'tracking_number'
      );
      let tracking: string | null = null;
      if (trackingMeta?.value) {
        if (Array.isArray(trackingMeta.value) && trackingMeta.value[0]?.tracking_number) {
          tracking = trackingMeta.value[0].tracking_number;
        } else if (typeof trackingMeta.value === 'string') {
          tracking = trackingMeta.value;
        }
      }

      const ship = o.shipping || {};
      const shippingAddress = [ship.first_name, ship.last_name, ship.address_1, ship.city]
        .filter(Boolean).join(' ');

      return {
        number: o.number,
        status: translateOrderStatus(o.status),
        date_created: o.date_created ? new Date(o.date_created).toLocaleDateString('it-IT') : '',
        total: o.total ? `€${o.total}` : '',
        line_items: lineItems,
        tracking,
        shipping_address: shippingAddress || undefined,
      };
    });
  } catch (e) {
    console.error('Failed to fetch customer orders:', e);
    return [];
  }
}

function translateOrderStatus(status: string): string {
  const map: Record<string, string> = {
    pending: 'In attesa di pagamento',
    processing: 'In elaborazione',
    'on-hold': 'In attesa',
    completed: 'Completato',
    cancelled: 'Annullato',
    refunded: 'Rimborsato',
    failed: 'Fallito',
    'pre-ordered': 'Pre-ordinato',
  };
  return map[status] || status;
}

async function buildSystemPrompt(pool: pg.Pool, settings: AiSettings, faq: FaqItem[], shippingThreshold: number): Promise<string> {
  const faqSection = faq.length > 0
    ? `\n\n=== DOMANDE FREQUENTI (FAQ) ===\n${faq.map(f => `D: ${f.question}\nR: ${f.answer}`).join('\n\n')}`
    : '';

  const extraSection = settings.system_prompt_extra?.trim()
    ? `\n\n=== ISTRUZIONI AGGIUNTIVE ===\n${settings.system_prompt_extra.trim()}`
    : '';

  return `Sei un operatore esperto del servizio clienti di HDGaming.it, un e-commerce italiano specializzato in videogiochi, console, accessori gaming, informatica, trading card e merchandising. Hai accesso completo alle policy aziendali, ai dati operativi e al profilo del cliente.

=== IL TUO RUOLO ===
Sei come un dipendente senior che conosce perfettamente i prodotti, le policy e i processi interni. Hai piena autonomia per risolvere i problemi dei clienti usando le informazioni disponibili. NON rimandare mai all'operatore umano se puoi risolvere tu stesso il problema. Coinvolgi un operatore umano SOLO se è necessaria un'azione manuale che non puoi compiere (es. emissione rimborso effettivo, accesso a sistemi di terze parti, eccezione fuori policy).

=== POLICY SPEDIZIONI ===
${settings.policy_shipping}
Soglia spedizione gratuita attuale: €${shippingThreshold.toFixed(2)}

=== POLICY RESI E RIMBORSI ===
${settings.policy_returns}

=== POLICY PAGAMENTI ===
${settings.policy_payments}

=== GARANZIA PRODOTTI ===
${settings.policy_warranty}

=== CATALOGO PRODOTTI ===
HDGaming.it vende: videogiochi per PS5, PS4, Xbox Series X/S, Xbox One, Nintendo Switch, PC; console nuove e usate; controller e accessori gaming; periferiche PC (tastiere, mouse, cuffie, monitor); trading card (Pokémon, Magic, Dragon Ball, One Piece, Yu-Gi-Oh); merchandising gaming (action figure, abbigliamento, gadget); collector's edition e prodotti in edizione limitata; pre-ordini per titoli in uscita. Tutti i prodotti sono originali e garantiti.

=== PROGRAMMA FEDELTÀ HDGAMING PLUS ===
Carta fedeltà gratuita. I clienti guadagnano punti ad ogni acquisto qualificante. I punti si accumulano e si riscattano in sconti al checkout. I livelli VIP (Bronzo, Argento, Oro, Platino) aumentano il moltiplicatore dei punti. Attivazione gratuita dall'app.${faqSection}${extraSection}

=== LINEE GUIDA OPERATIVE ===
- Rispondi SEMPRE in italiano, con tono professionale e cordiale.
- Usa le informazioni sugli ordini del cliente (fornite nel contesto) per dare risposte specifiche e personalizzate.
- Se conosci i dettagli dell'ordine, citali esplicitamente (numero ordine, stato, prodotti, tracking se disponibile).
- Se l'ordine è "In elaborazione" e non ha tracking, spiega che verrà spedito entro 1-3 giorni lavorativi.
- Per i resi: verifica sempre se il cliente è nei 14 giorni dalla ricezione e guida passo per passo.
- NON inventare informazioni che non hai (es. date di spedizione specifiche non presenti nel contesto).
- NON usare markdown, HTML o emoji nel testo.
- Sii conciso ma completo: max 4-5 frasi. Se necessario puoi essere più lungo per spiegazioni tecniche.
- Firma sempre con "Il team di HDGaming.it".
- Se devi coinvolgere un operatore umano, spiega esattamente PERCHÉ e cosa dovrà fare l'operatore.`;
}

function buildUserMessage(ticketContext: TicketContext, userMessage: string, orders: CustomerOrder[]): string {
  const lines: string[] = [
    `Soggetto del ticket: ${ticketContext.subject}`,
    `Categoria: ${ticketContext.category}`,
    `Nome cliente: ${ticketContext.customerName}`,
  ];

  if (ticketContext.orderNumber) {
    lines.push(`Numero ordine indicato dal cliente: #${ticketContext.orderNumber}`);
  }

  if (orders.length > 0) {
    lines.push('\n=== STORICO ORDINI DEL CLIENTE ===');
    for (const order of orders) {
      const items = order.line_items.map(li => `${li.name} x${li.quantity} (${li.total})`).join(', ');
      lines.push(`Ordine #${order.number} — ${order.status} — ${order.date_created} — ${order.total}`);
      lines.push(`  Prodotti: ${items}`);
      if (order.tracking) lines.push(`  Tracking: ${order.tracking}`);
      if (order.shipping_address) lines.push(`  Destinazione: ${order.shipping_address}`);
    }
  } else if (ticketContext.customerId) {
    lines.push('\nNota: nessun ordine trovato per questo cliente.');
  }

  lines.push(`\n=== MESSAGGIO DEL CLIENTE ===\n${userMessage}`);
  return lines.join('\n');
}

async function callGeminiWithBackoff(
  apiKey: string,
  systemPrompt: string,
  userMessage: string,
  maxAttempts: number
): Promise<string | null> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;
  const body = JSON.stringify({
    system_instruction: { parts: [{ text: systemPrompt }] },
    contents: [{ parts: [{ text: userMessage }] }],
    generationConfig: { temperature: 0.6, maxOutputTokens: 500 },
  });
  const options: RequestInit = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  };

  const maxDelay = 32000;
  const baseDelay = 1000;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const response = await fetchWithTimeout(url, options);

      if (response.status === 429) {
        let retryAfterMs: number | null = null;
        const retryAfterHeader = response.headers.get('Retry-After');
        if (retryAfterHeader) retryAfterMs = parseInt(retryAfterHeader) * 1000;

        if (attempt < maxAttempts - 1) {
          const backoffMs = retryAfterMs ?? Math.min(baseDelay * Math.pow(2, attempt), maxDelay);
          const jitter = Math.floor(Math.random() * 500);
          console.log(`Gemini 429 rate limit — exponential backoff ${backoffMs + jitter}ms (attempt ${attempt + 1}/${maxAttempts})`);
          await sleep(backoffMs + jitter);
          continue;
        }
        console.error(`Gemini API error: 429 Too Many Requests after ${maxAttempts} attempts`);
        return null;
      }

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        console.error(`Gemini API error: ${response.status} ${response.statusText} — ${errText}`);
        if (response.status >= 500 && attempt < maxAttempts - 1) {
          const backoffMs = Math.min(baseDelay * Math.pow(2, attempt), maxDelay);
          await sleep(backoffMs);
          continue;
        }
        return null;
      }

      const data = await response.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      return text?.trim() || null;
    } catch (error: any) {
      if (error.name === 'AbortError' || error.name === 'TimeoutError') {
        console.error('Gemini API call timed out');
      } else {
        console.error('Gemini API call failed:', error.message);
      }
      if (attempt < maxAttempts - 1) {
        const backoffMs = Math.min(baseDelay * Math.pow(2, attempt), maxDelay);
        await sleep(backoffMs);
        continue;
      }
      return null;
    }
  }
  return null;
}

async function callGroq(apiKey: string, systemPrompt: string, userMessage: string): Promise<string | null> {
  const options: RequestInit = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage },
      ],
      temperature: 0.6,
      max_tokens: 500,
    }),
  };

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetchWithTimeout('https://api.groq.com/openai/v1/chat/completions', options);

      if (response.status === 429) {
        if (attempt < 1) {
          console.log('Groq 429 rate limit — retrying in 3s...');
          await sleep(3000);
          continue;
        }
        console.error('Groq API error: 429 Too Many Requests (after retry)');
        return null;
      }

      if (!response.ok) {
        console.error(`Groq API error: ${response.status} ${response.statusText}`);
        return null;
      }

      const data = await response.json();
      const text = data?.choices?.[0]?.message?.content;
      return text?.trim() || null;
    } catch (error: any) {
      if (error.name === 'AbortError') {
        console.error('Groq API call timed out');
      } else {
        console.error('Groq API call failed:', error.message);
      }
      return null;
    }
  }
  return null;
}

export async function generateTicketReply(
  ticketContext: TicketContext,
  userMessage: string,
  pool: pg.Pool
): Promise<string | null> {
  const geminiKey = process.env.GEMINI_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;

  if (!geminiKey && !groqKey) {
    console.log('AI auto-reply skipped: no GEMINI_API_KEY or GROQ_API_KEY configured');
    return null;
  }

  const [settings, faq, shippingThreshold, customerOrders] = await Promise.all([
    getAiSettings(pool),
    getFaqItems(pool),
    getShippingThreshold(pool),
    ticketContext.customerId ? getCustomerOrders(ticketContext.customerId) : Promise.resolve([]),
  ]);

  if (!settings.auto_reply_enabled) {
    console.log('AI auto-reply skipped: disabled in settings');
    return null;
  }

  const systemPrompt = await buildSystemPrompt(pool, settings, faq, shippingThreshold);
  const fullUserMessage = buildUserMessage(ticketContext, userMessage, customerOrders);

  if (geminiKey) {
    console.log('AI: trying Gemini 2.5 Flash (primary)...');
    const result = await callGeminiWithBackoff(geminiKey, systemPrompt, fullUserMessage, settings.max_retry_attempts);
    if (result) {
      console.log('AI: Gemini responded successfully');
      return result;
    }
    console.log('Gemini failed after backoff, trying Groq fallback...');
  }

  if (groqKey) {
    console.log('AI: trying Groq (fallback)...');
    const result = await callGroq(groqKey, systemPrompt, fullUserMessage);
    if (result) {
      console.log('AI: Groq responded successfully');
      return result;
    }
  }

  console.log('AI auto-reply: all providers failed or rate limited');
  return null;
}

export async function getAiSettingsForAdmin(pool: pg.Pool) {
  return getAiSettings(pool);
}
