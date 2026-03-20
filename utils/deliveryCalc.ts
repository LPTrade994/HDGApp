function getEasterMonday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  const easter = new Date(year, month - 1, day);
  const easterMonday = new Date(easter);
  easterMonday.setDate(easterMonday.getDate() + 1);
  const mm = String(easterMonday.getMonth() + 1).padStart(2, '0');
  const dd = String(easterMonday.getDate()).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

function getItalianHolidays(year: number): Set<string> {
  return new Set([
    `${year}-01-01`,
    `${year}-01-06`,
    getEasterMonday(year),
    `${year}-04-25`,
    `${year}-05-01`,
    `${year}-06-02`,
    `${year}-08-15`,
    `${year}-11-01`,
    `${year}-12-08`,
    `${year}-12-25`,
    `${year}-12-26`,
  ]);
}

function buildHolidaySet(referenceDate: Date): Set<string> {
  const year = referenceDate.getFullYear();
  const current = getItalianHolidays(year);
  const next = getItalianHolidays(year + 1);
  return new Set([...current, ...next]);
}

function toISODateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isWorkday(date: Date, holidays?: Set<string>): boolean {
  const day = date.getDay();
  if (day === 0 || day === 6) return false;
  const h = holidays ?? buildHolidaySet(date);
  return !h.has(toISODateString(date));
}

export function addWorkdays(from: Date, days: number): Date {
  const result = new Date(from);
  const holidays = buildHolidaySet(from);
  let added = 0;
  while (added < days) {
    result.setDate(result.getDate() + 1);
    if (isWorkday(result, holidays)) added++;
  }
  return result;
}

export function getNextWorkday(from: Date): Date {
  const result = new Date(from);
  const holidays = buildHolidaySet(from);
  result.setDate(result.getDate() + 1);
  while (!isWorkday(result, holidays)) {
    result.setDate(result.getDate() + 1);
  }
  return result;
}

export interface DeliveryZone {
  zone: string;
  minDays: number;
  maxDays: number;
}

export function getZoneFromCap(cap: string): DeliveryZone {
  if (!cap || cap.length < 2) return { zone: '', minDays: 1, maxDays: 3 };
  const num = parseInt(cap.substring(0, 2), 10);
  if (isNaN(num)) return { zone: '', minDays: 1, maxDays: 3 };

  if (num >= 0 && num <= 6) return { zone: 'Centro Italia', minDays: 2, maxDays: 3 };
  if (num >= 7 && num <= 9) return { zone: 'Isole', minDays: 4, maxDays: 5 };
  if (num >= 10 && num <= 49) return { zone: 'Nord Italia', minDays: 1, maxDays: 2 };
  if (num >= 50 && num <= 67) return { zone: 'Centro Italia', minDays: 2, maxDays: 3 };
  if ((num >= 70 && num <= 79) || (num >= 80 && num <= 89)) return { zone: 'Sud Italia', minDays: 3, maxDays: 4 };
  if (num >= 90 && num <= 98) return { zone: 'Isole', minDays: 4, maxDays: 5 };

  return { zone: '', minDays: 1, maxDays: 3 };
}

const COUNTRY_NAMES: Record<string, string> = {
  DE: 'Germania', AT: 'Austria', CH: 'Svizzera', FR: 'Francia',
  BE: 'Belgio', NL: 'Paesi Bassi', LU: 'Lussemburgo', PL: 'Polonia',
  CZ: 'Rep. Ceca', SK: 'Slovacchia', HU: 'Ungheria', SI: 'Slovenia',
  HR: 'Croazia', ES: 'Spagna', PT: 'Portogallo', SE: 'Svezia',
  DK: 'Danimarca', FI: 'Finlandia', NO: 'Norvegia', IE: 'Irlanda',
  GR: 'Grecia', EL: 'Grecia', RO: 'Romania', BG: 'Bulgaria',
  GB: 'Regno Unito',
};

export function getZoneFromCountry(country: string): DeliveryZone {
  const c = country.toUpperCase();
  const name = COUNTRY_NAMES[c] || c;

  if (['DE', 'AT', 'CH', 'FR', 'BE', 'NL', 'LU', 'PL', 'CZ', 'SK', 'HU', 'SI', 'HR'].includes(c)) {
    return { zone: name, minDays: 3, maxDays: 5 };
  }
  if (['ES', 'PT', 'SE', 'DK', 'FI', 'NO', 'IE', 'GR', 'EL', 'RO', 'BG'].includes(c)) {
    return { zone: name, minDays: 4, maxDays: 6 };
  }
  if (c === 'GB' || c === 'UK') {
    const gbName = COUNTRY_NAMES['GB'] || 'Regno Unito';
    return { zone: gbName, minDays: 5, maxDays: 7 };
  }
  return { zone: 'Internazionale', minDays: 5, maxDays: 8 };
}

export function resolveZone(country: string, cap: string): { zone: DeliveryZone; isItalian: boolean } {
  const isItalian = !country || country.toUpperCase() === 'IT';
  if (isItalian) {
    return { zone: getZoneFromCap(cap), isItalian: true };
  }
  return { zone: getZoneFromCountry(country), isItalian: false };
}

export function getNextCutoffDate(now: Date, cutoffHour: number): Date {
  const holidays = buildHolidaySet(now);
  const todayIsWorkday = isWorkday(now, holidays);
  const beforeCutoff = now.getHours() < cutoffHour;

  if (todayIsWorkday && beforeCutoff) {
    const cutoff = new Date(now);
    cutoff.setHours(cutoffHour, 0, 0, 0);
    return cutoff;
  }

  const next = new Date(now);
  next.setDate(next.getDate() + 1);
  while (!isWorkday(next, holidays)) {
    next.setDate(next.getDate() + 1);
  }
  next.setHours(cutoffHour, 0, 0, 0);
  return next;
}

export function formatDateIT(date: Date): string {
  return date.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
}

export function formatDateShortIT(date: Date): string {
  return date.toLocaleDateString('it-IT', { day: 'numeric', month: 'long' });
}
