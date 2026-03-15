type ProductStatus = 'instock' | 'preorder' | 'inarrivo' | 'outofstock';

function getZoneFromCap(cap: string): { zone: string; minDays: number; maxDays: number } {
  if (!cap || cap.length < 2) return { zone: '', minDays: 1, maxDays: 3 };
  const num = parseInt(cap.substring(0, 2), 10);

  if (num >= 0 && num <= 6) return { zone: 'Centro Italia', minDays: 2, maxDays: 3 };
  if (num >= 7 && num <= 9) return { zone: 'Isole', minDays: 4, maxDays: 5 };
  if (num >= 10 && num <= 49) return { zone: 'Nord Italia', minDays: 1, maxDays: 2 };
  if (num >= 50 && num <= 67) return { zone: 'Centro Italia', minDays: 2, maxDays: 3 };
  if ((num >= 70 && num <= 79) || (num >= 80 && num <= 89)) return { zone: 'Sud Italia', minDays: 3, maxDays: 4 };
  if (num >= 90 && num <= 98) return { zone: 'Isole', minDays: 4, maxDays: 5 };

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
): OrderItemDeliveryResult {
  const status = resolveStatus(stockStatus, releaseDateIso, orderDate);
  const zone = getZoneFromCap(cap);

  if (status === 'outofstock') {
    return { deliveryDate: null, label: '' };
  }

  if (status === 'preorder' && releaseDateIso) {
    const release = new Date(releaseDateIso);
    const deliveryDate = addWorkdays(release, 3);
    return { deliveryDate, label: formatDeliveryLabel(deliveryDate) };
  }

  if (status === 'inarrivo') {
    const deliveryDate = addWorkdays(orderDate, 10);
    return { deliveryDate, label: formatDeliveryLabel(deliveryDate) };
  }

  const orderHour = orderDate.getHours();
  const orderIsWorkday = isWeekday(orderDate);
  const orderedBeforeCutoff = orderIsWorkday && orderHour < cutoffHour;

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
  return date.toLocaleDateString('it-IT', { day: 'numeric', month: 'long' });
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
