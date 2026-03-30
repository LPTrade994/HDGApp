import type { Express, Request, Response } from "express";
import { createServer, type Server } from "node:http";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { pool } from "./db";
import { Expo, type ExpoPushMessage } from "expo-server-sdk";
import Stripe from "stripe";
import { registerLoyaltyRoutes, assignLoyaltyPoints, confirmLoyaltyPoints, cancelLoyaltyPoints, markRedemptionUsed } from "./loyalty-routes";

const expoServer = new Expo();

const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: "2026-02-25.clover" })
  : null;

const WC_BASE_URL = (process.env.WC_STORE_URL || "https://hdgaming.it") + "/wp-json/wc/v3";
const WC_KEY = process.env.WC_CONSUMER_KEY || "";
const WC_SECRET = process.env.WC_CONSUMER_SECRET || "";
const GOOGLE_PLACES_API_KEY = process.env.GOOGLE_PLACES_API_KEY || "";
const GOOGLE_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || "205844685621-2lfaghlneggtfsa1tb0abdolkkr87ofv.apps.googleusercontent.com";
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || "";

interface WcCacheEntry { data: any; expires: number; }
const wcCache = new Map<string, WcCacheEntry>();

let wcCacheHits = 0;
let wcCacheMisses = 0;

function wcCacheGet(key: string): any | null {
  const entry = wcCache.get(key);
  if (!entry) { wcCacheMisses++; return null; }
  if (Date.now() > entry.expires) { wcCache.delete(key); wcCacheMisses++; return null; }
  wcCacheHits++;
  return entry.data;
}

function wcCacheSet(key: string, data: any, ttlMs: number): void {
  if (wcCache.size >= WC_CACHE_MAX_SIZE) {
    const now = Date.now();
    for (const [k, v] of wcCache) {
      if (v.expires <= now) { wcCache.delete(k); break; }
    }
    if (wcCache.size >= WC_CACHE_MAX_SIZE) {
      wcCache.delete(wcCache.keys().next().value!);
    }
  }
  wcCache.set(key, { data, expires: Date.now() + ttlMs });
}

function wcCacheKey(endpoint: string, params: Record<string, string>): string {
  const sorted = Object.keys(params).sort().map(k => `${k}=${params[k]}`).join('&');
  return `${endpoint}|${sorted}`;
}

export function wcCacheInvalidatePrefix(prefix: string): void {
  for (const key of wcCache.keys()) {
    if (key.startsWith(prefix)) wcCache.delete(key);
  }
}

const PRODUCT_LIST_TTL = parseInt(process.env.WC_PRODUCT_LIST_CACHE_TTL_S || "300") * 1000;
const PRODUCT_DETAIL_TTL = parseInt(process.env.WC_PRODUCT_DETAIL_CACHE_TTL_S || "600") * 1000;
const CATEGORIES_TTL = parseInt(process.env.WC_CATEGORIES_CACHE_TTL_S || "600") * 1000;

const PRODUCT_LIST_FIELDS = "id,name,slug,price,regular_price,sale_price,on_sale,images,stock_status,meta_data,categories";
const PRODUCT_BATCH_FIELDS = "id,name,slug,price,regular_price,sale_price,on_sale,images,stock_status,meta_data,categories,cross_sell_ids,related_ids,upsell_ids";
const PRODUCT_DETAIL_FIELDS = "id,name,slug,price,regular_price,sale_price,on_sale,images,stock_status,meta_data,categories,related_ids,upsell_ids,cross_sell_ids,description,short_description";
const CATEGORY_FIELDS = "id,name,slug,parent,count,image";
const WC_CACHE_MAX_SIZE = parseInt(process.env.WC_CACHE_MAX_SIZE || "200");

async function wcFetch(endpoint: string, params: Record<string, string> = {}) {
  const url = new URL(`${WC_BASE_URL}${endpoint}`);
  url.searchParams.set("consumer_key", WC_KEY);
  url.searchParams.set("consumer_secret", WC_SECRET);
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
    total: total ? parseInt(total) : null,
  };
}

async function wcPost(endpoint: string, body: any) {
  const url = new URL(`${WC_BASE_URL}${endpoint}`);
  url.searchParams.set("consumer_key", WC_KEY);
  url.searchParams.set("consumer_secret", WC_SECRET);
  const res = await fetch(url.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`WC API ${res.status}: ${text}`);
  }
  return await res.json();
}

async function wcPut(endpoint: string, body: any) {
  const url = new URL(`${WC_BASE_URL}${endpoint}`);
  url.searchParams.set("consumer_key", WC_KEY);
  url.searchParams.set("consumer_secret", WC_SECRET);
  const res = await fetch(url.toString(), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`WC API ${res.status}: ${text}`);
  }
  return await res.json();
}

