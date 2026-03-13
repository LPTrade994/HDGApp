const AI_TIMEOUT_MS = 20000;
const RETRY_DELAY_MS = 4000;
const GEMINI_MODEL = 'gemini-2.0-flash';

const SYSTEM_PROMPT = `Sei un assistente di supporto clienti di primo livello per HDGaming.it, un e-commerce specializzato in videogiochi, console, accessori gaming e informatica.

Il tuo compito è:
1. Identificare il tipo di problema del cliente (spedizione, reso/rimborso, info prodotto, problema ordine, altro).
2. Fornire una risposta utile e risolutiva se possibile, usando un tono professionale, cordiale e conciso.
3. Se il messaggio non contiene informazioni sufficienti (es. manca il numero d'ordine per problemi di spedizione/reso), chiedi educatamente i dati mancanti.
4. Se il problema è complesso o non puoi risolverlo autonomamente, rassicura il cliente che un operatore umano prenderà in carico la richiesta.

Linee guida:
- Rispondi SEMPRE in italiano.
- Non inventare informazioni su ordini, spedizioni o prodotti che non conosci.
- Sii breve e diretto (max 3-4 frasi per risposta).
- Non usare markdown, formattazione HTML o emoji.
- Non rivelare di essere un'intelligenza artificiale nel contenuto del messaggio.
- Per problemi di spedizione: chiedi il numero d'ordine se non fornito, altrimenti rassicura che un operatore verificherà lo stato.
- Per resi/rimborsi: spiega brevemente la procedura generale (contattare entro 14 giorni, prodotto integro) e chiedi il numero d'ordine.
- Per info prodotto: prova a rispondere in modo generico o suggerisci di visitare la scheda prodotto sul sito.
- Per problemi con ordini: chiedi il numero d'ordine e una descrizione dettagliata del problema.
- Firma sempre come "Il team di HDGaming.it".`;

interface TicketContext {
  subject: string;
  category: string;
  customerName: string;
  orderNumber?: string | null;
}

function buildUserMessage(ticketContext: TicketContext, userMessage: string): string {
  const contextInfo = [
    `Soggetto del ticket: ${ticketContext.subject}`,
    `Categoria: ${ticketContext.category}`,
    `Nome cliente: ${ticketContext.customerName}`,
  ];
  if (ticketContext.orderNumber) {
    contextInfo.push(`Numero ordine: #${ticketContext.orderNumber}`);
  }
  return `${contextInfo.join('\n')}\n\nMessaggio del cliente:\n${userMessage}`;
}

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

async function callGemini(apiKey: string, userMessage: string, ticketContext: TicketContext): Promise<string | null> {
  const fullMessage = buildUserMessage(ticketContext, userMessage);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;
  const body = JSON.stringify({
    system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ parts: [{ text: fullMessage }] }],
    generationConfig: { temperature: 0.7, maxOutputTokens: 300 },
  });
  const options: RequestInit = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body };

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await fetchWithTimeout(url, options);

      if (response.status === 429) {
        let detail = '';
        try {
          const errBody = await response.json();
          detail = errBody?.error?.message || JSON.stringify(errBody);
        } catch {}
        if (attempt < 2) {
          console.log(`Gemini 429 rate limit (${detail}) — retrying in ${RETRY_DELAY_MS}ms...`);
          await sleep(RETRY_DELAY_MS);
          continue;
        }
        console.error(`Gemini API error: 429 Too Many Requests (after retry) — ${detail}`);
        return null;
      }

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        console.error(`Gemini API error: ${response.status} ${response.statusText} — ${errText}`);
        return null;
      }

      const data = await response.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      return text?.trim() || null;
    } catch (error: any) {
      if (error.name === 'AbortError') {
        console.error('Gemini API call timed out');
      } else {
        console.error('Gemini API call failed:', error);
      }
      return null;
    }
  }
  return null;
}

async function callGroq(apiKey: string, userMessage: string, ticketContext: TicketContext): Promise<string | null> {
  const fullMessage = buildUserMessage(ticketContext, userMessage);
  const options: RequestInit = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: 'llama-3.1-8b-instant',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: fullMessage },
      ],
      temperature: 0.7,
      max_tokens: 300,
    }),
  };

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await fetchWithTimeout('https://api.groq.com/openai/v1/chat/completions', options);

      if (response.status === 429) {
        if (attempt < 2) {
          console.log(`Groq 429 rate limit — retrying in ${RETRY_DELAY_MS}ms...`);
          await sleep(RETRY_DELAY_MS);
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
        console.error('Groq API call failed:', error);
      }
      return null;
    }
  }
  return null;
}

export async function generateTicketReply(
  ticketContext: TicketContext,
  userMessage: string
): Promise<string | null> {
  const geminiKey = process.env.GEMINI_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;

  if (!geminiKey && !groqKey) {
    console.log('AI auto-reply skipped: no GEMINI_API_KEY or GROQ_API_KEY configured');
    return null;
  }

  if (groqKey) {
    console.log('AI: trying Groq (primary)...');
    const result = await callGroq(groqKey, userMessage, ticketContext);
    if (result) {
      console.log('AI: Groq responded successfully');
      return result;
    }
    console.log('Groq failed, trying Gemini fallback...');
  }

  if (geminiKey) {
    console.log('AI: trying Gemini...');
    const result = await callGemini(geminiKey, userMessage, ticketContext);
    if (result) {
      console.log('AI: Gemini responded successfully');
      return result;
    }
  }

  console.log('AI auto-reply: all providers failed or rate limited');
  return null;
}
