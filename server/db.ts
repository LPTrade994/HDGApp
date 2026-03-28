import pg from 'pg';

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});

export async function initDatabase() {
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

    const adminCheck = await client.query('SELECT COUNT(*) FROM admin_users');
    if (parseInt(adminCheck.rows[0].count) === 0) {
      const bcrypt = await import('bcryptjs');
      const hash = await bcrypt.hash('admin', 10);
      await client.query(
        'INSERT INTO admin_users (username, password_hash) VALUES ($1, $2)',
        ['admin', hash]
      );
      console.log('Default admin created: admin / admin');
    }

    const settingsDefaults: Record<string, any> = {
      free_shipping_threshold: { value: 39.99 },
      shipping_cutoff_hour: { value: 15 },
      about_text: { 
        title: 'HDGaming.it',
        subtitle: 'Il tuo negozio di gaming di fiducia',
        description: 'HDGaming.it è il punto di riferimento per tutti gli appassionati di gaming in Italia. Offriamo una vasta selezione di videogiochi, console, accessori, carte collezionabili e molto altro, con prezzi competitivi e un servizio clienti dedicato.',
        description2: 'La nostra missione è rendere il gaming accessibile a tutti, offrendo prodotti originali e garantiti, spedizioni rapide e un\'esperienza d\'acquisto semplice e sicura.'
      },
      contact_info: {
        email: 'info@hdgaming.it',
        website: 'https://hdgaming.it',
        whatsapp: '',
        phone: '',
      },
      social_links: {
        instagram: 'https://instagram.com/hdgaming.it',
        facebook: 'https://facebook.com/hdgaming.it',
        tiktok: 'https://tiktok.com/@hdgaming.it',
      },
      promo_banner: {
        enabled: false,
        text: '',
        link: '',
      },
      flash_offer_section: {
        enabled: true,
        title: 'Sconti Esclusivi',
        subtitle: 'Prezzi tagliati su centinaia di titoli',
        cta_text: 'Vedi tutte le offerte',
        link_type: 'sale',
        link_value: '',
      },
    };

    const defaultHomeBlocks = [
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
        badge: 'SELEZIONE DEL MESE', title: 'Gioca al Massimo Livello',
        subtitle: 'Console, accessori e giochi premium', cta_text: 'Esplora ora', link_type: 'sale', link_value: '',
      }},
      { key: 'offers', type: 'product_carousel', label: 'Offerte', visible: true, core: true, config: { carousel_key: 'offers' } },
      { key: 'flash_offer', type: 'flash_offer', label: 'Banner Offerta Flash', visible: true, core: true, config: {
        title: 'Sconti Esclusivi', subtitle: 'Prezzi tagliati su centinaia di titoli',
        cta_text: 'Vedi tutte le offerte', link_type: 'sale', link_value: '',
      }},
      { key: 'preorder', type: 'product_carousel', label: 'Pre-ordini', visible: true, core: true, config: { carousel_key: 'preorder' } },
      { key: 'incoming', type: 'product_carousel', label: 'In arrivo', visible: true, core: true, config: { carousel_key: 'incoming' } },
      { key: 'mini_product_grid', type: 'mini_product_grid', label: 'Mini Griglia Prodotti', visible: true, core: true, config: {} },
      { key: 'popular', type: 'product_carousel', label: 'Più Venduti', visible: true, core: true, config: { carousel_key: 'popular' } },
      { key: 'recommended', type: 'product_carousel', label: 'Consigliati per te', visible: true, core: true, config: { carousel_key: 'recommended' } },
      { key: 'recent', type: 'product_carousel', label: 'Visti di Recente', visible: true, core: true, config: { carousel_key: 'recent' } },
    ];
    await client.query(
      `INSERT INTO app_settings (key, value) VALUES ('home_blocks', $1) ON CONFLICT (key) DO NOTHING`,
      [JSON.stringify(defaultHomeBlocks)]
    );

    for (const [key, value] of Object.entries(settingsDefaults)) {
      await client.query(
        `INSERT INTO app_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING`,
        [key, JSON.stringify(value)]
      );
    }

    const bannerCheck = await client.query('SELECT COUNT(*) FROM slider_banners');
    if (parseInt(bannerCheck.rows[0].count) === 0) {
      await client.query(
        `INSERT INTO slider_banners (title, subtitle, button_text, link_type, link_value, sort_order) VALUES
          ('SPEDIZIONE GRATUITA', 'Per ordini oltre 39,99 €', 'Acquista ora', 'search', '', 0),
          ('NUOVI ARRIVI', 'Scopri le ultime novità', 'Scopri', 'search', 'date', 1)`
      );
    }

    const faqCheck = await client.query('SELECT COUNT(*) FROM faq_items');
    if (parseInt(faqCheck.rows[0].count) === 0) {
      await client.query(
        `INSERT INTO faq_items (question, answer, sort_order) VALUES
          ('Come posso tracciare il mio ordine?', 'Puoi controllare lo stato del tuo ordine nella sezione "I miei ordini" del tuo profilo. Riceverai anche notifiche sugli aggiornamenti.', 0),
          ('Quali sono i tempi di spedizione?', 'I prodotti disponibili vengono spediti in 1-3 giorni lavorativi. Per i pre-ordini, la spedizione avviene dopo la data di rilascio ufficiale.', 1),
          ('Come posso effettuare un reso?', 'Hai 14 giorni dalla ricezione del prodotto per richiedere un reso. Contattaci via email per avviare la procedura.', 2),
          ('La spedizione è gratuita?', 'Sì, la spedizione è gratuita per ordini superiori a 39,99€. Per ordini inferiori, il costo è di 5,99€.', 3)`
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

    const loyaltySettingsCheck = await client.query('SELECT COUNT(*) FROM loyalty_settings');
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
      ALTER TABLE support_tickets ADD COLUMN IF NOT EXISTS ai_close_suggested BOOLEAN DEFAULT false;
      ALTER TABLE support_tickets ADD COLUMN IF NOT EXISTS escalated_to_human BOOLEAN DEFAULT false;
      ALTER TABLE support_tickets ADD COLUMN IF NOT EXISTS escalation_reason TEXT DEFAULT NULL;

      -- Support 'ai' sender_type and 'waiting_for_customer' status (no ALTER needed, columns are TEXT)
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS ai_settings (
        id SERIAL PRIMARY KEY,
        auto_reply_enabled BOOLEAN NOT NULL DEFAULT true,
        system_prompt_extra TEXT NOT NULL DEFAULT '',
        policy_shipping TEXT NOT NULL DEFAULT 'Spedizione gratuita per ordini superiori a 39,99€. Per ordini inferiori il costo è 5,99€. I prodotti disponibili vengono spediti in 1-3 giorni lavorativi dalla conferma dell''ordine. Per i pre-ordini la spedizione avviene nella data di rilascio ufficiale o nei giorni immediatamente successivi.',
        policy_returns TEXT NOT NULL DEFAULT 'Il cliente ha 14 giorni di tempo dalla ricezione del prodotto per richiedere un reso. Il prodotto deve essere integro, nella confezione originale e non utilizzato. Per avviare un reso il cliente deve contattare il supporto tramite ticket o email a info@hdgaming.it indicando il numero d''ordine. Il rimborso viene elaborato entro 5-10 giorni lavorativi dalla ricezione del reso.',
        policy_payments TEXT NOT NULL DEFAULT 'HDGaming.it accetta pagamenti tramite carta di credito/debito (Visa, Mastercard, American Express), PayPal e altri metodi sicuri gestiti da Stripe. I pagamenti sono protetti da crittografia SSL. Non vengono conservati dati di pagamento sui nostri server.',
        policy_warranty TEXT NOT NULL DEFAULT 'Tutti i prodotti venduti da HDGaming.it sono originali e coperti dalla garanzia legale di 2 anni prevista dalla normativa europea. In caso di prodotto difettoso il cliente deve contattare il supporto entro i termini di garanzia. Per prodotti con garanzia del produttore, HDGaming.it assiste il cliente nel processo di reclamo.',
        max_retry_attempts INT NOT NULL DEFAULT 4,
        ticket_expiry_days INT NOT NULL DEFAULT 7,
        updated_at TIMESTAMP DEFAULT NOW()
      );
    `);
    await client.query(`
      ALTER TABLE ai_settings ADD COLUMN IF NOT EXISTS ticket_expiry_days INT NOT NULL DEFAULT 7;
    `);

    const aiSettingsCheck = await client.query('SELECT COUNT(*) FROM ai_settings');
    if (parseInt(aiSettingsCheck.rows[0].count) === 0) {
      await client.query(`INSERT INTO ai_settings DEFAULT VALUES`);
    }

    const featuredCheck = await client.query('SELECT COUNT(*) FROM featured_categories');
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

    console.log('Database initialized successfully');
  } finally {
    client.release();
  }
}

export { pool };
