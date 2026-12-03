import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ADMIN_SECTION_PERMISSION, PERMISSIONS, ROLES } from '@/lib/permissions/keys';

const sql = readFileSync('supabase/migrations/20261118000001_schema.sql', 'utf8');

describe('permission keys stay in sync with the database', () => {
  it('TS PERMISSIONS == SQL permissions seed', () => {
    const block = sql.match(/insert into permissions\(key\) values([\s\S]*?);/)![1]!;
    const dbKeys = [...block.matchAll(/'([a-z_.]+)'/g)].map((m) => m[1]).sort();
    expect([...PERMISSIONS].sort()).toEqual(dbKeys);
  });
  it('TS ROLES == SQL roles seed', () => {
    const block = sql.match(/insert into roles\(key,name_th,name_en\) values([\s\S]*?);/)![1]!;
    const dbRoles = [...block.matchAll(/\('([a-z_]+)'/g)].map((m) => m[1]).sort();
    expect([...ROLES].sort()).toEqual(dbRoles);
  });
  it('every admin section maps to a real permission', () => {
    for (const p of Object.values(ADMIN_SECTION_PERMISSION)) expect(PERMISSIONS).toContain(p);
  });
});
