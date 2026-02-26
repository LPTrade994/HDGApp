import type { Express, Request, Response } from "express";
import { createServer, type Server } from "node:http";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { pool } from "./db";

const WC_BASE_URL = (process.env.WC_STORE_URL || "https://hdgaming.it") + "/wp-json/wc/v3";
const WC_KEY = process.env.WC_CONSUMER_KEY || "";
const WC_SECRET = process.env.WC_CONSUMER_SECRET || "";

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
      const result = await wcFetch("/products", params);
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

  app.get("/api/products/:id", async (req: Request, res: Response) => {
    try {
      const { data } = await wcFetch(`/products/${req.params.id}`);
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
      const { data } = await wcFetch("/products/categories", params);

      if (req.query.include_hidden === '1') {
        res.json(data);
        return;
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
      res.json(data);
    } catch (error: any) {
      console.error("Order detail error:", error.message);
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
      ];

      const enabledGateways = gateways
        .filter((g: any) => g.enabled === true && !HIDDEN_GATEWAYS.includes(g.id) && g.title)
        .map((g: any) => ({
          id: g.id,
          title: g.id === 'cheque' ? 'Ritiro in sede' : g.title,
          description: g.id === 'cheque'
            ? 'Ritira il tuo ordine direttamente presso la nostra sede.'
            : (g.description || '').replace(/<[^>]*>/g, ''),
          order: GATEWAY_ORDER[g.id] ?? 50,
        }));

      enabledGateways.sort((a: any, b: any) => a.order - b.order);
      res.json(enabledGateways);
    } catch (error: any) {
      console.error("Payment gateways error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/orders", async (req: Request, res: Response) => {
    try {
      const order = await wcPost("/orders", req.body);
      res.json(order);
    } catch (error: any) {
      console.error("Create order error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
