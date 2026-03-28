import type { Express, Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import { pool } from "./db";
import { Expo, type ExpoPushMessage } from "expo-server-sdk";

const WC_BASE_URL = (process.env.WC_STORE_URL || "https://hdgaming.it") + "/wp-json/wc/v3";
const WC_KEY = process.env.WC_CONSUMER_KEY || "";
const WC_SECRET = process.env.WC_CONSUMER_SECRET || "";

async function wcAdminFetch(endpoint: string) {
  const url = new URL(`${WC_BASE_URL}${endpoint}`);
  url.searchParams.set("consumer_key", WC_KEY);
  url.searchParams.set("consumer_secret", WC_SECRET);
  const res = await fetch(url.toString());
  if (!res.ok) { const t = await res.text(); throw new Error(`WC ${res.status}: ${t}`); }
  return { data: await res.json() };
}

async function wcAdminPost(endpoint: string, body: any) {
  const url = new URL(`${WC_BASE_URL}${endpoint}`);
  url.searchParams.set("consumer_key", WC_KEY);
  url.searchParams.set("consumer_secret", WC_SECRET);
  const res = await fetch(url.toString(), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) { const t = await res.text(); throw new Error(`WC ${res.status}: ${t}`); }
  return res.json();
}

async function wcAdminPut(endpoint: string, body: any) {
  const url = new URL(`${WC_BASE_URL}${endpoint}`);
  url.searchParams.set("consumer_key", WC_KEY);
  url.searchParams.set("consumer_secret", WC_SECRET);
  const res = await fetch(url.toString(), { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) { const t = await res.text(); throw new Error(`WC ${res.status}: ${t}`); }
  return res.json();
}

async function wcAdminDelete(endpoint: string) {
  const url = new URL(`${WC_BASE_URL}${endpoint}`);
  url.searchParams.set("consumer_key", WC_KEY);
  url.searchParams.set("consumer_secret", WC_SECRET);
  const res = await fetch(url.toString(), { method: "DELETE" });
  if (!res.ok) { const t = await res.text(); throw new Error(`WC ${res.status}: ${t}`); }
  return res.json();
}

const expo = new Expo();

function generateSessionId(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < 64; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}

async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const sessionId = req.headers['x-admin-session'] as string ||
    (req.query as any).session as string;

  if (!sessionId) {
    return res.status(401).json({ error: 'Non autenticato' });
  }

  try {
    const result = await pool.query(
      `SELECT username FROM admin_sessions WHERE id = $1 AND expires_at > NOW()`,
      [sessionId]
    );
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Sessione scaduta' });
    }
    await pool.query(
      `UPDATE admin_sessions SET expires_at = NOW() + interval '24 hours' WHERE id = $1`,
      [sessionId]
    );
    next();
  } catch (e) {
    return res.status(500).json({ error: 'Errore verifica sessione' });
  }
}

