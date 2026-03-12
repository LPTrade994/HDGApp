import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';

type ProductStatus = 'instock' | 'preorder' | 'inarrivo' | 'outofstock';

interface DeliveryEstimate {
  status: ProductStatus;
  canShipToday: boolean;
  countdown: { hours: number; minutes: number; seconds: number } | null;
  shipDateLabel: string;
  deliveryWindow: string;
  urgencyMessage: string;
  zoneName: string | null;
  releaseDate: string | null;
  estimatedDeliveryDate: string | null;
  color: string;
  icon: string;
}

function getZoneFromCap(cap: string): { zone: string; minDays: number; maxDays: number } {
  if (!cap || cap.length < 2) return { zone: '', minDays: 1, maxDays: 3 };
  const prefix = cap.substring(0, 2);
  const num = parseInt(prefix, 10);

  const nordPrefixes = [
    10, 11, 12, 13, 14, 15, 16, 17, 18, 19,
    20, 21, 22, 23, 24, 25, 26, 27, 28, 29,
    30, 31, 32, 33, 34, 35, 36, 37, 38, 39,
    40, 41, 42, 43, 44, 45, 46, 47, 48, 49,
  ];
  const centroPrefixes = [
    50, 51, 52, 53, 54, 55, 56, 57, 58, 59,
    60, 61, 62, 63, 64, 65, 66, 67,
  ];
  const sudPrefixes = [
    70, 71, 72, 73, 74, 75, 76,
    80, 81, 82, 83, 84, 85, 86, 87, 88, 89,
  ];
  const isolePrefixes = [
    90, 91, 92, 93, 94, 95, 96, 97, 98,
    // Sardegna 07, 08, 09
  ];
  const sardegnaPrefixes = [7, 8, 9];

  if (nordPrefixes.includes(num)) return { zone: 'Nord Italia', minDays: 1, maxDays: 2 };
  if (centroPrefixes.includes(num)) return { zone: 'Centro Italia', minDays: 2, maxDays: 3 };
  if (sudPrefixes.includes(num)) return { zone: 'Sud Italia', minDays: 3, maxDays: 4 };
  if (isolePrefixes.includes(num)) return { zone: 'Sicilia', minDays: 4, maxDays: 5 };

  if (num === 0 || num === 1 || num === 2 || num === 3 || num === 4 || num === 5 || num === 6) {
    const firstTwo = parseInt(cap.substring(0, 2), 10);
    if (firstTwo >= 0 && firstTwo <= 6) return { zone: 'Lazio', minDays: 2, maxDays: 3 };
    if (firstTwo >= 7 && firstTwo <= 9) return { zone: 'Sardegna', minDays: 4, maxDays: 5 };
  }

  return { zone: '', minDays: 1, maxDays: 3 };
}

function isWeekday(date: Date): boolean {
  const day = date.getDay();
  return day >= 1 && day <= 5;
}

function getNextWorkday(from: Date): Date {
  const result = new Date(from);
  result.setDate(result.getDate() + 1);
  while (!isWeekday(result)) {
    result.setDate(result.getDate() + 1);
  }
  return result;
}

function addWorkdays(from: Date, days: number): Date {
  const result = new Date(from);
  let added = 0;
  while (added < days) {
    result.setDate(result.getDate() + 1);
    if (isWeekday(result)) added++;
  }
  return result;
}

function formatDateIT(date: Date): string {
  const options: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' };
  return date.toLocaleDateString('it-IT', options);
}

function formatDateShortIT(date: Date): string {
  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' };
  return date.toLocaleDateString('it-IT', options);
}

function getShipDayLabel(shipDate: Date, now: Date): string {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const ship = new Date(shipDate.getFullYear(), shipDate.getMonth(), shipDate.getDate());
  const diffMs = ship.getTime() - today.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'oggi';
  if (diffDays === 1) return 'domani';
  return formatDateIT(shipDate);
}

