import { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getQueryFn } from '@/lib/query-client';
import { useAuth } from '@/contexts/AuthContext';
import {
  isWorkday,
  addWorkdays,
  getNextWorkday,
  getNextCutoffDate,
  resolveZone,
  formatDateIT,
  formatDateShortIT,
} from '@/utils/deliveryCalc';

type ProductStatus = 'instock' | 'preorder' | 'inarrivo' | 'outofstock';

export type DeliveryIconName = 'flash' | 'checkmark-circle' | 'time-outline' | 'cube-outline' | 'close-circle';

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
  estimatedDeliveryWindow: string | null;
  color: string;
  icon: DeliveryIconName;
  missingAddress: boolean;
  isEU: boolean;
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function getShipDayLabel(shipDate: Date, now: Date): string {
  if (isSameDay(shipDate, now)) return 'oggi';
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (isSameDay(shipDate, tomorrow)) return 'domani';
  return formatDateIT(shipDate);
}

export function useDeliveryEstimate(
  stockStatus: string,
  releaseDateIso?: string,
): DeliveryEstimate {
  const { customer } = useAuth();
  const [now, setNow] = useState(() => new Date());
  const appConfig = useQuery({ queryKey: ['/api/app-config'], queryFn: getQueryFn({ on401: 'returnNull' }), staleTime: 5 * 60 * 1000 });
  const cutoffHour: number = (appConfig.data as any)?.settings?.shipping_cutoff_hour?.value ?? 15;

  const country = customer?.shipping?.country || customer?.billing?.country || '';
  const cap = customer?.shipping?.postcode || customer?.billing?.postcode || '';
  const isItalianCustomer = !country || country.toUpperCase() === 'IT';
  const hasAddress = isItalianCustomer ? !!cap : !!country;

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
    const { zone, isItalian } = resolveZone(country, cap);
    const missingAddress = !hasAddress;
    const isEU = !isItalian && !!country;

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
        estimatedDeliveryWindow: null,
        color: '#8E8E93',
        icon: 'close-circle',
        missingAddress: false,
        isEU: false,
      };
    }

    if (productStatus === 'preorder' && releaseDateIso) {
      const release = new Date(releaseDateIso);
      const releaseDateFormatted = formatDateShortIT(release);

      if (missingAddress || !zone.zone) {
        const deliveryDate = addWorkdays(release, 3);
        return {
          status: 'preorder',
          canShipToday: false,
          countdown: null,
          shipDateLabel: `Uscita: ${releaseDateFormatted}`,
          deliveryWindow: `1-5 giorni lavorativi dall'uscita`,
          urgencyMessage: `Pre-ordine \u00B7 Consegna prevista dopo il ${releaseDateFormatted}`,
          zoneName: null,
          releaseDate: releaseDateFormatted,
          estimatedDeliveryDate: formatDateShortIT(deliveryDate),
          estimatedDeliveryWindow: null,
          color: '#FF9500',
          icon: 'time-outline',
          missingAddress,
          isEU,
        };
      }

      const deliveryMin = addWorkdays(release, zone.minDays);
      const deliveryMax = addWorkdays(release, zone.maxDays);
      const deliveryFormatted = formatDateShortIT(deliveryMax);
      const deliveryWindowStr = zone.minDays === zone.maxDays
        ? `${zone.minDays} giorni lavorativi dall'uscita`
        : `${zone.minDays}-${zone.maxDays} giorni lavorativi dall'uscita`;

      const estimatedDeliveryWindow = zone.minDays === zone.maxDays
        ? formatDateShortIT(deliveryMin)
        : `tra ${formatDateShortIT(deliveryMin)} e ${formatDateShortIT(deliveryMax)}`;

      return {
        status: 'preorder',
        canShipToday: false,
        countdown: null,
        shipDateLabel: `Uscita: ${releaseDateFormatted}`,
        deliveryWindow: deliveryWindowStr,
        urgencyMessage: `Pre-ordine \u00B7 Consegna prevista entro il ${deliveryFormatted}`,
        zoneName: zone.zone || null,
        releaseDate: releaseDateFormatted,
        estimatedDeliveryDate: deliveryFormatted,
        estimatedDeliveryWindow,
        color: '#FF9500',
        icon: 'time-outline',
        missingAddress: false,
        isEU,
      };
    }

    if (productStatus === 'inarrivo') {
      const deliveryByDate = addWorkdays(now, zone.zone ? zone.maxDays + 2 : 10);
      const deliveryFormatted = formatDateShortIT(deliveryByDate);
      const windowLabel = zone.zone
        ? `${zone.minDays + 2}-${zone.maxDays + 2} giorni lavorativi`
        : '7-10 giorni lavorativi';

      return {
        status: 'inarrivo',
        canShipToday: false,
        countdown: null,
        shipDateLabel: '',
        deliveryWindow: windowLabel,
        urgencyMessage: `In arrivo \u00B7 Consegna prevista entro il ${deliveryFormatted}`,
        zoneName: zone.zone || null,
        releaseDate: null,
        estimatedDeliveryDate: deliveryFormatted,
        estimatedDeliveryWindow: null,
        color: '#4A9EFF',
        icon: 'cube-outline',
        missingAddress,
        isEU,
      };
    }

    // instock — use getNextCutoffDate for all cutoff/countdown/shipDate logic
    const nextCutoff = getNextCutoffDate(now, cutoffHour);
    const canShipToday = isSameDay(nextCutoff, now);

    let countdown: { hours: number; minutes: number; seconds: number } | null = null;
    if (canShipToday) {
      const totalSecondsLeft = Math.max(0, Math.floor((nextCutoff.getTime() - now.getTime()) / 1000));
      countdown = {
        hours: Math.floor(totalSecondsLeft / 3600),
        minutes: Math.floor((totalSecondsLeft % 3600) / 60),
        seconds: totalSecondsLeft % 60,
      };
    }

    const shipDate = canShipToday ? new Date(now) : new Date(nextCutoff);
    const shipLabel = getShipDayLabel(shipDate, now);

    const deliveryMin = addWorkdays(shipDate, zone.minDays);
    const deliveryMax = addWorkdays(shipDate, zone.maxDays);
    const hasZone = !!zone.zone;

    let deliveryWindow: string;
    if (!hasZone) {
      deliveryWindow = '1-3 giorni lavorativi';
    } else if (zone.minDays === zone.maxDays) {
      deliveryWindow = `${zone.minDays} giorno lavorativo`;
    } else {
      deliveryWindow = `${zone.minDays}-${zone.maxDays} giorni lavorativi`;
    }

    let estimatedDeliveryDate: string | null = null;
    let estimatedDeliveryWindow: string | null = null;
    if (hasZone) {
      if (zone.minDays === zone.maxDays) {
        estimatedDeliveryDate = formatDateIT(deliveryMin);
        estimatedDeliveryWindow = formatDateIT(deliveryMin);
      } else {
        estimatedDeliveryDate = formatDateIT(deliveryMin);
        estimatedDeliveryWindow = `tra ${formatDateIT(deliveryMin)} e ${formatDateIT(deliveryMax)}`;
      }
    }

    const pad = (n: number) => String(n).padStart(2, '0');
    let urgencyMessage: string;
    if (canShipToday && countdown) {
      if (estimatedDeliveryDate) {
        urgencyMessage = `Ordina entro ${countdown.hours}h ${pad(countdown.minutes)}m \u2192 Ricevi ${estimatedDeliveryDate}`;
      } else {
        urgencyMessage = `Ordina entro ${countdown.hours}h ${pad(countdown.minutes)}m \u2192 Consegna rapida!`;
      }
    } else {
      if (estimatedDeliveryDate) {
        const nextDeliveryMin = addWorkdays(shipDate, zone.minDays);
        urgencyMessage = `Ordina entro le ${String(cutoffHour).padStart(2, '0')}:00 \u2192 Ricevi ${formatDateIT(nextDeliveryMin)}`;
      } else {
        urgencyMessage = `Ordina entro le ${String(cutoffHour).padStart(2, '0')}:00 \u2192 Consegna ${shipLabel}`;
      }
    }

    return {
      status: 'instock',
      canShipToday,
      countdown,
      shipDateLabel: `Consegna prevista ${shipLabel}`,
      deliveryWindow,
      urgencyMessage,
      zoneName: zone.zone || null,
      releaseDate: null,
      estimatedDeliveryDate,
      estimatedDeliveryWindow,
      color: '#34C759',
      icon: 'checkmark-circle',
      missingAddress,
      isEU,
    };
  }, [productStatus, releaseDateIso, now, country, cap, hasAddress, cutoffHour]);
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
  const { customer } = useAuth();
  const [now, setNow] = useState(() => new Date());
  const appConfig = useQuery({ queryKey: ['/api/app-config'], queryFn: getQueryFn({ on401: 'returnNull' }), staleTime: 5 * 60 * 1000 });
  const cutoffHour: number = (appConfig.data as any)?.settings?.shipping_cutoff_hour?.value ?? 15;

  const country = customer?.shipping?.country || customer?.billing?.country || '';
  const cap = customer?.shipping?.postcode || customer?.billing?.postcode || '';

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

    const hasInstockItems = items.some(i => i.stock_status === 'instock');

    const hasDistinctPreorderDates = hasPreorder && (() => {
      const dates = new Set(preorderItems.map(i => i.release_date_iso!.split('T')[0]));
      return dates.size > 1;
    })();

    const hasMixedTypes = (hasInstockItems && hasBackorder) ||
      (hasPreorder && hasInArrivo) ||
      hasDistinctPreorderDates;

    if (hasMixedTypes) {
      return {
        message: 'Articoli con date di consegna diverse \u00B7 vedi i dettagli',
        color: '#8E8E93',
        icon: 'information-circle-outline',
      };
    }

    if (hasBackorder) {
      const { zone } = resolveZone(country, cap);
      let preorderDeliveryDate: Date | null = null;
      if (hasPreorder) {
        const latestRelease = preorderItems.reduce((latest, item) => {
          const d = new Date(item.release_date_iso!).getTime();
          return d > latest ? d : latest;
        }, 0);
        preorderDeliveryDate = addWorkdays(new Date(latestRelease), zone.zone ? zone.maxDays : 3);
      }

      let label: string;

      if (hasInArrivo) {
        const deliveryByDate = addWorkdays(now, zone.zone ? zone.maxDays + 2 : 10);
        label = `Consegna prevista entro il ${formatDateShortIT(deliveryByDate)}`;
      } else if (hasPreorder && preorderDeliveryDate) {
        label = `Pre-ordine \u00B7 Consegna prevista entro il ${formatDateShortIT(preorderDeliveryDate)}`;
      } else {
        const deliveryByDate = addWorkdays(now, zone.zone ? zone.maxDays + 2 : 10);
        label = `Consegna prevista entro il ${formatDateShortIT(deliveryByDate)}`;
      }

      return {
        message: label,
        color: '#FF9500',
        icon: 'time-outline',
      };
    }

    if (allInstock) {
      const { zone } = resolveZone(country, cap);
      const hasZone = !!zone.zone;

      // Use getNextCutoffDate for holiday-aware cutoff determination
      const nextCutoff = getNextCutoffDate(now, cutoffHour);
      const canShipToday = (
        nextCutoff.getFullYear() === now.getFullYear() &&
        nextCutoff.getMonth() === now.getMonth() &&
        nextCutoff.getDate() === now.getDate()
      );

      const shipDate = canShipToday ? new Date(now) : new Date(nextCutoff);
      const deliveryMin = addWorkdays(shipDate, zone.minDays);

      if (canShipToday) {
        const totalSecondsLeft = Math.max(0, Math.floor((nextCutoff.getTime() - now.getTime()) / 1000));
        const h = Math.floor(totalSecondsLeft / 3600);
        const m = Math.floor((totalSecondsLeft % 3600) / 60);
        const pad = (n: number) => String(n).padStart(2, '0');
        const deliveryLabel = hasZone
          ? `Ricevi ${formatDateIT(deliveryMin)}`
          : 'Consegna rapida';
        return {
          message: `Ordina entro ${h}h ${pad(m)}m \u2192 ${deliveryLabel}`,
          color: '#34C759',
          icon: 'flash',
        };
      } else {
        if (hasZone) {
          return {
            message: `Consegna prevista: ${formatDateIT(deliveryMin)}`,
            color: '#34C759',
            icon: 'checkmark-circle',
          };
        } else {
          return {
            message: `Consegna in 1-3 gg lavorativi`,
            color: '#34C759',
            icon: 'checkmark-circle',
          };
        }
      }
    }

    return {
      message: 'Consegna in 1-3 giorni lavorativi',
      color: '#34C759',
      icon: 'cube-outline',
    };
  }, [hasItems, allInstock, hasOutofstock, hasBackorder, hasPreorder, hasInArrivo, items, now, cutoffHour, country, cap]);
}
