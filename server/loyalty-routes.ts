import type { Express, Request, Response } from "express";
import { pool } from "./db";
import crypto from "node:crypto";

function generateRedemptionCode(): string {
  return crypto.randomBytes(4).toString("hex").toUpperCase();
}

function generateCardNumber(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const code = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]);
  return "HD" + code.join("");
}

export async function isCustomerSubscribed(customerId: number): Promise<boolean> {
  const result = await pool.query(
    `SELECT id FROM loyalty_cards WHERE customer_id = $1 AND active = true LIMIT 1`,
    [customerId]
  );
  return result.rows.length > 0;
}

const PAYMENT_METHOD_ALIASES: Record<string, string[]> = {
  stripe: ["stripe", "stripe_cc", "stripe_card", "card"],
  apple_pay: ["apple_pay", "applepay", "stripe_apple_pay"],
  google_pay: ["google_pay", "googlepay", "stripe_google_pay"],
};

function isPaymentMethodEligible(paymentMethod: string, eligible: string[]): boolean {
  if (!paymentMethod) return false;
  const pm = paymentMethod.toLowerCase();
  if (eligible.includes("all")) return true;
  for (const method of eligible) {
    const aliases = PAYMENT_METHOD_ALIASES[method] || [method];
    if (aliases.some(a => pm.includes(a))) return true;
  }
  return false;
}

const redeemRateLimit = new Map<number, { count: number; resetAt: number }>();

function checkRedeemRateLimit(customerId: number): boolean {
  const now = Date.now();
  const entry = redeemRateLimit.get(customerId);
  if (!entry || entry.resetAt < now) {
    redeemRateLimit.set(customerId, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 5) return false;
  entry.count++;
  return true;
}

async function getLoyaltySettings(client: any) {
  const result = await client.query(`SELECT * FROM loyalty_settings ORDER BY id LIMIT 1`);
  if (result.rows.length === 0) throw new Error("Loyalty settings not found");
  return result.rows[0];
}

export function registerLoyaltyRoutes(app: Express) {

  app.get("/api/loyalty/public-settings", async (req: Request, res: Response) => {
    try {
      const client = await pool.connect();
      try {
        const settings = await getLoyaltySettings(client);
        res.json({
          program_active: !!settings.program_active,
          points_per_euro: parseFloat(settings.points_per_euro),
          euro_per_point: parseFloat(settings.euro_per_point),
        });
      } finally {
        client.release();
      }
    } catch (error: any) {
      console.error("loyalty public-settings error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/loyalty/subscribe", async (req: Request, res: Response) => {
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

      let cardNumber: string;
      let attempts = 0;
      do {
        cardNumber = generateCardNumber();
        const conflict = await pool.query(`SELECT id FROM loyalty_cards WHERE card_number = $1`, [cardNumber]);
        if (conflict.rows.length === 0) break;
        attempts++;
      } while (attempts < 10);

      const result = await pool.query(
        `INSERT INTO loyalty_cards (customer_id, card_number) VALUES ($1, $2) RETURNING *`,
        [customerId, cardNumber!]
      );

      // Assign welcome bonus points
      try {
        const settingsRow = await pool.query(`SELECT welcome_bonus FROM loyalty_settings ORDER BY id LIMIT 1`);
        const rawBonus = settingsRow.rows[0]?.welcome_bonus;
        const welcomeBonus = (rawBonus !== null && rawBonus !== undefined) ? parseInt(rawBonus) : 100;
        await pool.query(
          `INSERT INTO loyalty_points (customer_id, type, points, description, status)
           VALUES ($1, 'manual', $2, 'Bonus benvenuto – attivazione carta fedeltà', 'confirmed')`,
          [customerId, welcomeBonus]
        );
      } catch {}

      res.json({ subscribed: true, card: result.rows[0] });
    } catch (error: any) {
      console.error("loyalty subscribe error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/loyalty/balance", async (req: Request, res: Response) => {
    try {
      const customerId = parseInt(req.query.customer_id as string);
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
              min_points_redeem: settings.min_points_redeem,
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
            max_discount_per_order: parseFloat(settings.max_cashback_per_order),
          }
        });
      } finally {
        client.release();
      }
    } catch (error: any) {
      console.error("loyalty balance error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/loyalty/history", async (req: Request, res: Response) => {
    try {
      const customerId = parseInt(req.query.customer_id as string);
      if (!customerId || isNaN(customerId)) {
        return res.status(400).json({ error: "customer_id richiesto" });
      }
      const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
      const offset = parseInt(req.query.offset as string) || 0;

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
          redemptions: redemptions.rows,
        });
      } finally {
        client.release();
      }
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/loyalty/card", async (req: Request, res: Response) => {
    try {
      const customerId = parseInt(req.query.customer_id as string);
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
          const goldThreshold = settings.gold_threshold ?? 2000;
          const platinumThreshold = settings.platinum_threshold ?? 5000;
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
              require_subscription: settings.require_subscription !== false,
            },
            tiers: [
              { name: 'Bronzo', threshold: 0, multiplier_label: '1x', perks: 'Accumula punti su ogni acquisto' },
              { name: 'Argento', threshold: silverThreshold, multiplier_label: '1.2x', perks: 'Priorità nel supporto + 20% punti extra' },
              { name: 'Oro', threshold: goldThreshold, multiplier_label: '1.5x', perks: 'Accesso anticipato alle offerte + 50% punti extra' },
              { name: 'Platino', threshold: platinumThreshold, multiplier_label: '2x', perks: 'Vantaggi VIP, offerte dedicate e punti raddoppiati' },
            ],
            welcome_bonus: welcomeBonus,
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

        let level = 'Bronzo';
        let levelColor = '#CD7F32';
        if (totalEverEarned >= 5000) { level = 'Platino'; levelColor = '#E5E4E2'; }
        else if (totalEverEarned >= 2000) { level = 'Oro'; levelColor = '#FFD700'; }
        else if (totalEverEarned >= 500) { level = 'Argento'; levelColor = '#C0C0C0'; }

        const nextLevelThresholds = { 'Bronzo': 500, 'Argento': 2000, 'Oro': 5000, 'Platino': null };
        const nextThreshold = nextLevelThresholds[level as keyof typeof nextLevelThresholds];
        const progressToNext = nextThreshold ? Math.min(100, Math.round((totalEverEarned / nextThreshold) * 100)) : 100;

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
            require_subscription: settings.require_subscription !== false,
          }
        });
      } finally {
        client.release();
      }
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/loyalty/order-points", async (req: Request, res: Response) => {
    try {
      const orderId = parseInt(req.query.order_id as string);
      const customerId = parseInt(req.query.customer_id as string);
      if (!orderId || isNaN(orderId) || !customerId || isNaN(customerId)) {
        return res.status(400).json({ error: "order_id e customer_id richiesti" });
      }
      const cardCheck = await pool.query(
        `SELECT 1 FROM loyalty_cards WHERE customer_id = $1 LIMIT 1`,
        [customerId]
      );
      if (cardCheck.rows.length === 0) {
        return res.json({ points: 0, status: null });
      }
      const result = await pool.query(`
        SELECT points, status FROM loyalty_points
        WHERE order_id = $1 AND customer_id = $2 AND type = 'earn' AND status != 'cancelled'
        ORDER BY created_at DESC LIMIT 1
      `, [orderId, customerId]);
      if (result.rows.length === 0) {
        return res.json({ points: 0, status: null });
      }
      return res.json({ points: parseInt(result.rows[0].points), status: result.rows[0].status });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/loyalty/redeem", async (req: Request, res: Response) => {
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
          return res.status(400).json({ error: "Il programma fedeltà non è attivo" });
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
        const actualPointsUsed = finalDiscount < discountEuro
          ? Math.ceil(finalDiscount / parseFloat(settings.euro_per_point))
          : pointsToRedeem;

        const code = generateRedemptionCode() + "-" + generateRedemptionCode();
        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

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
          redemption: redemptionResult.rows[0],
        });
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    } catch (error: any) {
      console.error("loyalty redeem error:", error.message);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/loyalty/validate-code", async (req: Request, res: Response) => {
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
          return res.json({ valid: false, error: "Codice già utilizzato" });
        }

        if (new Date(redemption.expires_at) < new Date()) {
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
          code: redemption.code,
        });
      } finally {
        client.release();
      }
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
}