export async function registerRoutes(app: Express): Promise<Server> {
  app.get("/api/products", async (req: Request, res: Response) => {
    try {
      const params: Record<string, string> = {
        per_page: (req.query.per_page as string) || "20",
        page: (req.query.page as string) || "1",
        status: "publish",
        _fields: PRODUCT_LIST_FIELDS,
      };
      if (req.query.search) params.search = req.query.search as string;
      if (req.query.category) params.category = req.query.category as string;
      if (req.query.orderby) params.orderby = req.query.orderby as string;
      if (req.query.order) params.order = req.query.order as string;
      if (req.query.on_sale) params.on_sale = req.query.on_sale as string;
      if (req.query.featured) params.featured = req.query.featured as string;
      if (req.query.min_price) params.min_price = req.query.min_price as string;
      if (req.query.max_price) params.max_price = req.query.max_price as string;
      const stockFilter = req.query.stock_status as string | undefined;
      if (stockFilter && !stockFilter.includes(',')) {
        params.stock_status = stockFilter;
      }
      const categoriesParam = req.query.categories as string | undefined;
      if (categoriesParam) {
        const catIds = categoriesParam.split(',').map(s => s.trim()).filter(Boolean).slice(0, 3);
        const perCat = Math.ceil(parseInt(params.per_page) / catIds.length);
        const results = await Promise.all(
          catIds.map(catId => {
            const catParams = { ...params, category: catId, per_page: String(perCat) };
            const cacheKey = wcCacheKey("/products", catParams);
            const cached = wcCacheGet(cacheKey);
            if (cached) return Promise.resolve(cached);
            return wcFetch("/products", catParams).then(result => {
              wcCacheSet(cacheKey, result, PRODUCT_LIST_TTL);
              return result;
            });
          })
        );
        const seen = new Set<number>();
        const merged: any[] = [];
        for (const r of results) {
          for (const p of r.data) {
            if (!seen.has(p.id)) { seen.add(p.id); merged.push(p); }
          }
        }
        if (stockFilter && stockFilter.includes(',')) {
          const allowedStatuses = stockFilter.split(',');
          return res.json({ products: merged.filter((p: any) => allowedStatuses.includes(p.stock_status)), totalPages: 1, total: merged.length });
        }
        return res.json({ products: merged, totalPages: 1, total: merged.length });
      }
      const cacheKey = wcCacheKey("/products", params);
      const cached = wcCacheGet(cacheKey);
      if (cached) {
        let products = cached.data;
        if (stockFilter && stockFilter.includes(',')) {
          const allowedStatuses = stockFilter.split(',');
          products = products.filter((p: any) => allowedStatuses.includes(p.stock_status));
        }
        return res.json({ products, totalPages: cached.totalPages, total: cached.total });
      }
      const result = await wcFetch("/products", params);
      wcCacheSet(cacheKey, result, PRODUCT_LIST_TTL);
      let products = result.data;
      if (stockFilter && stockFilter.includes(',')) {
        const allowedStatuses = stockFilter.split(',');
        products = products.filter((p: any) => allowedStatuses.includes(p.stock_status));
      }
      res.json({ products, totalPages: result.totalPages, total: result.total });
    } catch (error: any) {
      console.error("Products error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/products/batch", async (req: Request, res: Response) => {
    try {
      const ids = (req.query.ids as string) || '';
      if (!ids) return res.json([]);
      const batchParams = { include: ids, per_page: "50", _fields: PRODUCT_BATCH_FIELDS };
      const cacheKey = wcCacheKey("/products", batchParams);
      const cached = wcCacheGet(cacheKey);
      if (cached) return res.json(cached);
      const { data } = await wcFetch("/products", batchParams);
      wcCacheSet(cacheKey, data, PRODUCT_LIST_TTL);
      res.json(data);
    } catch (error: any) {
      console.error("Products batch error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/products/:id", async (req: Request, res: Response) => {
    try {
      const cacheKey = `product_detail|${req.params.id}`;
      const cached = wcCacheGet(cacheKey);
      if (cached) return res.json(cached);
      const { data } = await wcFetch(`/products/${req.params.id}`, { _fields: PRODUCT_DETAIL_FIELDS });
      wcCacheSet(cacheKey, data, PRODUCT_DETAIL_TTL);
      res.json(data);
    } catch (error: any) {
      console.error("Product detail error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/categories", async (req: Request, res: Response) => {
    try {
      const params: Record<string, string> = {
        per_page: "100",
        hide_empty: "true",
        orderby: "count",
        order: "desc",
      };
      if (req.query.parent) params.parent = req.query.parent as string;

      const includeHidden = req.query.include_hidden === '1';
      const catCacheKey = wcCacheKey("/products/categories", { ...params, include_hidden: String(includeHidden) });
      const cachedCats = wcCacheGet(catCacheKey);
      if (cachedCats) return res.json(cachedCats);

      const { data } = await wcFetch("/products/categories", { ...params, _fields: CATEGORY_FIELDS });

      if (includeHidden) {
        wcCacheSet(catCacheKey, data, CATEGORIES_TTL);
        return res.json(data);
      }

      let hiddenIds: number[] = [];
      try {
        const hiddenResult = await pool.query("SELECT value FROM app_settings WHERE key = 'hidden_categories'");
        if (hiddenResult.rows.length > 0) {
          const val = hiddenResult.rows[0].value;
          const parsed = Array.isArray(val) ? val : (typeof val === 'string' ? JSON.parse(val) : []);
          hiddenIds = Array.isArray(parsed) ? parsed.map(Number) : [];
        }
      } catch {}

      const filtered = hiddenIds.length > 0
        ? data.filter((c: any) => !hiddenIds.includes(c.id))
        : data;

      wcCacheSet(catCacheKey, filtered, CATEGORIES_TTL);
      res.json(filtered);
    } catch (error: any) {
      console.error("Categories error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/auth/login", async (req: Request, res: Response) => {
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
    } catch (error: any) {
      console.error("Login error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  const googleOAuthTokens = new Map<string, { customer: any; expires: number }>();

  app.get("/api/auth/google/start", (req: Request, res: Response) => {
    const domain = process.env.REPLIT_DEV_DOMAIN || process.env.REPLIT_DOMAINS?.split(",")[0] || req.headers.host || "";
    const callbackUrl = `https://${domain}/google-callback`;
    console.log("Google OAuth redirect_uri:", callbackUrl);
    const state = crypto.randomBytes(32).toString("hex");

    const params = new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      redirect_uri: callbackUrl,
      response_type: "code",
      scope: "openid profile email",
      state,
      access_type: "offline",
      prompt: "select_account",
    });

    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  });

  app.post("/api/auth/google/complete", async (req: Request, res: Response) => {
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
          grant_type: "authorization_code",
        }),
      });
      const tokenData = await tokenRes.json() as any;
      if (!tokenData.access_token) {
        console.error("Google token exchange failed:", tokenData);
        return res.status(400).json({ error: "Errore scambio token con Google" });
      }

      const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const userInfo = await userInfoRes.json() as any;
      if (!userInfo.email) {
        return res.status(400).json({ error: "Email non disponibile dal profilo Google" });
      }

      const { data } = await wcFetch("/customers", { email: userInfo.email, per_page: "1" });
      let customer;

      if (Array.isArray(data) && data.length > 0) {
        customer = data[0];
      } else {
        const username = userInfo.email.split("@")[0].replace(/[^a-zA-Z0-9._-]/g, "") + "_" + crypto.randomBytes(3).toString("hex");
        const wcPassword = crypto.randomBytes(16).toString("hex");

        try {
          customer = await wcPost("/customers", {
            email: userInfo.email,
            first_name: userInfo.given_name || "",
            last_name: userInfo.family_name || "",
            username,
            password: wcPassword,
          });
        } catch (wcError: any) {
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

      const onetimeToken = crypto.randomBytes(32).toString("hex");
      googleOAuthTokens.set(onetimeToken, { customer, expires: Date.now() + 120000 });

      res.json({ token: onetimeToken });
    } catch (error: any) {
      console.error("Google complete error:", error.message);
      res.status(500).json({ error: "Errore durante il login con Google" });
    }
  });

  app.get("/api/auth/google/exchange", (req: Request, res: Response) => {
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

  app.post("/api/auth/google", async (req: Request, res: Response) => {
    try {
      const { email, first_name, last_name, google_id } = req.body;
      if (!email) return res.status(400).json({ error: "Email obbligatoria" });

      const { data } = await wcFetch("/customers", { email, per_page: "1" });

      if (Array.isArray(data) && data.length > 0) {
        return res.json(data[0]);
      }

      const username = email.split("@")[0].replace(/[^a-zA-Z0-9._-]/g, "") + "_" + crypto.randomBytes(3).toString("hex");
      const wcPassword = crypto.randomBytes(16).toString("hex");

      let customer;
      try {
        customer = await wcPost("/customers", {
          email,
          first_name: first_name || "",
          last_name: last_name || "",
          username,
          password: wcPassword,
        });
      } catch (wcError: any) {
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
    } catch (error: any) {
      console.error("Google login error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/auth/register", async (req: Request, res: Response) => {
    try {
      const { email, first_name, last_name, password } = req.body;
      if (!email) return res.status(400).json({ error: "Email obbligatoria" });
      if (!password || password.length < 6) {
        return res.status(400).json({ error: "La password deve essere di almeno 6 caratteri" });
      }

      const username = email.split("@")[0].replace(/[^a-zA-Z0-9._-]/g, "") + "_" + crypto.randomBytes(3).toString("hex");
      const wcPassword = crypto.randomBytes(16).toString("hex");

      let customer;
      try {
        customer = await wcPost("/customers", {
          email,
          first_name: first_name || "",
          last_name: last_name || "",
          username,
          password: wcPassword,
        });
      } catch (wcError: any) {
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
    } catch (error: any) {
      console.error("Register error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/customers/:id", async (req: Request, res: Response) => {
    try {
      const { data } = await wcFetch(`/customers/${req.params.id}`);
      res.json(data);
    } catch (error: any) {
      console.error("Customer error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.put("/api/customers/:id", async (req: Request, res: Response) => {
    try {
      const data = await wcPut(`/customers/${req.params.id}`, req.body);
      res.json(data);
    } catch (error: any) {
      console.error("Update customer error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/orders", async (req: Request, res: Response) => {
    try {
      const params: Record<string, string> = {
        per_page: (req.query.per_page as string) || "20",
        page: (req.query.page as string) || "1",
      };
      if (req.query.customer) params.customer = req.query.customer as string;
      const result = await wcFetch("/orders", params);
      res.json({ orders: result.data, totalPages: result.totalPages, total: result.total });
    } catch (error: any) {
      console.error("Orders error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/orders/:id", async (req: Request, res: Response) => {
    try {
      const { data } = await wcFetch(`/orders/${req.params.id}`);
      const order = data as any;

      if (order && order.customer_id === 0 && (order.status === 'processing' || order.status === 'completed')) {
        const appCustomerMeta = (order.meta_data || []).find((m: any) => m.key === '_app_customer_id');
        if (appCustomerMeta && appCustomerMeta.value) {
          try {
            await wcPut(`/orders/${req.params.id}`, {
              customer_id: parseInt(appCustomerMeta.value, 10),
            });
          } catch (e: any) {
            console.error("Failed to re-associate order with customer:", e.message);
          }
        }
      }

      if (order && Array.isArray(order.line_items) && order.line_items.length > 0) {
        const productIds = [...new Set(order.line_items.map((li: any) => li.product_id).filter(Boolean))] as number[];
        try {
          const productFetches = productIds.map(pid => wcFetch(`/products/${pid}`).catch(() => null));
          const variationFetches = order.line_items
            .filter((li: any) => li.variation_id && li.variation_id > 0)
            .map((li: any) => wcFetch(`/products/${li.product_id}/variations/${li.variation_id}`).catch(() => null));

          const allResults = await Promise.all([...productFetches, ...variationFetches]);
          const productResults = allResults.slice(0, productFetches.length);
          const variationResults = allResults.slice(productFetches.length);

          const productMap = new Map<number, any>();
          for (const result of productResults) {
            if (result?.data?.id) productMap.set(result.data.id, result.data);
          }
          const variationMap = new Map<number, any>();
          for (const result of variationResults) {
            if (result?.data?.id) variationMap.set(result.data.id, result.data);
          }

          for (const li of order.line_items) {
            const variation = li.variation_id ? variationMap.get(li.variation_id) : null;
            const product = productMap.get(li.product_id);
            const source = variation || product;
            if (source) {
              li.stock_status = source.stock_status || 'instock';
              const metaSource = product || source;
              const releaseMeta = (metaSource.meta_data || []).find((m: any) => m.key === 'data_di_rilascio_iso8601');
              li.release_date_iso = releaseMeta?.value || null;
            } else {
              li.stock_status = 'instock';
              li.release_date_iso = null;
            }
          }
        } catch (e: any) {
          console.error("Failed to enrich line items with stock data:", e.message);
          for (const li of order.line_items) {
            li.stock_status = li.stock_status || 'instock';
            li.release_date_iso = li.release_date_iso || null;
          }
        }
      }

      res.json(order);
    } catch (error: any) {
      console.error("Order detail error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/orders/:id/tracking", async (req: Request, res: Response) => {
    try {
      const orderId = req.params.id;
      try {
        const { data } = await wcFetch(`/orders/${orderId}/shipment-trackings`);
        if (Array.isArray(data) && data.length > 0) {
          return res.json(data);
        }
      } catch {
        // plugin API not available, fall back to meta_data
      }
      const { data: order } = await wcFetch(`/orders/${orderId}`);
      const trackingMeta = (order.meta_data || []).find((m: any) => m.key === '_wc_shipment_tracking_items');
      const items = trackingMeta?.value || [];
      res.json(Array.isArray(items) ? items : []);
    } catch (error: any) {
      console.error("Tracking fetch error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/payment-gateways", async (_req: Request, res: Response) => {
    try {
      const { data } = await wcFetch("/payment_gateways");
      const gateways = Array.isArray(data) ? data : [];

      const GATEWAY_ORDER: Record<string, number> = {
        'revolut_cc': 1,
        'revolut_payment_request': 2,
        'ppcp-gateway': 3,
        'scalapay': 4,
        'klarna_payments': 5,
        'bacs': 6,
        'cod': 7,
        'cheque': 8,
      };

      const HIDDEN_GATEWAYS = [
        'revolut_pay',
        'woocommerce_payments_apple_pay',
        'woocommerce_payments_google_pay',
        'local_pickup',
        'cheque',
      ];

      const enabledGateways = gateways
        .filter((g: any) => g.enabled === true && !HIDDEN_GATEWAYS.includes(g.id) && g.title)
        .map((g: any) => ({
          id: g.id,
          title: g.title,
          description: (g.description || '').replace(/<[^>]*>/g, ''),
          order: GATEWAY_ORDER[g.id] ?? 50,
        }));

      enabledGateways.sort((a: any, b: any) => a.order - b.order);
      res.json(enabledGateways);
    } catch (error: any) {
      console.error("Payment gateways error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/shipping-methods", async (req: Request, res: Response) => {
    try {
      const country = (req.query.country as string) || "IT";
      const postcode = (req.query.postcode as string) || "";
      const subtotal = parseFloat((req.query.subtotal as string) || "0");

      const { data: zones } = await wcFetch("/shipping/zones");
      if (!Array.isArray(zones)) {
        return res.json([]);
      }

      const matchPostcode = (pattern: string, pc: string): boolean => {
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

      let bestZone: { id: number; priority: number } | null = null;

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
            const euCountries = ["AT","BE","BG","HR","CY","CZ","DK","EE","FI","FR","DE","GR","HU","IE","IT","LV","LT","LU","MT","NL","PL","PT","RO","SK","SI","ES","SE"];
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

      const result: any[] = [];

      for (const m of methods) {
        if (!m.enabled) continue;

        const methodType = m.method_id || m.id;
        const settings = m.settings || {};

        const parseCost = (costStr: string): number => {
          if (!costStr) return 0;
          const num = parseFloat(costStr);
          if (!isNaN(num) && /^[\d.]+$/.test(costStr.trim())) return num;
          return num || 0;
        };

        const taxStatus = settings.tax_status?.value || m.tax_status || "taxable";
        const IVA_RATE = 0.22;
        const applyCost = (baseCost: number): number => {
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
            min_amount: minAmount > 0 ? minAmount : null,
          });
        } else if (methodType === "flat_rate") {
          const baseCost = parseCost(settings.cost?.value || "0");

          result.push({
            id: m.instance_id || m.id,
            method_id: "flat_rate",
            title: m.title || "Tariffa fissa",
            cost: applyCost(baseCost),
            eligible: true,
            min_amount: null,
          });
        } else if (methodType === "local_pickup") {
          const baseCost = parseCost(settings.cost?.value || "0");

          result.push({
            id: m.instance_id || m.id,
            method_id: "local_pickup",
            title: m.title || "Ritiro in sede",
            cost: applyCost(baseCost),
            eligible: true,
            min_amount: null,
          });
        }
      }

      res.json(result);
    } catch (error: any) {
      console.error("Shipping methods error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/express-checkout", async (req: Request, res: Response) => {
    try {
      const { customer_id, payment_method, payment_method_title, items, total } = req.body;

      if (!payment_method || !items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: "Dati mancanti per express checkout" });
      }

      let billing: any = {
        first_name: "",
        last_name: "",
        email: "",
        phone: "",
        address_1: "",
        city: "",
        state: "",
        postcode: "",
        country: "IT",
      };
      let shipping: any = { ...billing };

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
                country: customer.billing.country || "IT",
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
                country: customer.shipping.country || "IT",
              };
            } else {
              shipping = { ...billing, email: undefined, phone: undefined };
            }
          }
        } catch {}
      }

      const destCountry = shipping.country || billing.country || "IT";
      const destPostcode = shipping.postcode || billing.postcode || "";
      const subtotal = typeof total === "number" ? total : parseFloat(total || "0");

      let shippingLines: any[] = [];
      try {
        const { data: zones } = await wcFetch("/shipping/zones");
        if (Array.isArray(zones)) {
          const matchPostcode = (pattern: string, pc: string): boolean => {
            if (!pc) return false;
            if (pattern.includes("...")) {
              const [start, end] = pattern.split("...");
              return pc >= start && pc <= end;
            }
            if (pattern.includes("*")) return pc.startsWith(pattern.replace("*", ""));
            return pattern === pc;
          };

          let bestZone: { id: number; priority: number } | null = null;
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
                const euCountries = ["AT","BE","BG","HR","CY","CZ","DK","EE","FI","FR","DE","GR","HU","IE","IT","LV","LT","LU","MT","NL","PL","PT","RO","SK","SI","ES","SE"];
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
            const parseCost = (s: string) => { const n = parseFloat(s); return isNaN(n) ? 0 : n; };
            const applyCost = (base: number, taxStatus: string) =>
              taxStatus === "taxable" && base > 0 ? Math.round(base * (1 + IVA_RATE) * 100) / 100 : base;

            let chosen: any = null;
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
              const first = methods.find((m: any) => m.enabled);
              if (first) chosen = { method_id: first.method_id || first.id, method_title: first.title || "Spedizione", total: "0.00" };
            }
            if (chosen) shippingLines = [chosen];
          }
        }
      } catch {}

      const ONLINE_GATEWAYS = ['revolut_cc', 'revolut_payment_request', 'ppcp-gateway', 'scalapay', 'klarna_payments'];
      const orderBody: any = {
        payment_method,
        payment_method_title: payment_method_title || payment_method,
        set_paid: false,
        customer_id: 0,
        billing,
        shipping: { ...shipping, email: undefined, phone: undefined },
        line_items: items.map((item: any) => ({ product_id: item.id, quantity: item.quantity })),
        shipping_lines: shippingLines,
      };

      if (ONLINE_GATEWAYS.includes(payment_method) && customer_id > 0) {
        orderBody.meta_data = [{ key: '_app_customer_id', value: String(customer_id) }];
      }

      if (!orderBody.billing.email || !orderBody.billing.email.includes('@')) {
        orderBody.billing.email = `express-${Date.now()}@noreply.hdgaming.it`;
      }

      const order = await wcPost("/orders", orderBody);
      res.json(order);
    } catch (error: any) {
      console.error("Express checkout error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/orders", async (req: Request, res: Response) => {
    try {
      const body = { ...req.body };
      const loyaltyCode = body.loyalty_code as string | undefined;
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
          body.meta_data.push({ key: '_loyalty_code', value: codeUpper });
          body.fee_lines = [
            ...(body.fee_lines || []),
            {
              name: `Sconto fedeltà (${redemption.points_used} punti)`,
              total: (-discountEuro).toFixed(2),
              tax_class: "",
              tax_status: "none",
            }
          ];
        }
      }

      const ONLINE_GATEWAYS = ['revolut_cc', 'revolut_payment_request', 'ppcp-gateway', 'scalapay', 'klarna_payments'];
      if (ONLINE_GATEWAYS.includes(body.payment_method) && body.customer_id > 0) {
        if (!body.meta_data) body.meta_data = [];
        body.meta_data.push({ key: '_app_customer_id', value: String(body.customer_id) });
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
    } catch (error: any) {
      console.error("Create order error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/wishlist/:customerId", async (req: Request, res: Response) => {
    try {
      const { customerId } = req.params;
      const result = await pool.query(
        "SELECT * FROM wishlist_items WHERE customer_id = $1 ORDER BY created_at DESC",
        [customerId]
      );
      res.json(result.rows);
    } catch (error: any) {
      console.error("Get wishlist error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/wishlist", async (req: Request, res: Response) => {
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
        [customerId, productId, productName || '', priceAtAdd || 0, notifyBackInStock || false]
      );
      res.json(result.rows[0]);
    } catch (error: any) {
      console.error("Add wishlist error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.delete("/api/wishlist/:customerId/:productId", async (req: Request, res: Response) => {
    try {
      const { customerId, productId } = req.params;
      await pool.query(
        "DELETE FROM wishlist_items WHERE customer_id = $1 AND product_id = $2",
        [customerId, productId]
      );
      res.json({ success: true });
    } catch (error: any) {
      console.error("Remove wishlist error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.patch("/api/wishlist/:customerId/:productId", async (req: Request, res: Response) => {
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
    } catch (error: any) {
      console.error("Update wishlist error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/wishlist/product/:productId/count", async (req: Request, res: Response) => {
    try {
      const { productId } = req.params;
      const result = await pool.query(
        "SELECT COUNT(*) FROM wishlist_items WHERE product_id = $1",
        [productId]
      );
      res.json({ count: parseInt(result.rows[0].count) });
    } catch (error: any) {
      console.error("Wishlist count error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/places/autocomplete", async (req: Request, res: Response) => {
    try {
      const input = req.query.input as string;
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
      const predictions = (data.predictions || []).map((p: any) => ({
        description: p.description,
        place_id: p.place_id,
      }));
      res.json({ predictions });
    } catch (error: any) {
      console.error("Places autocomplete error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/places/details", async (req: Request, res: Response) => {
    try {
      const placeId = req.query.place_id as string;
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
      const get = (type: string) => components.find((c: any) => c.types.includes(type));
      const streetNumber = get("street_number")?.long_name || "";
      const route = get("route")?.long_name || "";
      const city = get("locality")?.long_name || get("administrative_area_level_3")?.long_name || "";
      const province = get("administrative_area_level_2")?.short_name || "";
      const postcode = get("postal_code")?.long_name || "";
      const country = get("country")?.short_name || "IT";
      const address_1 = route ? (streetNumber ? `${route}, ${streetNumber}` : route) : "";
      res.json({
        address_1,
        city,
        state: province,
        postcode,
        country,
        formatted_address: data.result?.formatted_address || "",
      });
    } catch (error: any) {
      console.error("Places details error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/stripe/config", (req: Request, res: Response) => {
    const publishableKey = process.env.STRIPE_PUBLISHABLE_KEY;
    if (!publishableKey) {
      return res.status(503).json({ error: "Stripe non configurato" });
    }
    res.json({ publishableKey });
  });

  app.post("/api/stripe/payment-intent", async (req: Request, res: Response) => {
    try {
      if (!stripe) {
        return res.status(503).json({ error: "Stripe non configurato" });
      }

      const {
        billing, shipping, sameAsShipping, items, selectedShipping,
        shippingMethod, orderNotes, wantInvoice, invoiceVat, invoiceSdi,
        invoicePec, coupon, customer_id, loyalty_code,
      } = req.body;

      if (!billing || !items || !items.length) {
        return res.status(400).json({ error: "Dati ordine mancanti" });
      }

      const shippingAddress = sameAsShipping
        ? { ...billing, email: undefined, phone: undefined }
        : { ...shipping };

      const orderData: any = {
        payment_method: "stripe",
        payment_method_title: "Carta di credito / Apple Pay / Google Pay",
        set_paid: false,
        customer_id: customer_id || 0,
        billing: { ...billing, state: billing.state || "", country: billing.country || "IT" },
        shipping: { ...shippingAddress, state: shippingAddress.state || "", country: shippingAddress.country || "IT" },
        line_items: items.map((item: any) => ({
          product_id: item.id,
          quantity: item.quantity,
        })),
        shipping_lines: shippingMethod
          ? [{ method_id: shippingMethod.method_id, method_title: shippingMethod.title, total: shippingMethod.cost.toFixed(2) }]
          : [],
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
        const codeUpper = (loyalty_code as string).trim().toUpperCase();
        const redemptionCheck = await pool.query(
          `SELECT * FROM loyalty_redemptions WHERE code = $1 AND used = false AND expires_at > NOW()`,
          [codeUpper]
        );
        if (redemptionCheck.rows.length > 0) {
          const redemption = redemptionCheck.rows[0];
          const discountEuro = parseFloat(redemption.discount_euro);
          if (!orderData.meta_data) orderData.meta_data = [];
          orderData.meta_data.push({ key: '_loyalty_code', value: codeUpper });
          orderData.fee_lines = [
            ...(orderData.fee_lines || []),
            {
              name: `Sconto fedeltà (${redemption.points_used} punti)`,
              total: (-discountEuro).toFixed(2),
              tax_class: "",
              tax_status: "none",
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
          customer_email: billing.email || "",
        },
        receipt_email: billing.email || undefined,
      });

      await wcPut(`/orders/${wcOrder.id}`, {
        meta_data: [
          ...(wcOrder.meta_data || []),
          { key: "_stripe_payment_intent_id", value: paymentIntent.id },
        ],
      });

      res.json({
        clientSecret: paymentIntent.client_secret,
        orderId: wcOrder.id,
        amount: totalCents,
        currency: "eur",
      });
    } catch (error: any) {
      console.error("Stripe payment-intent error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/stripe/webhook", async (req: Request, res: Response) => {
    try {
      if (!stripe) {
        return res.status(503).json({ error: "Stripe non configurato" });
      }

      let event: Stripe.Event;
      const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

      if (webhookSecret) {
        const sig = req.headers["stripe-signature"] as string;
        try {
          const rawBody = (req as any).rawBody as Buffer;
          event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);
        } catch (err: any) {
          console.error("Stripe webhook signature error:", err.message);
          return res.status(400).json({ error: "Webhook signature invalida" });
        }
      } else {
        event = req.body as Stripe.Event;
      }

      if (event.type === "payment_intent.succeeded") {
        const pi = event.data.object as Stripe.PaymentIntent;
        const wcOrderId = pi.metadata?.wc_order_id;
        if (wcOrderId) {
          try {
            const updatedOrder = await wcPut(`/orders/${wcOrderId}`, { status: "processing", set_paid: true });
            console.log(`Stripe webhook: order ${wcOrderId} → processing`);
            const customerId = updatedOrder?.customer_id || 0;
            const orderTotal = parseFloat(updatedOrder?.total || "0");
            if (customerId > 0 && orderTotal > 0) {
              const loyaltyCode = (updatedOrder?.meta_data || []).find((m: any) => m.key === "_loyalty_code")?.value;
              if (loyaltyCode) {
                await markRedemptionUsed(loyaltyCode, parseInt(wcOrderId));
              }
              await assignLoyaltyPoints(parseInt(wcOrderId), customerId, orderTotal, "pending", "stripe");
            }
          } catch (e: any) {
            console.error("Stripe webhook WC update error:", e.message);
          }
        }
      } else if (event.type === "payment_intent.payment_failed") {
        const pi = event.data.object as Stripe.PaymentIntent;
        const wcOrderId = pi.metadata?.wc_order_id;
        if (wcOrderId) {
          try {
            await wcPut(`/orders/${wcOrderId}`, { status: "failed" });
            console.log(`Stripe webhook: order ${wcOrderId} → failed`);
          } catch (e: any) {
            console.error("Stripe webhook WC update error:", e.message);
          }
        }
      }

      res.json({ received: true });
    } catch (error: any) {
      console.error("Stripe webhook error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  // ── WC WEBHOOKS (order status changes) ───────────────────────────────────────

  app.post("/api/wc-webhook/order-completed", async (req: Request, res: Response) => {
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
          const loyaltyCode = (order.meta_data || []).find((m: any) => m.key === "_loyalty_code")?.value;
          if (loyaltyCode) {
            await markRedemptionUsed(loyaltyCode, orderId);
          }
          const orderPaymentMethod = order.payment_method || "";
          await assignLoyaltyPoints(orderId, customerId, orderTotal, "confirmed", orderPaymentMethod);
        }
      }
      res.json({ received: true });
    } catch (error: any) {
      console.error("WC order-completed webhook error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/wc-webhook/order-cancelled", async (req: Request, res: Response) => {
    try {
      const order = req.body;
      if (!order || !order.id) return res.json({ received: true });
      await cancelLoyaltyPoints(parseInt(order.id));
      res.json({ received: true });
    } catch (error: any) {
      console.error("WC order-cancelled webhook error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  registerLoyaltyRoutes(app);

  // ── SUPPORT TICKETS ──────────────────────────────────────────────────────────

  app.post("/api/tickets", async (req: Request, res: Response) => {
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

      const userMsgResult = await pool.query(
        `INSERT INTO ticket_messages (ticket_id, sender_type, sender_name, message)
         VALUES ($1, 'user', $2, $3) RETURNING *`,
        [ticket.id, customer_name || "Utente", message.trim()]
      );

      // Respond immediately — AI runs in the background
      res.json({ success: true, ticket, message: userMsgResult.rows[0] });

      // Background: AI generation + push notification (fire-and-forget)
      (async () => {
        try {
          const autoReplyCheck = await pool.query('SELECT auto_reply_enabled FROM ai_settings ORDER BY id LIMIT 1');
          const autoReplyEnabled = autoReplyCheck.rows.length === 0 || autoReplyCheck.rows[0].auto_reply_enabled !== false;
          let aiReplyGenerated = false;
          if (autoReplyEnabled) {
            const { generateTicketReply } = await import('./ai-service');
            const trustedCustomerId = ticket.customer_id ? parseInt(String(ticket.customer_id)) : null;
            const trustedOrderId = ticket.order_id ? parseInt(String(ticket.order_id)) : null;
            const aiReply = await generateTicketReply(
              {
                subject: subject.trim(),
                category: cat,
                customerName: customer_name || "Utente",
                customerEmail: ticket.customer_email,
                orderNumber: ticket.order_number || null,
                customerId: trustedCustomerId,
                orderId: trustedOrderId,
              },
              message.trim(),
              pool
            );
            if (aiReply) {
              const suggestClose = aiReply.includes('[SUGGEST_CLOSE]');
              const escalateMatch = aiReply.match(/\[ESCALATE:\s*([^\]]{1,80})\]/);
              const escalationReason = escalateMatch ? escalateMatch[1].trim() : null;
              const cleanedReply = aiReply
                .replace(/\[SUGGEST_CLOSE\]/g, '')
                .replace(/\[ESCALATE:[^\]]*\]/g, '')
                .trimEnd();
              await pool.query(
                `INSERT INTO ticket_messages (ticket_id, sender_type, sender_name, message)
                 VALUES ($1, 'ai', 'Assistente AI', $2)`,
                [ticket.id, cleanedReply]
              );
              if (escalationReason) {
                await pool.query(
                  `UPDATE support_tickets SET status = 'waiting_for_customer', updated_at = NOW()${suggestClose ? ', ai_close_suggested = true' : ''}, escalated_to_human = true, escalation_reason = $2, priority = 'urgent' WHERE id = $1`,
                  [ticket.id, escalationReason]
                );
              } else {
                await pool.query(
                  `UPDATE support_tickets SET status = 'waiting_for_customer', updated_at = NOW()${suggestClose ? ', ai_close_suggested = true' : ''} WHERE id = $1`,
                  [ticket.id]
                );
              }
              aiReplyGenerated = true;
            }
          }
          if (customer_id) {
            const tokensResult = await pool.query(
              `SELECT token FROM push_tokens WHERE customer_id = $1`,
              [customer_id]
            );
            const validTokens = tokensResult.rows
              .map((r: any) => r.token)
              .filter((t: string) => expoServer.isExpoPushToken(t));
            if (validTokens.length > 0) {
              const notifBody = aiReplyGenerated
                ? `Il tuo ticket "${subject.trim()}" ha ricevuto una risposta automatica. Controlla i dettagli nell'app!`
                : `Il tuo ticket "${subject.trim()}" è stato ricevuto. Ti risponderemo al più presto!`;
              const msgs = validTokens.map((token: string) => ({
                to: token,
                sound: 'default' as const,
                title: 'Ticket ricevuto',
                body: notifBody,
                data: { type: 'ticket_created', ticketId: String(ticket.id) },
              }));
              const chunks = expoServer.chunkPushNotifications(msgs);
              for (const chunk of chunks) {
                await expoServer.sendPushNotificationsAsync(chunk).catch(() => {});
              }
            }
          }
        } catch (bgError) {
          console.error('Background AI/notification error (ticket creation):', bgError);
        }
      })();
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/tickets", async (req: Request, res: Response) => {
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
          [parseInt(customer_id as string)]
        );
      } else {
        result = await pool.query(
          `SELECT st.*,
             (SELECT tm.sender_type FROM ticket_messages tm WHERE tm.ticket_id = st.id ORDER BY tm.created_at DESC LIMIT 1) AS last_sender_type,
             (SELECT tm.created_at FROM ticket_messages tm WHERE tm.ticket_id = st.id ORDER BY tm.created_at DESC LIMIT 1) AS last_message_at
           FROM support_tickets st
           WHERE st.customer_email = $1
           ORDER BY st.updated_at DESC`,
          [(email as string).toLowerCase().trim()]
        );
      }
      res.json(result.rows);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/tickets/:id", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { customer_id, email } = req.query;

      const ticketResult = await pool.query(`SELECT * FROM support_tickets WHERE id = $1`, [id]);
      if (ticketResult.rows.length === 0) {
        return res.status(404).json({ error: "Ticket non trovato" });
      }
      const ticket = ticketResult.rows[0];

      if (customer_id && ticket.customer_id !== parseInt(customer_id as string)) {
        return res.status(403).json({ error: "Non autorizzato" });
      }
      if (email && ticket.customer_email !== (email as string).toLowerCase().trim()) {
        return res.status(403).json({ error: "Non autorizzato" });
      }

      const messagesResult = await pool.query(
        `SELECT * FROM ticket_messages WHERE ticket_id = $1 ORDER BY created_at ASC`,
        [id]
      );
      res.json({ ...ticket, messages: messagesResult.rows });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/tickets/:id/messages", async (req: Request, res: Response) => {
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
        return res.status(400).json({ error: "Il ticket è chiuso" });
      }

      if (customer_id && ticket.customer_id !== parseInt(customer_id as string)) {
        return res.status(403).json({ error: "Non autorizzato" });
      }
      if (email && ticket.customer_email !== (email as string).toLowerCase().trim()) {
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

      // Respond immediately — AI runs in the background
      res.json({ success: true, message: msgResult.rows[0] });

      // Background: AI generation + push notification (fire-and-forget)
      (async () => {
        try {
          const autoReplyCheck = await pool.query('SELECT auto_reply_enabled FROM ai_settings ORDER BY id LIMIT 1');
          const autoReplyEnabled = autoReplyCheck.rows.length === 0 || autoReplyCheck.rows[0].auto_reply_enabled !== false;
          if (!autoReplyEnabled) return;

          const historyResult = await pool.query(
            `SELECT sender_type, message FROM ticket_messages WHERE ticket_id = $1 ORDER BY created_at ASC`,
            [id]
          );
          const normalizeSenderRole = (senderType: string): 'user' | 'ai' | 'operator' => {
            if (senderType === 'user') return 'user';
            if (senderType === 'ai') return 'ai';
            return 'operator';
          };
          const conversationHistory = historyResult.rows.map((m: any) => ({
            role: normalizeSenderRole(m.sender_type),
            content: m.message,
          }));
          const { generateTicketReply } = await import('./ai-service');
          const trustedCustomerId = ticket.customer_id ? parseInt(String(ticket.customer_id)) : null;
          const trustedOrderId = ticket.order_id ? parseInt(String(ticket.order_id)) : null;
          const aiReply = await generateTicketReply(
            {
              subject: ticket.subject,
              category: ticket.category,
              customerName: ticket.customer_name,
              customerEmail: ticket.customer_email,
              orderNumber: ticket.order_number || null,
              customerId: trustedCustomerId,
              orderId: trustedOrderId,
              conversationHistory,
            },
            message.trim(),
            pool
          );
          if (aiReply) {
            const suggestClose = aiReply.includes('[SUGGEST_CLOSE]');
            const escalateMatch = aiReply.match(/\[ESCALATE:\s*([^\]]{1,80})\]/);
            const escalationReason = escalateMatch ? escalateMatch[1].trim() : null;
            const cleanedReply = aiReply
              .replace(/\[SUGGEST_CLOSE\]/g, '')
              .replace(/\[ESCALATE:[^\]]*\]/g, '')
              .trimEnd();
            await pool.query(
              `INSERT INTO ticket_messages (ticket_id, sender_type, sender_name, message)
               VALUES ($1, 'ai', 'Assistente AI', $2)`,
              [id, cleanedReply]
            );
            if (escalationReason) {
              await pool.query(
                `UPDATE support_tickets SET status = 'waiting_for_customer', updated_at = NOW()${suggestClose ? ', ai_close_suggested = true' : ''}, escalated_to_human = true, escalation_reason = $2, priority = 'urgent' WHERE id = $1`,
                [id, escalationReason]
              );
            } else {
              await pool.query(
                `UPDATE support_tickets SET status = 'waiting_for_customer', updated_at = NOW()${suggestClose ? ', ai_close_suggested = true' : ''} WHERE id = $1`,
                [id]
              );
            }
            if (ticket.customer_id) {
              const tokensResult = await pool.query(
                `SELECT token FROM push_tokens WHERE customer_id = $1`,
                [ticket.customer_id]
              );
              const validTokens = tokensResult.rows
                .map((r: any) => r.token)
                .filter((t: string) => expoServer.isExpoPushToken(t));
              if (validTokens.length > 0) {
                const pushMsgs = validTokens.map((token: string) => ({
                  to: token,
                  sound: 'default' as const,
                  title: 'Nuova risposta al tuo ticket',
                  body: `Il tuo ticket "${ticket.subject}" ha ricevuto una risposta. Controlla nell'app!`,
                  data: { type: 'ticket_reply', ticketId: String(id) },
                }));
                const chunks = expoServer.chunkPushNotifications(pushMsgs);
                for (const chunk of chunks) {
                  await expoServer.sendPushNotificationsAsync(chunk).catch(() => {});
                }
              }
            }
          }
        } catch (bgError) {
          console.error('Background AI/notification error (message reply):', bgError);
        }
      })();
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ─── Ticket close / dismiss-close suggestion ─────────────────────────────────

  app.post("/api/tickets/:id/close", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { customer_id, email } = req.body;
      if (!customer_id && !email) {
        return res.status(401).json({ error: "Autenticazione richiesta" });
      }
      const ticketResult = await pool.query(`SELECT * FROM support_tickets WHERE id = $1`, [id]);
      if (ticketResult.rows.length === 0) return res.status(404).json({ error: "Ticket non trovato" });
      const ticket = ticketResult.rows[0];
      if (ticket.status === 'closed') return res.status(400).json({ error: "Il ticket è già chiuso" });
      if (customer_id && ticket.customer_id !== parseInt(customer_id as string)) {
        return res.status(403).json({ error: "Non autorizzato" });
      }
      if (email && ticket.customer_email !== (email as string).toLowerCase().trim()) {
        return res.status(403).json({ error: "Non autorizzato" });
      }
      await pool.query(
        `UPDATE support_tickets SET status = 'closed', ai_close_suggested = false, updated_at = NOW() WHERE id = $1`,
        [id]
      );
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/tickets/:id/dismiss-close", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { customer_id, email } = req.body;
      if (!customer_id && !email) {
        return res.status(401).json({ error: "Autenticazione richiesta" });
      }
      const ticketResult = await pool.query(`SELECT * FROM support_tickets WHERE id = $1`, [id]);
      if (ticketResult.rows.length === 0) return res.status(404).json({ error: "Ticket non trovato" });
      const ticket = ticketResult.rows[0];
      if (customer_id && ticket.customer_id !== parseInt(customer_id as string)) {
        return res.status(403).json({ error: "Non autorizzato" });
      }
      if (email && ticket.customer_email !== (email as string).toLowerCase().trim()) {
        return res.status(403).json({ error: "Non autorizzato" });
      }
      await pool.query(
        `UPDATE support_tickets SET ai_close_suggested = false, updated_at = NOW() WHERE id = $1`,
        [id]
      );
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // ─────────────────────────────────────────────────────────────────────────────

  const httpServer = createServer(app);

  startBackInStockChecker();
  startCacheStatsLogger();
  warmServerCache();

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

    const productIds = [...new Set(pendingItems.rows.map((r: any) => r.product_id))];

    const productStatuses: Record<number, string> = {};
    for (let i = 0; i < productIds.length; i += 10) {
      const batch = productIds.slice(i, i + 10);
      try {
        const { data } = await wcFetch("/products", {
          include: batch.join(","),
          per_page: "10",
        });
        for (const p of data) {
          productStatuses[p.id] = p.stock_status;
        }
      } catch (e: any) {
        console.error("Back-in-stock WC fetch error:", e.message);
      }
    }

    const restockedProducts = productIds.filter(
      (pid) => productStatuses[pid] === "instock" || productStatuses[pid] === "onbackorder"
    );

    if (restockedProducts.length === 0) return;

    for (const productId of restockedProducts) {
      const watchers = pendingItems.rows.filter((r: any) => r.product_id === productId);
      const customerIds = watchers.map((w: any) => w.customer_id);
      const productName = watchers[0]?.product_name || "Prodotto";

      const tokensResult = await pool.query(
        `SELECT token FROM push_tokens WHERE customer_id = ANY($1)`,
        [customerIds]
      );

      const validTokens = tokensResult.rows
        .map((r: any) => r.token)
        .filter((t: string) => Expo.isExpoPushToken(t));

      if (validTokens.length > 0) {
        const messages: ExpoPushMessage[] = validTokens.map((token: string) => ({
          to: token,
          sound: "default" as const,
          title: "Tornato disponibile!",
          body: `${productName} è tornato disponibile!`,
          data: { type: "back_in_stock", productId, screen: `/product/${productId}` },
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
  } catch (error: any) {
    console.error("Back-in-stock checker error:", error.message);
  } finally {
    try {
      await client.query("SELECT pg_advisory_unlock(42424242)");
    } catch {}
    client.release();
  }
}

function startBackInStockChecker() {
  setTimeout(() => checkBackInStock(), 60000);
  setInterval(() => checkBackInStock(), 30 * 60 * 1000);
  console.log("Back-in-stock checker started (runs every 30 minutes)");
}

function startCacheStatsLogger() {
  setInterval(() => {
    const total = wcCacheHits + wcCacheMisses;
    if (total === 0) return;
    const hitRate = ((wcCacheHits / total) * 100).toFixed(1);
    console.log(`[WC Cache] hits=${wcCacheHits} misses=${wcCacheMisses} rate=${hitRate}% entries=${wcCache.size}`);
    wcCacheHits = 0;
    wcCacheMisses = 0;
  }, 5 * 60 * 1000);
}

function warmServerCache() {
  setTimeout(async () => {
    const base = { page: "1", status: "publish", _fields: PRODUCT_LIST_FIELDS };
    const productQueries: Array<Record<string, string>> = [
      { ...base, per_page: "10", orderby: "date", order: "desc" },
      { ...base, per_page: "10", on_sale: "true" },
      { ...base, per_page: "10", orderby: "popularity", order: "desc" },
      { ...base, per_page: "20", stock_status: "onbackorder", orderby: "date", order: "desc" },
    ];

    for (const params of productQueries) {
      try {
        const key = wcCacheKey("/products", params);
        if (!wcCacheGet(key)) {
          const result = await wcFetch("/products", params);
          wcCacheSet(key, result, PRODUCT_LIST_TTL);
        }
      } catch {}
    }

    try {
      const catParams = { per_page: "100", hide_empty: "true", orderby: "count", order: "desc" };
      const catCacheKey = wcCacheKey("/products/categories", { ...catParams, include_hidden: "false" });
      if (!wcCacheGet(catCacheKey)) {
        const { data } = await wcFetch("/products/categories", { ...catParams, _fields: CATEGORY_FIELDS });
        let hiddenIds: number[] = [];
        try {
          const result = await pool.query("SELECT value FROM app_settings WHERE key = 'hidden_categories'");
          if (result.rows.length > 0) {
            const val = result.rows[0].value;
            const parsed = Array.isArray(val) ? val : (typeof val === "string" ? JSON.parse(val) : []);
            hiddenIds = Array.isArray(parsed) ? parsed.map(Number) : [];
          }
        } catch {}
        const filtered = hiddenIds.length > 0 ? data.filter((c: any) => !hiddenIds.includes(c.id)) : data;
        wcCacheSet(catCacheKey, filtered, CATEGORIES_TTL);
      }
    } catch {}

    console.log(`[WC Cache] Server cache warmed (${wcCache.size} entries)`);
  }, 3000);
}
