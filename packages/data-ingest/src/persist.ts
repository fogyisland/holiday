import { openDatabaseWithHandle } from '@holiday/db';
import type { Day, Almanac, Horoscope } from '@holiday/shared';

export function persistDays(dbPath: string, days: Day[]): void {
  const { queries, handle } = openDatabaseWithHandle(dbPath);
  try {
    const txn = handle.transaction((items: Day[]) => {
      for (const d of items) queries.upsertDay(d);
    });
    txn(days);
  } finally {
    handle.close();
  }
}

export function persistAlmanac(dbPath: string, rows: Almanac[]): void {
  const { queries, handle } = openDatabaseWithHandle(dbPath);
  try {
    const txn = handle.transaction((items: Almanac[]) => {
      for (const a of items) queries.upsertAlmanac(a);
    });
    txn(rows);
  } finally {
    handle.close();
  }
}

export function persistHoroscope(dbPath: string, rows: Horoscope[]): void {
  const { queries, handle } = openDatabaseWithHandle(dbPath);
  try {
    const txn = handle.transaction((items: Horoscope[]) => {
      for (const h of items) queries.upsertHoroscope(h);
    });
    txn(rows);
  } finally {
    handle.close();
  }
}