export async function assignLoyaltyPoints(
  orderId: number,
  customerId: number,
  orderTotal: number,
  status: 'pending' | 'confirmed' = 'pending',
  paymentMethod: string = 'stripe',
  adminOverride: boolean = false
) {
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

      const eligibleMethods: string[] = settings.eligible_payment_methods || ["stripe"];
      if (!isPaymentMethodEligible(paymentMethod, eligibleMethods)) {
        await client.query("ROLLBACK");
        console.log(`Loyalty: payment method '${paymentMethod}' not eligible for order ${orderId}`);
        return;
      }
    }

    const tierResult = await client.query(`
      SELECT COALESCE(SUM(CASE WHEN type = 'earn' AND status != 'cancelled' THEN ABS(points) ELSE 0 END), 0) AS total_ever_earned
      FROM loyalty_points
      WHERE customer_id = $1
    `, [customerId]);
    const totalEverEarned = parseInt(tierResult.rows[0]?.total_ever_earned || '0');
    let tierMultiplier = 1.0;
    if (totalEverEarned >= 5000) tierMultiplier = 2.0;
    else if (totalEverEarned >= 2000) tierMultiplier = 1.5;
    else if (totalEverEarned >= 500) tierMultiplier = 1.2;

    const points = Math.floor(orderTotal * parseFloat(settings.points_per_euro) * tierMultiplier);

    if (points > 0) {
      await client.query(`
        INSERT INTO loyalty_points (customer_id, order_id, type, points, description, status)
        VALUES ($1, $2, 'earn', $3, $4, $5)
      `, [customerId, orderId, points, `Punti per ordine #${orderId}`, status]);
    }

    await client.query("COMMIT");
    console.log(`Loyalty: assigned ${points} points for order ${orderId} (customer ${customerId}), status: ${status}, tier multiplier: ${tierMultiplier}x`);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(`Loyalty: error assigning points for order ${orderId}:`, err);
  } finally {
    client.release();
  }
}

export async function confirmLoyaltyPoints(orderId: number) {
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

export async function cancelLoyaltyPoints(orderId: number) {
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

export async function markRedemptionUsed(code: string, orderId: number) {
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
