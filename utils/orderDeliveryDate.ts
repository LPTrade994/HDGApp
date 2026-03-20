import {
  addWorkdays,
  isWorkday,
  getNextWorkday,
  resolveZone,
  formatDateShortIT,
} from '@/utils/deliveryCalc';

type ProductStatus = 'instock' | 'preorder' | 'inarrivo' | 'outofstock';

function resolveStatus(stockStatus: string, releaseDateIso: string | null | undefined, referenceDate: Date): ProductStatus {
  if (stockStatus === 'outofstock') return 'outofstock';
  if (stockStatus === 'onbackorder') {
    if (releaseDateIso && new Date(releaseDateIso).getTime() > referenceDate.getTime()) {
      return 'preorder';
    }
    return 'inarrivo';
  }
  return 'instock';
}

export interface OrderItemDeliveryResult {
  deliveryDate: Date | null;
  label: string;
}

export function computeItemDeliveryDate(
  stockStatus: string,
  releaseDateIso: string | null | undefined,
  orderDate: Date,
  cap: string,
  cutoffHour: number = 15,
  country: string = 'IT',
): OrderItemDeliveryResult {
  const status = resolveStatus(stockStatus, releaseDateIso, orderDate);
  const { zone } = resolveZone(country, cap);

  if (status === 'outofstock') {
    return { deliveryDate: null, label: '' };
  }

  if (status === 'preorder' && releaseDateIso) {
    const release = new Date(releaseDateIso);
    const deliveryDate = addWorkdays(release, zone.zone ? zone.maxDays : 3);
    return { deliveryDate, label: formatDeliveryLabel(deliveryDate) };
  }

  if (status === 'inarrivo') {
    const deliveryDate = addWorkdays(orderDate, zone.zone ? zone.maxDays + 2 : 10);
    return { deliveryDate, label: formatDeliveryLabel(deliveryDate) };
  }

  const orderIsWorkday = isWorkday(orderDate);
  const orderedBeforeCutoff = orderIsWorkday && orderDate.getHours() < cutoffHour;

  let shipDate: Date;
  if (orderedBeforeCutoff) {
    shipDate = new Date(orderDate);
  } else {
    shipDate = getNextWorkday(orderDate);
  }

  const deliveryDate = addWorkdays(shipDate, zone.maxDays);
  return { deliveryDate, label: formatDeliveryLabel(deliveryDate) };
}

function formatDeliveryLabel(date: Date): string {
  return formatDateShortIT(date);
}

export interface OrderDeliveryInfo {
  allSameDate: boolean;
  globalLabel: string | null;
  itemLabels: Map<number, string>;
}

export function computeOrderDeliveryDates(
  lineItems: Array<{ id: number; stock_status?: string; release_date_iso?: string | null; product_id?: number }>,
  orderDateStr: string,
  cap: string,
  cutoffHour: number = 15,
  country: string = 'IT',
): OrderDeliveryInfo {
  const orderDate = new Date(orderDateStr);
  const itemLabels = new Map<number, string>();
  const dateStrings: string[] = [];

  for (const item of lineItems) {
    const result = computeItemDeliveryDate(
      item.stock_status || 'instock',
      item.release_date_iso,
      orderDate,
      cap,
      cutoffHour,
      country,
    );
    if (result.deliveryDate && result.label) {
      itemLabels.set(item.id, result.label);
      dateStrings.push(result.deliveryDate.toDateString());
    }
  }

  if (dateStrings.length === 0) {
    return { allSameDate: true, globalLabel: null, itemLabels };
  }

  const allSame = dateStrings.every(d => d === dateStrings[0]);

  if (allSame) {
    const firstLabel = itemLabels.values().next().value;
    return {
      allSameDate: true,
      globalLabel: `Consegna prevista entro il ${firstLabel}`,
      itemLabels,
    };
  }

  return { allSameDate: false, globalLabel: null, itemLabels };
}
