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

      let homeSections = DEFAULT_HOME_SECTIONS_CONFIG;
      const hsRow = settings.rows.find((r: any) => r.key === 'home_sections');
      if (hsRow) {
        try {
          const parsed = typeof hsRow.value === 'string' ? JSON.parse(hsRow.value) : hsRow.value;
          if (Array.isArray(parsed) && parsed.length > 0) homeSections = parsed;
        } catch {}
      }

      res.json({
        banners: banners.rows,
        settings: settingsMap,
        faq: faq.rows,
        featured_categories: featuredCats.rows,
        home_sections: homeSections,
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
          COUNT(*) FILTER (WHERE status = 'closed') AS closed_count,
          COUNT(*) AS total_count,
          COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days') AS this_week
        FROM support_tickets
      `);
      res.json(result.rows[0]);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get('/api/admin/tickets', requireAdmin, async (req: Request, res: Response) => {
    try {
      const { status } = req.query;
      let query = `
        SELECT t.*,
          (SELECT COUNT(*) FROM ticket_messages WHERE ticket_id = t.id) AS message_count,
          (SELECT created_at FROM ticket_messages WHERE ticket_id = t.id ORDER BY created_at DESC LIMIT 1) AS last_message_at,
          (SELECT sender_type FROM ticket_messages WHERE ticket_id = t.id ORDER BY created_at DESC LIMIT 1) AS last_sender_type
        FROM support_tickets t
      `;
      const params: any[] = [];
      if (status && status !== 'all') {
        query += ` WHERE t.status = $1`;
        params.push(status);
      }
      query += ` ORDER BY t.updated_at DESC`;
      const result = await pool.query(query, params);
      res.json(result.rows);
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
      const validStatuses = ['open', 'in_progress', 'closed'];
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

      const nextStatus = new_status || 'in_progress';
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

  // ─────────────────────────────────────────────────────────────────────────────
}
