import { pool } from './db';
import { Expo, type ExpoPushMessage } from 'expo-server-sdk';

const expo = new Expo();

const EXPIRY_MESSAGE =
  'Non abbiamo ricevuto risposta entro i termini previsti. Il ticket viene chiuso automaticamente. ' +
  'Siamo sempre disponibili se hai bisogno di ulteriore assistenza — puoi aprire un nuovo ticket in qualsiasi momento.\n\n' +
  'Il team di HDGaming.it';

async function runExpiryCheck() {
  const client = await pool.connect();
  try {
    const settingsRes = await client.query(
      `SELECT ticket_expiry_days FROM ai_settings ORDER BY id LIMIT 1`
    );
    const expiryDays = parseInt(settingsRes.rows[0]?.ticket_expiry_days ?? 7);
    if (!Number.isFinite(expiryDays) || expiryDays < 1) return;

    const expiredRes = await client.query(`
      SELECT t.id, t.customer_email, t.customer_name, t.subject, t.customer_id
      FROM support_tickets t
      WHERE t.status = 'waiting_for_customer'
        AND t.updated_at < NOW() - ($1 || ' days')::INTERVAL
    `, [expiryDays]);

    if (expiredRes.rows.length === 0) return;

    console.log(`[ticket-expiry] Chiusura di ${expiredRes.rows.length} ticket scaduti (>${expiryDays}gg senza risposta)`);

    for (const ticket of expiredRes.rows) {
      await client.query(`BEGIN`);
      try {
        await client.query(
          `INSERT INTO ticket_messages (ticket_id, sender_type, sender_name, message, created_at)
           VALUES ($1, 'ai', 'Assistente HDGaming', $2, NOW())`,
          [ticket.id, EXPIRY_MESSAGE]
        );

        await client.query(
          `UPDATE support_tickets
           SET status = 'closed', ai_close_suggested = false, updated_at = NOW()
           WHERE id = $1`,
          [ticket.id]
        );

        await client.query(`COMMIT`);
        console.log(`[ticket-expiry] Ticket #${ticket.id} chiuso per inattività`);

        sendExpiryPushNotification(ticket).catch(err =>
          console.error(`[ticket-expiry] Push error ticket #${ticket.id}:`, err)
        );
      } catch (err) {
        await client.query(`ROLLBACK`);
        console.error(`[ticket-expiry] Errore chiusura ticket #${ticket.id}:`, err);
      }
    }
  } catch (err) {
    console.error('[ticket-expiry] Errore runExpiryCheck:', err);
  } finally {
    client.release();
  }
}

async function sendExpiryPushNotification(ticket: { id: number; customer_id: number | null; customer_email: string; customer_name: string }) {
  if (!ticket.customer_id) return;
  const tokensRes = await pool.query(
    `SELECT token FROM push_tokens WHERE customer_id = $1`,
    [ticket.customer_id]
  );

  const validTokens = tokensRes.rows
    .map((r: any) => r.token)
    .filter((t: string) => Expo.isExpoPushToken(t));

  if (validTokens.length === 0) return;

  const messages: ExpoPushMessage[] = validTokens.map((token: string) => ({
    to: token,
    sound: 'default' as const,
    title: 'Ticket chiuso automaticamente',
    body: `Il ticket "${ticket.id}" è stato chiuso per inattività. Riaprilo se hai ancora bisogno di aiuto.`,
    data: { screen: 'support', ticket_id: ticket.id },
  }));

  const chunks = expo.chunkPushNotifications(messages);
  const invalidTokens: string[] = [];

  for (const chunk of chunks) {
    try {
      const tickets = await expo.sendPushNotificationsAsync(chunk);
      for (let i = 0; i < tickets.length; i++) {
        const t = tickets[i];
        if (t.status === 'error' && t.details?.error === 'DeviceNotRegistered') {
          invalidTokens.push(chunk[i].to as string);
        }
      }
    } catch (e) {
      console.error('[ticket-expiry] Push chunk error:', e);
    }
  }

  if (invalidTokens.length > 0) {
    await pool.query(`DELETE FROM push_tokens WHERE token = ANY($1)`, [invalidTokens]);
  }
}

export function startTicketExpiryChecker() {
  const INTERVAL_MS = 60 * 60 * 1000;
  runExpiryCheck();
  setInterval(runExpiryCheck, INTERVAL_MS);
  console.log('Ticket expiry checker started (runs every hour)');
}