export function registerAdminRoutes(app: Express) {
  app.post('/api/admin/login', async (req: Request, res: Response) => {
    try {
      const { username, password } = req.body;
      if (!username || !password) {
        return res.status(400).json({ error: 'Credenziali mancanti' });
      }
      
      const result = await pool.query('SELECT * FROM admin_users WHERE username = $1', [username]);
      if (result.rows.length === 0) {
        return res.status(401).json({ error: 'Credenziali non valide' });
      }
      
      const valid = await bcrypt.compare(password, result.rows[0].password_hash);
      if (!valid) {
        return res.status(401).json({ error: 'Credenziali non valide' });
      }
      
      const sessionId = generateSessionId();
      await pool.query(
        `INSERT INTO admin_sessions (id, username, expires_at) VALUES ($1, $2, NOW() + interval '24 hours')`,
        [sessionId, username]
      );

      res.json({ session: sessionId, username });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post('/api/admin/change-password', requireAdmin, async (req: Request, res: Response) => {
    try {
      const { current_password, new_password } = req.body;
      const sessionId = req.headers['x-admin-session'] as string;
      const sessionResult = await pool.query(
        `SELECT username FROM admin_sessions WHERE id = $1 AND expires_at > NOW()`,
        [sessionId]
      );
      if (sessionResult.rows.length === 0) return res.status(401).json({ error: 'Non autenticato' });
      const username = sessionResult.rows[0].username;

      const result = await pool.query('SELECT * FROM admin_users WHERE username = $1', [username]);
      const valid = await bcrypt.compare(current_password, result.rows[0].password_hash);
      if (!valid) return res.status(400).json({ error: 'Password attuale non corretta' });

      const hash = await bcrypt.hash(new_password, 10);
      await pool.query('UPDATE admin_users SET password_hash = $1 WHERE username = $2', [hash, username]);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ---- SLIDER BANNERS ----
  app.get('/api/admin/banners', requireAdmin, async (_req: Request, res: Response) => {
    try {
      const result = await pool.query('SELECT * FROM slider_banners ORDER BY sort_order ASC');
      res.json(result.rows);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post('/api/admin/banners', requireAdmin, async (req: Request, res: Response) => {
    try {
      const { title, subtitle, image_url, link_type, link_value, button_text, sort_order, active } = req.body;
      const result = await pool.query(
        `INSERT INTO slider_banners (title, subtitle, image_url, link_type, link_value, button_text, sort_order, active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
        [title || '', subtitle || '', image_url || '', link_type || 'search', link_value || '', button_text || 'Scopri', sort_order || 0, active !== false]
      );
      res.json(result.rows[0]);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.put('/api/admin/banners/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
      const { title, subtitle, image_url, link_type, link_value, button_text, sort_order, active } = req.body;
      const result = await pool.query(
        `UPDATE slider_banners SET title=$1, subtitle=$2, image_url=$3, link_type=$4, link_value=$5, 
         button_text=$6, sort_order=$7, active=$8 WHERE id=$9 RETURNING *`,
        [title, subtitle, image_url, link_type, link_value, button_text, sort_order, active, req.params.id]
      );
      res.json(result.rows[0]);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.delete('/api/admin/banners/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
      await pool.query('DELETE FROM slider_banners WHERE id = $1', [req.params.id]);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ---- FEATURED CATEGORIES ----
  app.get('/api/admin/featured-categories', requireAdmin, async (_req: Request, res: Response) => {
    try {
      const result = await pool.query('SELECT * FROM featured_categories ORDER BY sort_order ASC');
      res.json(result.rows);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post('/api/admin/featured-categories', requireAdmin, async (req: Request, res: Response) => {
    try {
      const { wc_category_id, category_name, icon, sort_order, active, image_url } = req.body;
      const result = await pool.query(
        `INSERT INTO featured_categories (wc_category_id, category_name, icon, sort_order, active, image_url)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [wc_category_id, category_name || '', icon || 'grid-outline', sort_order || 0, active !== false, image_url || '']
      );
      res.json(result.rows[0]);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.put('/api/admin/featured-categories/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
      const { wc_category_id, category_name, icon, sort_order, active, image_url } = req.body;
      const result = await pool.query(
        `UPDATE featured_categories SET wc_category_id=$1, category_name=$2, icon=$3, sort_order=$4, active=$5, image_url=$6 WHERE id=$7 RETURNING *`,
        [wc_category_id, category_name, icon, sort_order, active, image_url || '', req.params.id]
      );
      res.json(result.rows[0]);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.delete('/api/admin/featured-categories/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
      await pool.query('DELETE FROM featured_categories WHERE id = $1', [req.params.id]);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ---- FAQ ----
  app.get('/api/admin/faq', requireAdmin, async (_req: Request, res: Response) => {
    try {
      const result = await pool.query('SELECT * FROM faq_items ORDER BY sort_order ASC');
      res.json(result.rows);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post('/api/admin/faq', requireAdmin, async (req: Request, res: Response) => {
    try {
      const { question, answer, sort_order, active } = req.body;
      const result = await pool.query(
        `INSERT INTO faq_items (question, answer, sort_order, active) VALUES ($1, $2, $3, $4) RETURNING *`,
        [question, answer, sort_order || 0, active !== false]
      );
      res.json(result.rows[0]);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.put('/api/admin/faq/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
      const { question, answer, sort_order, active } = req.body;
      const result = await pool.query(
        `UPDATE faq_items SET question=$1, answer=$2, sort_order=$3, active=$4 WHERE id=$5 RETURNING *`,
        [question, answer, sort_order, active, req.params.id]
      );
      res.json(result.rows[0]);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.delete('/api/admin/faq/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
      await pool.query('DELETE FROM faq_items WHERE id = $1', [req.params.id]);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ---- BACKUP & RESTORE ----
  app.get('/api/admin/settings/export', requireAdmin, async (_req: Request, res: Response) => {
    try {
      const [appSettings, banners, featuredCats, faqItems, loyaltySettings, aiSettings] = await Promise.all([
        pool.query('SELECT key, value FROM app_settings ORDER BY key'),
        pool.query('SELECT title, subtitle, image_url, link_type, link_value, button_text, sort_order, active FROM slider_banners ORDER BY sort_order'),
        pool.query('SELECT wc_category_id, category_name, icon, sort_order, active, image_url FROM featured_categories ORDER BY sort_order'),
        pool.query('SELECT question, answer, sort_order, active FROM faq_items ORDER BY sort_order'),
        pool.query('SELECT cashback_percentage, points_per_euro, euro_per_point, min_points_redeem, max_cashback_per_order, program_active, eligible_payment_methods, require_subscription, welcome_bonus, silver_threshold, gold_threshold, platinum_threshold FROM loyalty_settings LIMIT 1'),
        pool.query('SELECT auto_reply_enabled, system_prompt_extra, policy_shipping, policy_returns, policy_payments, policy_warranty, max_retry_attempts, ticket_expiry_days FROM ai_settings LIMIT 1'),
      ]);

      const exportData = {
        version: 1,
        exported_at: new Date().toISOString(),
        app_settings: appSettings.rows,
        slider_banners: banners.rows,
        featured_categories: featuredCats.rows,
        faq_items: faqItems.rows,
        loyalty_settings: loyaltySettings.rows[0] || null,
        ai_settings: aiSettings.rows[0] || null,
      };

      const filename = `hdgaming-settings-${new Date().toISOString().slice(0, 10)}.json`;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.json(exportData);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post('/api/admin/settings/import', requireAdmin, async (req: Request, res: Response) => {
    try {
      const data = req.body;
      if (!data || typeof data !== 'object' || !data.version) {
        return res.status(400).json({ error: 'File non valido o non riconosciuto' });
      }
      if (typeof data.version !== 'number' || data.version > 1) {
        return res.status(400).json({ error: `Versione file non supportata (${data.version}). Usa un file esportato da questa versione dell'app.` });
      }
      if (!data.exported_at || typeof data.exported_at !== 'string') {
        return res.status(400).json({ error: 'Campo exported_at mancante o non valido' });
      }
      if (data.app_settings !== undefined && !Array.isArray(data.app_settings)) {
        return res.status(400).json({ error: 'Campo app_settings deve essere un array' });
      }
      if (data.slider_banners !== undefined && !Array.isArray(data.slider_banners)) {
        return res.status(400).json({ error: 'Campo slider_banners deve essere un array' });
      }
      if (data.featured_categories !== undefined && !Array.isArray(data.featured_categories)) {
        return res.status(400).json({ error: 'Campo featured_categories deve essere un array' });
      }
      if (data.faq_items !== undefined && !Array.isArray(data.faq_items)) {
        return res.status(400).json({ error: 'Campo faq_items deve essere un array' });
      }
      if (data.loyalty_settings !== undefined && data.loyalty_settings !== null && typeof data.loyalty_settings !== 'object') {
        return res.status(400).json({ error: 'Campo loyalty_settings deve essere un oggetto' });
      }
      if (data.ai_settings !== undefined && data.ai_settings !== null && typeof data.ai_settings !== 'object') {
        return res.status(400).json({ error: 'Campo ai_settings deve essere un oggetto' });
      }
      const hasContent = (data.app_settings?.length > 0) || (data.slider_banners?.length > 0) ||
        (data.featured_categories?.length > 0) || (data.faq_items?.length > 0) ||
        data.loyalty_settings || data.ai_settings;
      if (!hasContent) {
        return res.status(400).json({ error: 'Il file non contiene dati da importare' });
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        if (Array.isArray(data.app_settings)) {
          for (const row of data.app_settings) {
            if (row.key && row.value !== undefined) {
              const val = typeof row.value === 'string' ? row.value : JSON.stringify(row.value);
              await client.query(
                `INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2, NOW())
                 ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = NOW()`,
                [row.key, val]
              );
            }
          }
        }

        if (Array.isArray(data.slider_banners)) {
          await client.query('DELETE FROM slider_banners');
          for (const row of data.slider_banners) {
            await client.query(
              `INSERT INTO slider_banners (title, subtitle, image_url, link_type, link_value, button_text, sort_order, active)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
              [row.title || '', row.subtitle || '', row.image_url || '', row.link_type || 'search', row.link_value || '', row.button_text || 'Scopri', row.sort_order ?? 0, row.active !== false]
            );
          }
        }

        if (Array.isArray(data.featured_categories)) {
          await client.query('DELETE FROM featured_categories');
          for (const row of data.featured_categories) {
            await client.query(
              `INSERT INTO featured_categories (wc_category_id, category_name, icon, sort_order, active, image_url)
               VALUES ($1, $2, $3, $4, $5, $6)`,
              [row.wc_category_id, row.category_name || '', row.icon || 'grid-outline', row.sort_order ?? 0, row.active !== false, row.image_url || '']
            );
          }
        }

        if (Array.isArray(data.faq_items)) {
          await client.query('DELETE FROM faq_items');
          for (const row of data.faq_items) {
            await client.query(
              `INSERT INTO faq_items (question, answer, sort_order, active) VALUES ($1, $2, $3, $4)`,
              [row.question, row.answer, row.sort_order ?? 0, row.active !== false]
            );
          }
        }

        if (data.loyalty_settings && typeof data.loyalty_settings === 'object') {
          const ls = data.loyalty_settings;
          const cnt = await client.query('SELECT COUNT(*) FROM loyalty_settings');
          if (parseInt(cnt.rows[0].count) === 0) {
            await client.query(`INSERT INTO loyalty_settings DEFAULT VALUES`);
          }
          await client.query(
            `UPDATE loyalty_settings SET
              cashback_percentage=$1, points_per_euro=$2, euro_per_point=$3,
              min_points_redeem=$4, max_cashback_per_order=$5, program_active=$6,
              eligible_payment_methods=$7, require_subscription=$8, welcome_bonus=$9,
              silver_threshold=$10, gold_threshold=$11, platinum_threshold=$12, updated_at=NOW()`,
            [
              ls.cashback_percentage ?? 2.00,
              ls.points_per_euro ?? 10.00,
              ls.euro_per_point ?? 0.01,
              ls.min_points_redeem ?? 500,
              ls.max_cashback_per_order ?? 50.00,
              ls.program_active !== false,
              JSON.stringify(ls.eligible_payment_methods ?? ['stripe']),
              ls.require_subscription !== false,
              ls.welcome_bonus ?? 100,
              ls.silver_threshold ?? 500,
              ls.gold_threshold ?? 2000,
              ls.platinum_threshold ?? 5000,
            ]
          );
        }

        if (data.ai_settings && typeof data.ai_settings === 'object') {
          const ai = data.ai_settings;
          const cnt = await client.query('SELECT COUNT(*) FROM ai_settings');
          if (parseInt(cnt.rows[0].count) === 0) {
            await client.query(`INSERT INTO ai_settings DEFAULT VALUES`);
          }
          await client.query(
            `UPDATE ai_settings SET
              auto_reply_enabled=$1, system_prompt_extra=$2,
              policy_shipping=$3, policy_returns=$4, policy_payments=$5, policy_warranty=$6,
              max_retry_attempts=$7, ticket_expiry_days=$8, updated_at=NOW()`,
            [
              ai.auto_reply_enabled !== false,
              ai.system_prompt_extra || '',
              ai.policy_shipping || '',
              ai.policy_returns || '',
              ai.policy_payments || '',
              ai.policy_warranty || '',
              ai.max_retry_attempts ?? 4,
              ai.ticket_expiry_days ?? 7,
            ]
          );
        }

        await client.query('COMMIT');
        res.json({ success: true, message: 'Settaggi importati con successo' });
      } catch (e) {
        await client.query('ROLLBACK');
        throw e;
      } finally {
        client.release();
      }
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ---- SETTINGS ----
  app.get('/api/admin/settings', requireAdmin, async (_req: Request, res: Response) => {
    try {
      const result = await pool.query('SELECT * FROM app_settings');
      const settings: Record<string, any> = {};
      result.rows.forEach(row => { settings[row.key] = row.value; });
      res.json(settings);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.put('/api/admin/settings/:key', requireAdmin, async (req: Request, res: Response) => {
    try {
      const result = await pool.query(
        `INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2, NOW())
         ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = NOW() RETURNING *`,
        [req.params.key, JSON.stringify(req.body)]
      );
      res.json(result.rows[0]);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ---- PUSH NOTIFICATIONS ----
  app.get('/api/admin/notifications', requireAdmin, async (_req: Request, res: Response) => {
    try {
      const result = await pool.query('SELECT * FROM push_notifications_log ORDER BY created_at DESC LIMIT 50');
      const tokenCount = await pool.query('SELECT COUNT(*) FROM push_tokens');
      res.json({ notifications: result.rows, subscriberCount: parseInt(tokenCount.rows[0].count) });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post('/api/admin/notifications/send', requireAdmin, async (req: Request, res: Response) => {
    try {
      const { title, body, data, category } = req.body;
      if (!title || !body) {
        return res.status(400).json({ error: 'Titolo e messaggio sono obbligatori' });
      }

      const notifCategory = category || 'all';

      const CATEGORY_PREF_MAP: Record<string, string> = {
        'orders': 'ordersEnabled',
        'promotions': 'promotionsEnabled',
        'news': 'newsEnabled',
        'all': '',
      };

      const tokensResult = await pool.query('SELECT token, prefs FROM push_tokens');
      const prefKey = CATEGORY_PREF_MAP[notifCategory] || '';

      const eligibleTokens = tokensResult.rows
        .filter(r => {
          if (!Expo.isExpoPushToken(r.token)) return false;
          if (!prefKey) return true;
          const userPrefs = r.prefs || {};
          return userPrefs[prefKey] !== false;
        })
        .map(r => r.token);

      const messages: ExpoPushMessage[] = eligibleTokens.map(token => ({
        to: token,
        sound: 'default' as const,
        title,
        body,
        data: { ...(data || {}), category: notifCategory },
      }));

      let sentCount = 0;
      const invalidTokens: string[] = [];
      const chunks = expo.chunkPushNotifications(messages);
      for (const chunk of chunks) {
        try {
          const tickets = await expo.sendPushNotificationsAsync(chunk);
          for (let i = 0; i < tickets.length; i++) {
            const ticket = tickets[i];
            if (ticket.status === 'ok') {
              sentCount++;
            } else if (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') {
              invalidTokens.push(chunk[i].to as string);
            }
          }
        } catch (e) {
          console.error('Push notification chunk error:', e);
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
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ---- PUBLIC APP CONFIG ENDPOINTS ----
  const DEFAULT_HOME_SECTIONS_CONFIG = [
    { key: 'new', label: 'Novità', visible: true },
    { key: 'offers', label: 'Offerte', visible: true },
    { key: 'preorder', label: 'Pre-ordini', visible: true },
    { key: 'incoming', label: 'In arrivo', visible: true },
    { key: 'popular', label: 'Più venduti', visible: true },
    { key: 'recent', label: 'Visti di recente', visible: true },
  ];

  const DEFAULT_HOME_BLOCKS_CONFIG = [
    { key: 'hero', type: 'hero', label: 'Hero Banner', visible: true, core: true, config: {} },
    { key: 'shipping_strip', type: 'shipping_strip', label: 'Barra Spedizione', visible: true, core: true, config: {} },
    { key: 'usp_strip', type: 'usp_strip', label: 'Proposte di Valore', visible: true, core: true, config: {
      items: [
        { icon: 'flash-outline', color: '#FFB300', title: 'Spedizione Rapida', sub: 'Consegna in 24/48h' },
        { icon: 'refresh-circle-outline', color: '#34C759', title: 'Reso Gratuito', sub: 'Entro 30 giorni' },
        { icon: 'shield-checkmark-outline', color: '#4A9EFF', title: 'Pagamenti Sicuri', sub: 'Stripe, PayPal & altro' },
      ]
    }},
    { key: 'category_pills', type: 'category_pills', label: 'Categorie', visible: true, core: true, config: {} },
    { key: 'macro_grid', type: 'macro_grid', label: 'Griglia Macro-Categorie', visible: true, core: true, config: {
      tiles: [
        { key: 'console', label: 'Console', icon: 'game-controller-outline', color: '#EE3124', category_key: 'console' },
        { key: 'accessori', label: 'Accessori', icon: 'headset-outline', color: '#4A9EFF', category_key: 'accessori' },
        { key: 'merchandising', label: 'Merch', icon: 'gift-outline', color: '#34C759', category_key: 'merchandising' },
        { key: 'usato', label: 'Usato', icon: 'swap-horizontal-outline', color: '#FFB300', category_key: 'usato' },
      ]
    }},
    { key: 'brand_marquee', type: 'brand_marquee', label: 'Brand Marquee', visible: true, core: true, config: {} },
    { key: 'new', type: 'product_carousel', label: 'Novità', visible: true, core: true, config: { carousel_key: 'new' } },
    { key: 'featured_collection', type: 'featured_collection', label: 'Collezione in Evidenza', visible: true, core: true, config: {
      badge: 'SELEZIONE DEL MESE',
      title: 'Gioca al Massimo Livello',
      subtitle: 'Console, accessori e giochi premium',
      cta_text: 'Esplora ora',
      link_type: 'sale',
      link_value: '',
    }},
    { key: 'offers', type: 'product_carousel', label: 'Offerte', visible: true, core: true, config: { carousel_key: 'offers' } },
    { key: 'flash_offer', type: 'flash_offer', label: 'Banner Offerta Flash', visible: true, core: true, config: {
      title: 'Sconti Esclusivi',
      subtitle: 'Prezzi tagliati su centinaia di titoli',
      cta_text: 'Vedi tutte le offerte',
      link_type: 'sale',
      link_value: '',
    }},
    { key: 'preorder', type: 'product_carousel', label: 'Pre-ordini', visible: true, core: true, config: { carousel_key: 'preorder' } },
    { key: 'incoming', type: 'product_carousel', label: 'In arrivo', visible: true, core: true, config: { carousel_key: 'incoming' } },
    { key: 'mini_product_grid', type: 'mini_product_grid', label: 'Mini Griglia Prodotti', visible: true, core: true, config: {} },
    { key: 'popular', type: 'product_carousel', label: 'Più Venduti', visible: true, core: true, config: { carousel_key: 'popular' } },
    { key: 'recommended', type: 'product_carousel', label: 'Consigliati per te', visible: true, core: true, config: { carousel_key: 'recommended' } },
    { key: 'recent', type: 'product_carousel', label: 'Visti di Recente', visible: true, core: true, config: { carousel_key: 'recent' } },
  ];

  app.get('/api/app-config', async (_req: Request, res: Response) => {
    try {
      const [banners, settings, faq, featuredCats] = await Promise.all([
        pool.query('SELECT * FROM slider_banners WHERE active = true ORDER BY sort_order ASC'),
        pool.query('SELECT * FROM app_settings'),
        pool.query('SELECT * FROM faq_items WHERE active = true ORDER BY sort_order ASC'),
        pool.query('SELECT * FROM featured_categories WHERE active = true ORDER BY sort_order ASC'),
      ]);

      const settingsMap: Record<string, any> = {};
      settings.rows.forEach(row => { settingsMap[row.key] = row.value; });

      let homeBlocks: any[] = DEFAULT_HOME_BLOCKS_CONFIG;
      const hbRow = settings.rows.find((r: any) => r.key === 'home_blocks');
      if (hbRow) {
        try {
          const parsed = typeof hbRow.value === 'string' ? JSON.parse(hbRow.value) : hbRow.value;
          if (Array.isArray(parsed) && parsed.length > 0) homeBlocks = parsed;
        } catch {}
      }

      const homeSections = homeBlocks
        .filter((b: any) => b.type === 'product_carousel')
        .map((b: any) => ({ key: b.key, label: b.label, visible: b.visible }));

      res.json({
        banners: banners.rows,
        settings: settingsMap,
        faq: faq.rows,
        featured_categories: featuredCats.rows,
        home_sections: homeSections,
        home_blocks: homeBlocks,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post('/api/push-token', async (req: Request, res: Response) => {
    try {
      const { token, platform, customer_id } = req.body;
      if (!token) return res.status(400).json({ error: 'Token mancante' });

      await pool.query(
        `INSERT INTO push_tokens (token, platform, customer_id, updated_at) VALUES ($1, $2, $3, NOW())
         ON CONFLICT (token) DO UPDATE SET platform = $2, customer_id = $3, updated_at = NOW()`,
        [token, platform || null, customer_id || null]
      );
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post('/api/push-token/prefs', async (req: Request, res: Response) => {
    try {
      const { token, prefs } = req.body;
      if (!token) return res.status(400).json({ error: 'Token mancante' });

      await pool.query(
        `UPDATE push_tokens SET prefs = $1, updated_at = NOW() WHERE token = $2`,
        [JSON.stringify(prefs), token]
      );
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ---- HIDDEN CATEGORIES ----
  app.get('/api/admin/hidden-categories', requireAdmin, async (_req: Request, res: Response) => {
    try {
      const result = await pool.query("SELECT value FROM app_settings WHERE key = 'hidden_categories'");
      let hidden: number[] = [];
      if (result.rows.length > 0) {
        const val = result.rows[0].value;
        try {
          hidden = Array.isArray(val) ? val : JSON.parse(val);
        } catch { hidden = []; }
      }
      res.json(Array.isArray(hidden) ? hidden : []);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.put('/api/admin/hidden-categories', requireAdmin, async (req: Request, res: Response) => {
    try {
      const { hidden_ids } = req.body;
      if (!Array.isArray(hidden_ids)) {
        return res.status(400).json({ error: 'hidden_ids deve essere un array' });
      }
      const result = await pool.query(
        `INSERT INTO app_settings (key, value, updated_at) VALUES ('hidden_categories', $1, NOW())
         ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = NOW() RETURNING *`,
        [JSON.stringify(hidden_ids)]
      );
      res.json(result.rows[0]);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ---- STATS ----
  app.get('/api/admin/stats', requireAdmin, async (_req: Request, res: Response) => {
    try {
      const [tokenCount, notifCount, bannerCount, faqCount, wishlistCount] = await Promise.all([
        pool.query('SELECT COUNT(*) FROM push_tokens'),
        pool.query('SELECT COUNT(*) FROM push_notifications_log'),
        pool.query('SELECT COUNT(*) FROM slider_banners WHERE active = true'),
        pool.query('SELECT COUNT(*) FROM faq_items WHERE active = true'),
        pool.query('SELECT COUNT(*) FROM wishlist_items'),
      ]);
      res.json({
        subscribers: parseInt(tokenCount.rows[0].count),
        notifications_sent: parseInt(notifCount.rows[0].count),
        active_banners: parseInt(bannerCount.rows[0].count),
        active_faq: parseInt(faqCount.rows[0].count),
        total_wishlist_items: parseInt(wishlistCount.rows[0].count),
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ---- WISHLIST ADMIN ----
  app.get('/api/admin/wishlist/stats', requireAdmin, async (_req: Request, res: Response) => {
    try {
      const [topProducts, totalItems, watchingOutOfStock, uniqueUsers] = await Promise.all([
        pool.query(
          `SELECT product_id, product_name, COUNT(*) as wishlist_count,
           SUM(CASE WHEN notify_back_in_stock = TRUE THEN 1 ELSE 0 END) as notify_count
           FROM wishlist_items GROUP BY product_id, product_name
           ORDER BY wishlist_count DESC LIMIT 50`
        ),
        pool.query('SELECT COUNT(*) FROM wishlist_items'),
        pool.query('SELECT COUNT(*) FROM wishlist_items WHERE notify_back_in_stock = TRUE'),
        pool.query('SELECT COUNT(DISTINCT customer_id) FROM wishlist_items'),
      ]);
      res.json({
        top_products: topProducts.rows,
        total_items: parseInt(totalItems.rows[0].count),
        watching_out_of_stock: parseInt(watchingOutOfStock.rows[0].count),
        unique_users: parseInt(uniqueUsers.rows[0].count),
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post('/api/admin/wishlist/notify-product', requireAdmin, async (req: Request, res: Response) => {
    try {
      const { productId, title, body } = req.body;
      if (!productId || !title || !body) {
        return res.status(400).json({ error: 'productId, title e body sono obbligatori' });
      }

      const wishlistUsers = await pool.query(
        `SELECT DISTINCT wi.customer_id FROM wishlist_items wi WHERE wi.product_id = $1`,
        [productId]
      );

      if (wishlistUsers.rows.length === 0) {
        return res.json({ success: true, sent: 0, total: 0 });
      }

      const customerIds = wishlistUsers.rows.map((r: any) => r.customer_id);
      const tokensResult = await pool.query(
        `SELECT token FROM push_tokens WHERE customer_id = ANY($1)`,
        [customerIds]
      );

      const validTokens = tokensResult.rows
        .map((r: any) => r.token)
        .filter((t: string) => Expo.isExpoPushToken(t));

      if (validTokens.length === 0) {
        return res.json({ success: true, sent: 0, total: 0 });
      }

      const messages: ExpoPushMessage[] = validTokens.map((token: string) => ({
        to: token,
        sound: 'default' as const,
        title,
        body,
        data: { type: 'wishlist_notification', productId, screen: `/product/${productId}` },
      }));

      let sentCount = 0;
      const invalidTokens: string[] = [];
      const chunks = expo.chunkPushNotifications(messages);
      for (const chunk of chunks) {
        try {
          const tickets = await expo.sendPushNotificationsAsync(chunk);
          for (let i = 0; i < tickets.length; i++) {
            const ticket = tickets[i];
            if (ticket.status === 'ok') {
              sentCount++;
            } else if (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') {
              invalidTokens.push(chunk[i].to as string);
            }
          }
        } catch (e) {
          console.error('Wishlist push chunk error:', e);
        }
      }

      if (invalidTokens.length > 0) {
        await pool.query(`DELETE FROM push_tokens WHERE token = ANY($1)`, [invalidTokens]);
      }

      await pool.query(
        `INSERT INTO push_notifications_log (title, body, data, sent_count, category) VALUES ($1, $2, $3, $4, $5)`,
        [title, body, JSON.stringify({ type: 'wishlist_targeted', productId }), sentCount, 'wishlist']
      );

      res.json({ success: true, sent: sentCount, total: validTokens.length, cleaned: invalidTokens.length });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ---- HOME SECTIONS ----
  const DEFAULT_HOME_SECTIONS = [
    { key: 'new', label: 'Novità', visible: true },
    { key: 'offers', label: 'Offerte', visible: true },
    { key: 'preorder', label: 'Pre-ordini', visible: true },
    { key: 'incoming', label: 'In arrivo', visible: true },
    { key: 'popular', label: 'Più venduti', visible: true },
    { key: 'recent', label: 'Visti di recente', visible: true },
  ];

  async function getHomeSections(): Promise<typeof DEFAULT_HOME_SECTIONS> {
    try {
      const result = await pool.query("SELECT value FROM app_settings WHERE key = 'home_sections'");
      if (result.rows.length > 0) {
        const val = result.rows[0].value;
        const parsed = typeof val === 'string' ? JSON.parse(val) : val;
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return DEFAULT_HOME_SECTIONS;
  }

  app.get('/api/admin/home-sections', requireAdmin, async (_req: Request, res: Response) => {
    try {
      res.json(await getHomeSections());
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.put('/api/admin/home-sections', requireAdmin, async (req: Request, res: Response) => {
    try {
      const sections = req.body;
      if (!Array.isArray(sections)) return res.status(400).json({ error: 'Array richiesto' });
      await pool.query(
        `INSERT INTO app_settings (key, value, updated_at) VALUES ('home_sections', $1, NOW())
         ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = NOW()`,
        [JSON.stringify(sections)]
      );
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ---- HOME BLOCKS ----
  async function getHomeBlocks(): Promise<any[]> {
    try {
      const result = await pool.query("SELECT value FROM app_settings WHERE key = 'home_blocks'");
      if (result.rows.length > 0) {
        const val = result.rows[0].value;
        const parsed = typeof val === 'string' ? JSON.parse(val) : val;
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return DEFAULT_HOME_BLOCKS_CONFIG;
  }

  app.get('/api/admin/home-blocks', requireAdmin, async (_req: Request, res: Response) => {
    try {
      res.json(await getHomeBlocks());
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.put('/api/admin/home-blocks', requireAdmin, async (req: Request, res: Response) => {
    try {
      const blocks = req.body;
      if (!Array.isArray(blocks)) return res.status(400).json({ error: 'Array richiesto' });
      const seenKeys = new Set<string>();
      for (const b of blocks) {
        if (!b.key || typeof b.key !== 'string') return res.status(400).json({ error: 'Ogni blocco deve avere un campo key stringa' });
        if (!b.type || typeof b.type !== 'string') return res.status(400).json({ error: `Blocco "${b.key}": campo type mancante` });
        if (typeof b.visible !== 'boolean') return res.status(400).json({ error: `Blocco "${b.key}": campo visible deve essere boolean` });
        if (seenKeys.has(b.key)) return res.status(400).json({ error: `Chiave duplicata: "${b.key}"` });
        seenKeys.add(b.key);
      }
      const coreDefMap = new Map(DEFAULT_HOME_BLOCKS_CONFIG.filter((b: any) => b.core).map((b: any) => [b.key, b.type]));
      for (const [coreKey, coreType] of coreDefMap.entries()) {
        const found = blocks.find((b: any) => b.key === coreKey);
        if (!found) return res.status(400).json({ error: `Blocco core mancante: "${coreKey}"` });
        if (found.type !== coreType) return res.status(400).json({ error: `Blocco core "${coreKey}" ha tipo non valido "${found.type}" (atteso: "${coreType}")` });
      }
      await pool.query(
        `INSERT INTO app_settings (key, value, updated_at) VALUES ('home_blocks', $1, NOW())
         ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = NOW()`,
        [JSON.stringify(blocks)]
      );
      const sections = blocks
        .filter((b: any) => b.type === 'product_carousel')
        .map((b: any) => ({ key: b.key, label: b.label, visible: b.visible }));
      await pool.query(
        `INSERT INTO app_settings (key, value, updated_at) VALUES ('home_sections', $1, NOW())
         ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = NOW()`,
        [JSON.stringify(sections)]
      );
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get('/api/admin/orders/:id/tracking', requireAdmin, async (req: Request, res: Response) => {
    try {
      const orderId = req.params.id;
      try {
        const { data } = await wcAdminFetch(`/orders/${orderId}/shipment-trackings`);
        return res.json(Array.isArray(data) ? data : []);
      } catch {
        // plugin API not available
      }
      const { data: order } = await wcAdminFetch(`/orders/${orderId}`);
      const meta = (order.meta_data || []).find((m: any) => m.key === '_wc_shipment_tracking_items');
      const items = meta?.value || [];
      res.json(Array.isArray(items) ? items : []);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post('/api/admin/orders/:id/tracking', requireAdmin, async (req: Request, res: Response) => {
    try {
      const orderId = req.params.id;
      const { tracking_provider, tracking_number, date_shipped, custom_tracking_link } = req.body;
      if (!tracking_number) return res.status(400).json({ error: 'tracking_number obbligatorio' });

      try {
        const result = await wcAdminPost(`/orders/${orderId}/shipment-trackings`, {
          tracking_provider: tracking_provider || '',
          tracking_number,
          date_shipped: date_shipped || new Date().toISOString().split('T')[0],
          custom_tracking_link: custom_tracking_link || '',
        });
        return res.json(result);
      } catch {
        // plugin API not available, update meta_data directly
      }

      const { data: order } = await wcAdminFetch(`/orders/${orderId}`);
      const existingMeta: any[] = order.meta_data || [];
      const trackingIdx = existingMeta.findIndex((m: any) => m.key === '_wc_shipment_tracking_items');
      const existing = trackingIdx >= 0 ? (existingMeta[trackingIdx].value || []) : [];
      const newItem = {
        tracking_id: Date.now().toString(),
        tracking_provider: tracking_provider || '',
        tracking_number,
        tracking_link: custom_tracking_link || '',
        date_shipped: date_shipped || new Date().toISOString().split('T')[0],
      };
      const updatedItems = [...(Array.isArray(existing) ? existing : []), newItem];
      const updatedMeta = [...existingMeta];
      if (trackingIdx >= 0) {
        updatedMeta[trackingIdx] = { key: '_wc_shipment_tracking_items', value: updatedItems };
      } else {
        updatedMeta.push({ key: '_wc_shipment_tracking_items', value: updatedItems });
      }
      await wcAdminPut(`/orders/${orderId}`, { meta_data: updatedMeta });
      res.json(newItem);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.delete('/api/admin/orders/:id/tracking/:trackingId', requireAdmin, async (req: Request, res: Response) => {
    try {
      const { id: orderId, trackingId } = req.params;
      try {
        await wcAdminDelete(`/orders/${orderId}/shipment-trackings/${trackingId}`);
        return res.json({ success: true });
      } catch {
        // plugin API not available
      }
      const { data: order } = await wcAdminFetch(`/orders/${orderId}`);
      const existingMeta: any[] = order.meta_data || [];
      const trackingIdx = existingMeta.findIndex((m: any) => m.key === '_wc_shipment_tracking_items');
      if (trackingIdx >= 0) {
        const existing: any[] = existingMeta[trackingIdx].value || [];
        const updated = existing.filter((t: any) => String(t.tracking_id) !== String(trackingId));
        const updatedMeta = [...existingMeta];
        updatedMeta[trackingIdx] = { key: '_wc_shipment_tracking_items', value: updated };
        await wcAdminPut(`/orders/${orderId}`, { meta_data: updatedMeta });
      }
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ── SUPPORT TICKETS (ADMIN) ───────────────────────────────────────────────────

  app.get('/api/admin/tickets/stats', requireAdmin, async (req: Request, res: Response) => {
    try {
      const result = await pool.query(`
        SELECT
          COUNT(*) FILTER (WHERE status = 'open') AS open_count,
          COUNT(*) FILTER (WHERE status = 'in_progress') AS in_progress_count,
          COUNT(*) FILTER (WHERE status = 'waiting_for_customer') AS waiting_count,
          COUNT(*) FILTER (WHERE status = 'closed') AS closed_count,
          COUNT(*) AS total_count,
          COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days') AS this_week,
          COUNT(*) FILTER (WHERE escalated_to_human = true AND status != 'closed') AS escalated_count
        FROM support_tickets
      `);
      res.json(result.rows[0]);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get('/api/admin/tickets', requireAdmin, async (req: Request, res: Response) => {
    try {
      const { status, escalated } = req.query;
      let query = `
        SELECT t.*,
          (SELECT COUNT(*) FROM ticket_messages WHERE ticket_id = t.id) AS message_count,
          (SELECT created_at FROM ticket_messages WHERE ticket_id = t.id ORDER BY created_at DESC LIMIT 1) AS last_message_at,
          (SELECT sender_type FROM ticket_messages WHERE ticket_id = t.id ORDER BY created_at DESC LIMIT 1) AS last_sender_type
        FROM support_tickets t
      `;
      const params: any[] = [];
      const conditions: string[] = [];
      if (status && status !== 'all') {
        conditions.push(`t.status = $${params.length + 1}`);
        params.push(status);
      }
      if (escalated === 'true') {
        conditions.push(`t.escalated_to_human = true`);
      }
      if (conditions.length > 0) {
        query += ` WHERE ` + conditions.join(' AND ');
      }
      query += ` ORDER BY t.escalated_to_human DESC NULLS LAST, t.updated_at DESC`;
      const result = await pool.query(query, params);
      res.json(result.rows);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.put('/api/admin/tickets/:id/escalation', requireAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { escalated, reason } = req.body;
      const escalatedBool = escalated === true || escalated === 'true';
      const result = await pool.query(
        `UPDATE support_tickets
         SET escalated_to_human = $1,
             escalation_reason = $2,
             priority = CASE WHEN $1 THEN 'urgent' ELSE 'normal' END,
             updated_at = NOW()
         WHERE id = $3
         RETURNING *`,
        [escalatedBool, escalatedBool ? (reason || null) : null, id]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: 'Ticket non trovato' });
      res.json(result.rows[0]);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get('/api/admin/tickets/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const ticketResult = await pool.query(`SELECT * FROM support_tickets WHERE id = $1`, [id]);
      if (ticketResult.rows.length === 0) {
        return res.status(404).json({ error: 'Ticket non trovato' });
      }
      const messagesResult = await pool.query(
        `SELECT * FROM ticket_messages WHERE ticket_id = $1 ORDER BY created_at ASC`,
        [id]
      );
      res.json({ ...ticketResult.rows[0], messages: messagesResult.rows });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.put('/api/admin/tickets/:id/status', requireAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { status } = req.body;
      const validStatuses = ['open', 'in_progress', 'waiting_for_customer', 'closed'];
      if (!validStatuses.includes(status)) {
        return res.status(400).json({ error: 'Stato non valido' });
      }
      const ticketResult = await pool.query(`SELECT * FROM support_tickets WHERE id = $1`, [id]);
      if (ticketResult.rows.length === 0) {
        return res.status(404).json({ error: 'Ticket non trovato' });
      }
      const ticket = ticketResult.rows[0];

      await pool.query(
        `UPDATE support_tickets SET status = $1, updated_at = NOW() WHERE id = $2`,
        [status, id]
      );

      if (ticket.customer_id && (status === 'closed' || status === 'open')) {
        try {
          const tokensResult = await pool.query(
            `SELECT token FROM push_tokens WHERE customer_id = $1`,
            [ticket.customer_id]
          );
          const validTokens = tokensResult.rows
            .map((r: any) => r.token)
            .filter((t: string) => expo.isExpoPushToken(t));
          if (validTokens.length > 0) {
            const notifTitle = status === 'closed' ? 'Ticket risolto ✓' : 'Ticket riaperto';
            const notifBody = status === 'closed'
              ? `Il tuo ticket "${ticket.subject}" è stato chiuso dal nostro team`
              : `Il tuo ticket "${ticket.subject}" è stato riaperto`;
            const messages = validTokens.map((token: string) => ({
              to: token,
              sound: 'default' as const,
              title: notifTitle,
              body: notifBody,
              data: { type: 'ticket_status', ticketId: String(id) },
            }));
            const chunks = expo.chunkPushNotifications(messages);
            for (const chunk of chunks) {
              await expo.sendPushNotificationsAsync(chunk).catch(() => {});
            }
          }
        } catch {}
      }

      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post('/api/admin/tickets/:id/messages', requireAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { message, new_status } = req.body;
      if (!message) {
        return res.status(400).json({ error: 'Messaggio obbligatorio' });
      }

      const ticketResult = await pool.query(`SELECT * FROM support_tickets WHERE id = $1`, [id]);
      if (ticketResult.rows.length === 0) {
        return res.status(404).json({ error: 'Ticket non trovato' });
      }
      const ticket = ticketResult.rows[0];

      const msgResult = await pool.query(
        `INSERT INTO ticket_messages (ticket_id, sender_type, sender_name, message)
         VALUES ($1, 'admin', 'HDGaming Support', $2) RETURNING *`,
        [id, message.trim()]
      );

      const validReplyStatuses = ['open', 'in_progress', 'waiting_for_customer', 'closed'];
      const nextStatus = validReplyStatuses.includes(new_status) ? new_status : 'in_progress';
      await pool.query(
        `UPDATE support_tickets SET status = $1, updated_at = NOW() WHERE id = $2`,
        [nextStatus, id]
      );

      // Send push notification to user if they have a push token
      if (ticket.customer_id) {
        try {
          const tokensResult = await pool.query(
            `SELECT token FROM push_tokens WHERE customer_id = $1`,
            [ticket.customer_id]
          );
          const validTokens = tokensResult.rows
            .map((r: any) => r.token)
            .filter((t: string) => expo.isExpoPushToken(t));
          if (validTokens.length > 0) {
            const messages = validTokens.map((token: string) => ({
              to: token,
              sound: 'default' as const,
              title: 'Risposta al tuo ticket',
              body: `Il tuo ticket "${ticket.subject}" ha una nuova risposta`,
              data: { type: 'ticket_reply', ticketId: id, screen: `/ticket/${id}` },
            }));
            const chunks = expo.chunkPushNotifications(messages);
            for (const chunk of chunks) {
              await expo.sendPushNotificationsAsync(chunk).catch(() => {});
            }
          }
        } catch {}
      }

      res.json({ success: true, message: msgResult.rows[0] });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ── LOYALTY / CARTA FEDELTÀ ───────────────────────────────────────────────────

  app.get("/api/admin/loyalty/settings", requireAdmin, async (_req: Request, res: Response) => {
    try {
      const result = await pool.query(`SELECT * FROM loyalty_settings ORDER BY id LIMIT 1`);
      res.json(result.rows[0] || {});
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.put("/api/admin/loyalty/settings", requireAdmin, async (req: Request, res: Response) => {
    try {
      const {
        points_per_euro, euro_per_point,
        min_points_redeem, max_cashback_per_order, program_active,
        eligible_payment_methods, require_subscription,
        welcome_bonus, silver_threshold, gold_threshold, platinum_threshold
      } = req.body;

      const ppe = parseFloat(points_per_euro);
      const epp = parseFloat(euro_per_point);
      const minR = parseInt(min_points_redeem);
      const maxC = parseFloat(max_cashback_per_order);
      const wb = parseInt(welcome_bonus ?? 100);
      const st = parseInt(silver_threshold ?? 500);
      const gt = parseInt(gold_threshold ?? 2000);
      const pt = parseInt(platinum_threshold ?? 5000);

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
      `, [ppe, epp, minR, maxC,
          program_active === true || program_active === 'true',
          JSON.stringify(eligibleMethods),
          require_subscription === true || require_subscription === 'true',
          isNaN(wb) ? 100 : wb,
          isNaN(st) ? 500 : st,
          isNaN(gt) ? 2000 : gt,
          isNaN(pt) ? 5000 : pt]);

      res.json(result.rows[0]);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ── AI SETTINGS ───────────────────────────────────────────────────────────────

  app.get("/api/admin/ai/settings", requireAdmin, async (_req: Request, res: Response) => {
    try {
      const [settingsRes, faqRes, shippingRes, loyaltyRes] = await Promise.all([
        pool.query(`SELECT * FROM ai_settings ORDER BY id LIMIT 1`),
        pool.query(`SELECT question, answer FROM faq_items WHERE active = true ORDER BY sort_order ASC`),
        pool.query(`SELECT value FROM app_settings WHERE key = 'free_shipping_threshold'`),
        pool.query(`SELECT program_active, points_per_euro FROM loyalty_settings ORDER BY id LIMIT 1`),
      ]);

      const settings = settingsRes.rows[0] || {};
      const faq = faqRes.rows;

      let shippingThreshold = 39.99;
      if (shippingRes.rows.length > 0) {
        const val = shippingRes.rows[0].value;
        shippingThreshold = typeof val === 'object' && val.value ? parseFloat(val.value) : parseFloat(val);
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
          primary_model: 'gemini-2.5-flash',
          fallback_model: 'groq/llama-3.1-8b-instant',
          active_policies: {
            shipping: (settings.policy_shipping || '').substring(0, 150),
            returns: (settings.policy_returns || '').substring(0, 150),
            payments: (settings.policy_payments || '').substring(0, 150),
            warranty: (settings.policy_warranty || '').substring(0, 150),
          },
        },
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.put("/api/admin/ai/settings", requireAdmin, async (req: Request, res: Response) => {
    try {
      const {
        auto_reply_enabled,
        system_prompt_extra,
        policy_shipping,
        policy_returns,
        policy_payments,
        policy_warranty,
        max_retry_attempts,
        ticket_expiry_days,
      } = req.body;

      const retries = parseInt(max_retry_attempts ?? 4);
      if (!Number.isFinite(retries) || retries < 1 || retries > 10) {
        return res.status(400).json({ error: 'max_retry_attempts deve essere un numero intero tra 1 e 10' });
      }

      const expiryDays = parseInt(ticket_expiry_days ?? 7);
      if (!Number.isFinite(expiryDays) || expiryDays < 1 || expiryDays > 365) {
        return res.status(400).json({ error: 'ticket_expiry_days deve essere un numero intero tra 1 e 365' });
      }

      const autoReply = auto_reply_enabled === true || auto_reply_enabled === 'true' || auto_reply_enabled === 1;
      if (typeof autoReply !== 'boolean') {
        return res.status(400).json({ error: 'auto_reply_enabled deve essere un valore booleano' });
      }

      const MAX_POLICY_LEN = 5000;
      const MAX_PROMPT_LEN = 2000;
      const sanitizeText = (val: any, maxLen: number) => String(val || '').trim().slice(0, maxLen);

      const result = await pool.query(`
        UPDATE ai_settings SET
          auto_reply_enabled = $1,
          system_prompt_extra = $2,
          policy_shipping = $3,
          policy_returns = $4,
          policy_payments = $5,
          policy_warranty = $6,
          max_retry_attempts = $7,
          ticket_expiry_days = $8,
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
        retries,
        expiryDays,
      ]);

      res.json(result.rows[0]);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/admin/loyalty/stats", requireAdmin, async (_req: Request, res: Response) => {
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
        top_customers: topCustomers.rows,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/admin/loyalty/customers", requireAdmin, async (req: Request, res: Response) => {
    try {
      const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
      const offset = parseInt(req.query.offset as string) || 0;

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

      const customers = result.rows.map((r: any) => ({
        ...r,
        balance: Math.max(0, parseInt(r.balance)),
        total_earned: parseInt(r.total_earned),
      }));

      res.json(customers);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/admin/customers/lookup", requireAdmin, async (req: Request, res: Response) => {
    try {
      const email = (req.query.email as string || '').trim().toLowerCase();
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
            first_name: wc.first_name || '',
            last_name: wc.last_name || '',
            source: 'local',
          });
        } catch {
          return res.json({
            customer_id: customerId,
            email: local.rows[0].email,
            first_name: '',
            last_name: '',
            source: 'local',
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
            first_name: wc.first_name || '',
            last_name: wc.last_name || '',
            source: 'woocommerce',
          });
        }
      } catch {}

      return res.status(404).json({ error: "Cliente non trovato con questa email" });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/admin/loyalty/adjust", requireAdmin, async (req: Request, res: Response) => {
    try {
      const { customer_id, email, points, note, order_id } = req.body;
      let customerId = customer_id ? parseInt(customer_id) : null;
      const pointsVal = parseInt(points);
      const orderId = order_id ? parseInt(order_id) : null;

      if (!customerId && email) {
        const emailTrimmed = (email as string).trim().toLowerCase();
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
          } catch {}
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
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/admin/loyalty/transactions", requireAdmin, async (req: Request, res: Response) => {
    try {
      const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
      const offset = parseInt(req.query.offset as string) || 0;
      const statusFilter = req.query.status as string;
      const customerFilter = req.query.customer_id ? parseInt(req.query.customer_id as string) : null;

      let where = "WHERE 1=1";
      const params: any[] = [];
      if (statusFilter) { params.push(statusFilter); where += ` AND status = $${params.length}`; }
      if (customerFilter) { params.push(customerFilter); where += ` AND customer_id = $${params.length}`; }
      params.push(limit); params.push(offset);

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
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/admin/loyalty/transactions/:id/confirm", requireAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const result = await pool.query(
        `UPDATE loyalty_points SET status = 'confirmed' WHERE id = $1 AND status = 'pending' RETURNING *`,
        [id]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: "Transazione non trovata o già confermata" });
      res.json({ success: true, transaction: result.rows[0] });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/admin/loyalty/transactions/:id/cancel", requireAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const result = await pool.query(
        `UPDATE loyalty_points SET status = 'cancelled' WHERE id = $1 AND status != 'cancelled' RETURNING *`,
        [id]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: "Transazione non trovata o già annullata" });
      res.json({ success: true, transaction: result.rows[0] });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/admin/loyalty/cards", requireAdmin, async (req: Request, res: Response) => {
    try {
      const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
      const offset = parseInt(req.query.offset as string) || 0;
      const search = (req.query.search as string || '').trim();

      let whereClause = '';
      const params: any[] = [];
      let paramIndex = 1;

      if (search) {
        const cleaned = search.toUpperCase().replace(/[^A-Z0-9]/g, '');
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

      const cards = result.rows.map((r: any) => ({
        ...r,
        card_number_display: r.card_number.startsWith('HD') ? `HD-${r.card_number.slice(2)}` : r.card_number,
        balance: Math.max(0, parseInt(r.balance || 0)),
      }));

      res.json(cards);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/admin/loyalty/cards/:customerId/toggle", requireAdmin, async (req: Request, res: Response) => {
    try {
      const customerId = parseInt(req.params.customerId);
      const result = await pool.query(
        `UPDATE loyalty_cards SET active = NOT active WHERE customer_id = $1 RETURNING *`,
        [customerId]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: "Carta non trovata" });
      res.json({ success: true, card: result.rows[0] });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ─────────────────────────────────────────────────────────────────────────────
}
