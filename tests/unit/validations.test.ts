import { describe, expect, it } from 'vitest';
import { registerSchema, loginSchema } from '@/lib/validations/auth';
import { bookingRequestSchema } from '@/lib/validations/booking';
import { carSchema, categorySchema } from '@/lib/validations/car';

const base = { firstName: 'สมชาย', lastName: 'ใจดี', email: 'Somchai@Example.com ', phone: '081-234-5678', password: 'abcd1234', confirmPassword: 'abcd1234' };

describe('registerSchema', () => {
  it('accepts valid input and normalises email', () => {
    const r = registerSchema.parse(base);
    expect(r.email).toBe('somchai@example.com');
  });
  it('rejects bad phone / weak password / mismatch with i18n keys', () => {
    const msgs = (v: object) => {
      const r = registerSchema.safeParse({ ...base, ...v });
      return r.success ? [] : r.error.issues.map((i) => i.message);
    };
    expect(msgs({ phone: '12345' })).toContain('validation.phone_invalid');
    expect(msgs({ password: 'abcdefgh', confirmPassword: 'abcdefgh' })).toContain('validation.password_digit');
    expect(msgs({ password: '12345678', confirmPassword: '12345678' })).toContain('validation.password_letter');
    expect(msgs({ confirmPassword: 'different1' })).toContain('validation.password_mismatch');
    expect(msgs({ email: 'nope' })).toContain('validation.email_invalid');
  });
  it('phone format is compatible with the DB constraint', () => {
    const dbRe = /^[0-9+() -]{8,20}$/;
    for (const p of ['0812345678', '081-234-5678', '+66812345678', '+66 81 234 5678']) {
      expect(registerSchema.safeParse({ ...base, phone: p }).success).toBe(true);
      expect(dbRe.test(p)).toBe(true);
    }
  });
});

describe('loginSchema', () => {
  it('requires email + password', () => {
    expect(loginSchema.safeParse({ email: 'a@b.co', password: 'x' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'a@b.co', password: '' }).success).toBe(false);
  });
});

describe('bookingRequestSchema', () => {
  const ok = { carId: '3f2c9a52-7a52-4c3a-9d1c-0a8d6d2f1b11', pickupDate: '2026-11-20', pickupTime: '09:00', returnDate: '2026-11-22', returnTime: '18:00' };
  it('produces UTC ISO timestamps from Bangkok time', () => {
    const r = bookingRequestSchema.parse(ok);
    expect(r.pickupAt).toBe('2026-11-20T02:00:00.000Z');
    expect(r.returnAt).toBe('2026-11-22T11:00:00.000Z');
  });
  it('rejects return before/equal pickup', () => {
    expect(bookingRequestSchema.safeParse({ ...ok, returnDate: '2026-11-20', returnTime: '09:00' }).success).toBe(false);
    expect(bookingRequestSchema.safeParse({ ...ok, returnDate: '2026-11-19' }).success).toBe(false);
  });
  it('rejects malformed input', () => {
    expect(bookingRequestSchema.safeParse({ ...ok, carId: 'x' }).success).toBe(false);
    expect(bookingRequestSchema.safeParse({ ...ok, pickupTime: '25:00' }).success).toBe(false);
    expect(bookingRequestSchema.safeParse({ ...ok, pickupDate: '2026-13-45' }).success).toBe(false);
  });
});

describe('carSchema', () => {
  const validCar = {
    brand: 'Toyota', model: 'Camry', name: 'Toyota Camry', year: '2024', licensePlate: 'กข-1234',
    categoryId: '3f2c9a52-7a52-4c3a-9d1c-0a8d6d2f1b11', transmission: 'auto', fuelType: 'hybrid',
    seats: '5', color: '', dailyPrice: '2800', bufferMinutes: '', descriptionTh: '', descriptionEn: 'Comfortable sedan',
    featuresTh: 'กล้องถอยหลัง\nเบาะหนัง', featuresEn: 'Reverse camera\nLeather seats', conditionsTh: '', conditionsEn: '', status: 'active',
  };

  it('normalizes numeric, optional, and multiline fields', () => {
    const result = carSchema.parse(validCar);
    expect(result.year).toBe(2024);
    expect(result.dailyPrice).toBe(2800);
    expect(result.bufferMinutes).toBeNull();
    expect(result.color).toBeNull();
    expect(result.descriptionTh).toBeNull();
    expect(result.featuresEn).toEqual(['Reverse camera', 'Leather seats']);
  });

  it('rejects invalid car values and blank required numbers', () => {
    expect(carSchema.safeParse({ ...validCar, year: '' }).success).toBe(false);
    expect(carSchema.safeParse({ ...validCar, seats: '0' }).success).toBe(false);
    expect(carSchema.safeParse({ ...validCar, dailyPrice: '-1' }).success).toBe(false);
    expect(carSchema.safeParse({ ...validCar, licensePlate: '' }).success).toBe(false);
  });
});

describe('categorySchema', () => {
  it('normalizes category slugs and validates bilingual labels', () => {
    expect(categorySchema.parse({ slug: 'SUV', nameTh: 'เอสยูวี', nameEn: 'SUV', sortOrder: '2' })).toEqual({
      slug: 'suv', nameTh: 'เอสยูวี', nameEn: 'SUV', sortOrder: 2,
    });
    expect(categorySchema.safeParse({ slug: 'SUV / Cars', nameTh: 'รถ', nameEn: '', sortOrder: 'x' }).success).toBe(false);
  });
});
