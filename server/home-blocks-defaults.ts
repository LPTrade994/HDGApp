export const DEFAULT_HOME_BLOCKS_CONFIG = [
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
