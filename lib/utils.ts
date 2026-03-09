export function decodeHtml(html: string): string {
  return html
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#8211;/g, '–')
    .replace(/&#8217;/g, "'")
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]*>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const CATEGORIES_ICONS: Record<string, string> = {
  'ps5': 'logo-playstation',
  'ps4': 'logo-playstation',
  'xbox': 'logo-xbox',
  'switch': 'game-controller',
  'nintendo': 'game-controller',
  'pc': 'desktop',
  'informatica': 'laptop',
  'elettronica': 'flash',
  'accessori': 'headset',
  'controllers': 'game-controller-outline',
  'merchandising': 'gift',
  'trading': 'layers',
  'consoles': 'tv-outline',
  'console': 'tv-outline',
  'telefonia': 'phone-portrait',
  'foto': 'camera',
  'videogiochi': 'game-controller-outline',
  'giochi': 'game-controller-outline',
};

export function getCategoryIcon(slug: string): string {
  const lower = (slug || '').toLowerCase();
  for (const [key, icon] of Object.entries(CATEGORIES_ICONS)) {
    if (lower.includes(key)) return icon;
  }
  return 'grid-outline';
}
