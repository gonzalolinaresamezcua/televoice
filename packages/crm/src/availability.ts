import type { BusinessHoursSlot } from "@televoice/shared";

export interface BusyInterval {
  startsAt: Date;
  endsAt: Date;
}

function parseHm(hm: string): { h: number; m: number } {
  const [h, m] = hm.split(":").map(Number);
  return { h, m };
}

function atLocal(date: Date, hm: string): Date {
  const { h, m } = parseHm(hm);
  const d = new Date(date);
  d.setHours(h, m, 0, 0);
  return d;
}

function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function getDayHours(
  hours: BusinessHoursSlot[],
  day: number
): BusinessHoursSlot | undefined {
  return hours.find((h) => h.day === day && h.enabled);
}

export function generateSlots(params: {
  date: Date;
  businessHours: BusinessHoursSlot[];
  slotMinutes: number;
  busy: BusyInterval[];
  fromNow?: Date;
}): Array<{ startsAt: Date; endsAt: Date }> {
  const day = params.date.getDay();
  const slot = getDayHours(params.businessHours, day);
  if (!slot) return [];

  const open = atLocal(params.date, slot.open);
  const close = atLocal(params.date, slot.close);
  const now = params.fromNow ?? new Date();
  const result: Array<{ startsAt: Date; endsAt: Date }> = [];

  for (
    let cursor = new Date(open);
    cursor < close;
    cursor = new Date(cursor.getTime() + params.slotMinutes * 60_000)
  ) {
    const endsAt = new Date(cursor.getTime() + params.slotMinutes * 60_000);
    if (endsAt > close) break;
    if (cursor < now) continue;
    const conflict = params.busy.some((b) =>
      overlaps(cursor, endsAt, b.startsAt, b.endsAt)
    );
    if (!conflict) {
      result.push({ startsAt: new Date(cursor), endsAt });
    }
  }
  return result;
}

export function isWithinBusinessHours(
  when: Date,
  businessHours: BusinessHoursSlot[]
): boolean {
  const slot = getDayHours(businessHours, when.getDay());
  if (!slot) return false;
  const open = atLocal(when, slot.open);
  const close = atLocal(when, slot.close);
  return when >= open && when < close;
}
