import { describe, expect, it } from 'vitest';
import th from '../../messages/th.json';
import en from '../../messages/en.json';

const keys = (o: unknown, p = ''): string[] =>
  typeof o === 'object' && o !== null
    ? Object.entries(o).flatMap(([k, v]) => keys(v, p ? `${p}.${k}` : k))
    : [p];

describe('i18n catalogs', () => {
  it('th and en have identical keys', () => {
    expect(keys(th).sort()).toEqual(keys(en).sort());
  });
  it('no empty strings', () => {
    for (const cat of [th, en]) {
      const flat = (o: unknown): string[] => (typeof o === 'object' && o ? Object.values(o).flatMap(flat) : [String(o)]);
      expect(flat(cat).filter((s) => s.trim() === '')).toEqual([]);
    }
  });
  it('ICU placeholders match between languages', () => {
    const ph = (s: string) => [...s.matchAll(/\{(\w+)(?=[,}])/g)].map((m) => m[1]).sort();
    const flat = (o: unknown, p = ''): [string, string][] =>
      typeof o === 'object' && o ? Object.entries(o).flatMap(([k, v]) => flat(v, p ? `${p}.${k}` : k)) : [[p, String(o)]];
    const enMap = new Map(flat(en));
    for (const [k, v] of flat(th)) expect(ph(v), k).toEqual(ph(enMap.get(k) ?? ''));
  });
  it('has a message for every booking/payment status enum in the DB', async () => {
    const { readFileSync, readdirSync } = await import('node:fs');
    const sql = readdirSync('supabase/migrations').map((f) => readFileSync(`supabase/migrations/${f}`, 'utf8')).join('\n');
    const enumVals = (name: string) => [...(sql.match(new RegExp(`create type ${name}\\s+as enum \\(([^)]*)\\)`))?.[1] ?? '').matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
    for (const v of enumVals('booking_status')) expect((th.status.booking as Record<string, string>)[v!], v).toBeTruthy();
    for (const v of enumVals('payment_status')) expect((th.status.payment as Record<string, string>)[v!], v).toBeTruthy();
  });
});