export function useDeliveryEstimate(
  stockStatus: string,
  releaseDateIso?: string,
): DeliveryEstimate {
  const { customer } = useAuth();
  const [now, setNow] = useState(() => new Date());

  const cap = customer?.shipping?.postcode || customer?.billing?.postcode || '';

  const productStatus: ProductStatus = useMemo(() => {
    if (stockStatus === 'outofstock') return 'outofstock';
    if (stockStatus === 'onbackorder') {
      if (releaseDateIso && new Date(releaseDateIso).getTime() > Date.now()) {
        return 'preorder';
      }
      return 'inarrivo';
    }
    return 'instock';
  }, [stockStatus, releaseDateIso]);

  const needsCountdown = productStatus === 'instock';

  useEffect(() => {
    if (!needsCountdown) return;
    const interval = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(interval);
  }, [needsCountdown]);

  return useMemo(() => {
    const zone = getZoneFromCap(cap);

    if (productStatus === 'outofstock') {
      return {
        status: 'outofstock',
        canShipToday: false,
        countdown: null,
        shipDateLabel: '',
        deliveryWindow: '',
        urgencyMessage: 'Prodotto non disponibile',
        zoneName: null,
        releaseDate: null,
        estimatedDeliveryDate: null,
        color: '#8E8E93',
        icon: 'close-circle',
      };
    }

    if (productStatus === 'preorder' && releaseDateIso) {
      const release = new Date(releaseDateIso);
      const deliveryDate = addWorkdays(release, 3);
      const releaseDateFormatted = formatDateShortIT(release);
      const deliveryFormatted = formatDateShortIT(deliveryDate);

      return {
        status: 'preorder',
        canShipToday: false,
        countdown: null,
        shipDateLabel: `Uscita: ${releaseDateFormatted}`,
        deliveryWindow: `${zone.minDays + 3}-${zone.maxDays + 3} giorni dall'uscita`,
        urgencyMessage: `Pre-ordine \u00B7 Consegna stimata entro il ${deliveryFormatted}`,
        zoneName: zone.zone || null,
        releaseDate: releaseDateFormatted,
        estimatedDeliveryDate: deliveryFormatted,
        color: '#FF9500',
        icon: 'time-outline',
      };
    }

    if (productStatus === 'inarrivo') {
      return {
        status: 'inarrivo',
        canShipToday: false,
        countdown: null,
        shipDateLabel: '',
        deliveryWindow: '7-10 giorni lavorativi',
        urgencyMessage: 'In arrivo \u00B7 Consegna prevista in 7-10 giorni lavorativi',
        zoneName: zone.zone || null,
        releaseDate: null,
        estimatedDeliveryDate: null,
        color: '#4A9EFF',
        icon: 'cube-outline',
      };
    }

    const cutoffHour = 15;
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    const currentSecond = now.getSeconds();
    const todayIsWorkday = isWeekday(now);
    const beforeCutoff = currentHour < cutoffHour;
    const canShipToday = todayIsWorkday && beforeCutoff;

    let countdown: { hours: number; minutes: number; seconds: number } | null = null;
    if (canShipToday) {
      const totalSecondsLeft = (cutoffHour - currentHour - 1) * 3600 + (59 - currentMinute) * 60 + (59 - currentSecond);
      countdown = {
        hours: Math.floor(totalSecondsLeft / 3600),
        minutes: Math.floor((totalSecondsLeft % 3600) / 60),
        seconds: totalSecondsLeft % 60,
      };
    }

    let shipDate: Date;
    if (canShipToday) {
      shipDate = new Date(now);
    } else {
      shipDate = getNextWorkday(now);
    }

    const shipLabel = getShipDayLabel(shipDate, now);

    const deliveryMin = addWorkdays(shipDate, zone.minDays);
    const deliveryMax = addWorkdays(shipDate, zone.maxDays);
    let deliveryWindow: string;
    if (!cap || !zone.zone) {
      deliveryWindow = '1-3 giorni lavorativi';
    } else if (zone.minDays === zone.maxDays) {
      deliveryWindow = `${zone.minDays} giorno lavorativo`;
    } else {
      deliveryWindow = `${zone.minDays}-${zone.maxDays} giorni lavorativi`;
    }

    let urgencyMessage: string;
    if (canShipToday && countdown) {
      const pad = (n: number) => String(n).padStart(2, '0');
      urgencyMessage = `Ordina entro ${countdown.hours}h ${pad(countdown.minutes)}m \u2192 Spedizione oggi!`;
    } else {
      urgencyMessage = `Ordina entro le 15:00 \u2192 Spedizione ${shipLabel}`;
    }

    return {
      status: 'instock',
      canShipToday,
      countdown,
      shipDateLabel: `Spedizione ${shipLabel}`,
      deliveryWindow,
      urgencyMessage,
      zoneName: zone.zone || null,
      releaseDate: null,
      estimatedDeliveryDate: null,
      color: canShipToday ? '#34C759' : '#34C759',
      icon: 'checkmark-circle',
    };
  }, [productStatus, releaseDateIso, now, cap]);
}

