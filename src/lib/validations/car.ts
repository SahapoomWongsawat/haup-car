import { z } from 'zod';

const optionalText = z.preprocess((value) => (typeof value === 'string' && !value.trim() ? null : value), z.string().trim().max(2000).nullable());
const numberField = (min: number, max: number) => z.preprocess(
  (value) => (value === '' || value === null || value === undefined ? Number.NaN : Number(value)),
  z.number().int().min(min).max(max),
);
const featureList = z.preprocess(
  (value) => (typeof value === 'string' ? value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean) : value),
  z.array(z.string().max(100)).max(30),
);

// One schema validates create and edit requests; blank optional fields normalize to database nulls.
export const carSchema = z.object({
  brand: z.string().trim().min(1).max(100),
  model: z.string().trim().min(1).max(100),
  name: z.string().trim().min(1).max(150),
  year: numberField(1990, 2100),
  licensePlate: z.string().trim().min(1).max(30),
  categoryId: z.uuid(),
  transmission: z.enum(['auto', 'manual']),
  fuelType: z.enum(['petrol', 'diesel', 'hybrid', 'ev', 'lpg']),
  seats: numberField(1, 60),
  color: z.preprocess((value) => (typeof value === 'string' && !value.trim() ? null : value), z.string().trim().max(80).nullable()),
  dailyPrice: z.preprocess(
    (value) => (value === '' || value === null || value === undefined ? Number.NaN : Number(value)),
    z.number().finite().min(0).max(10000000),
  ),
  bufferMinutes: z.preprocess(
    (value) => (value === '' || value === null || value === undefined ? null : Number(value)),
    z.number().int().min(0).max(1440).nullable(),
  ),
  descriptionTh: optionalText,
  descriptionEn: optionalText,
  featuresTh: featureList,
  featuresEn: featureList,
  conditionsTh: optionalText,
  conditionsEn: optionalText,
  status: z.enum(['active', 'inactive']),
});

export type CarInput = z.output<typeof carSchema>;

export const categorySchema = z.object({
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(60),
  nameTh: z.string().trim().min(1).max(100),
  nameEn: z.string().trim().min(1).max(100),
  sortOrder: numberField(0, 10000),
});

export type CategoryInput = z.output<typeof categorySchema>;