export interface CartDeliveryItem {
  stock_status: string;
  release_date_iso?: string;
}

export function useCartDeliveryEstimate(items: CartDeliveryItem[]): {
  message: string;
  color: string;
  icon: string;
} {
  const [now, setNow] = useState(() => new Date());

  const hasItems = items.length > 0;
  const allInstock = hasItems && items.every(i => i.stock_status === 'instock');
  const hasOutofstock = items.some(i => i.stock_status === 'outofstock');
  const backorderItems = items.filter(i => i.stock_status === 'onbackorder');
  const hasBackorder = backorderItems.length > 0;

  const preorderItems = backorderItems.filter(i =>
    i.release_date_iso && new Date(i.release_date_iso).getTime() > Date.now()
  );
  const inArrivoItems = backorderItems.filter(i =>
    !i.release_date_iso || new Date(i.release_date_iso).getTime() <= Date.now()
  );
  const hasPreorder = preorderItems.length > 0;
  const hasInArrivo = inArrivoItems.length > 0;

  useEffect(() => {
    if (!allInstock || !hasItems) return;
    const interval = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(interval);
  }, [allInstock, hasItems]);

  return useMemo(() => {
    if (!hasItems) return { message: '', color: '#888', icon: 'cube-outline' };

    if (hasOutofstock) {
      return {
        message: 'Alcuni articoli nel carrello non sono disponibili',
        color: '#FF3B30',
        icon: 'alert-circle',
      };
    }

    if (hasBackorder) {
      let preorderDeliveryDate: Date | null = null;
      if (hasPreorder) {
        const latestRelease = preorderItems.reduce((latest, item) => {
          const d = new Date(item.release_date_iso!).getTime();
          return d > latest ? d : latest;
        }, 0);
        preorderDeliveryDate = addWorkdays(new Date(latestRelease), 3);
      }

      const inArrivoMaxDate = addWorkdays(now, 10);

      let conservativeDate: Date;
      let label: string;

      if (hasInArrivo && hasPreorder && preorderDeliveryDate) {
        conservativeDate = preorderDeliveryDate.getTime() > inArrivoMaxDate.getTime()
          ? preorderDeliveryDate : inArrivoMaxDate;
        label = `Consegna stimata entro il ${formatDateShortIT(conservativeDate)}`;
      } else if (hasInArrivo) {
        label = 'Consegna stimata in 7-10 giorni lavorativi';
      } else if (hasPreorder && preorderDeliveryDate) {
        label = `Pre-ordine \u00B7 Consegna stimata entro il ${formatDateShortIT(preorderDeliveryDate)}`;
      } else {
        label = 'Consegna stimata in 7-10 giorni lavorativi';
      }

      return {
        message: label,
        color: '#FF9500',
        icon: 'time-outline',
      };
    }

    if (allInstock) {
      const cutoffHour = 15;
      const todayIsWorkday = isWeekday(now);
      const beforeCutoff = now.getHours() < cutoffHour;
      const canShipToday = todayIsWorkday && beforeCutoff;

      if (canShipToday) {
        const totalSecondsLeft = (cutoffHour - now.getHours() - 1) * 3600 + (59 - now.getMinutes()) * 60 + (59 - now.getSeconds());
        const h = Math.floor(totalSecondsLeft / 3600);
        const m = Math.floor((totalSecondsLeft % 3600) / 60);
        const pad = (n: number) => String(n).padStart(2, '0');
        return {
          message: `Ordina entro ${h}h ${pad(m)}m \u2192 Spedizione oggi!`,
          color: '#34C759',
          icon: 'flash',
        };
      } else {
        const nextDay = getNextWorkday(now);
        const label = getShipDayLabel(nextDay, now);
        return {
          message: `Ordina entro le 15:00 \u2192 Spedizione ${label}`,
          color: '#34C759',
          icon: 'checkmark-circle',
        };
      }
    }

    return {
      message: 'Spedizione in 1-3 giorni lavorativi',
      color: '#34C759',
      icon: 'cube-outline',
    };
  }, [hasItems, allInstock, hasOutofstock, hasBackorder, hasPreorder, hasInArrivo, items, now]);
}
