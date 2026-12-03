'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { requirePermission } from '@/lib/auth/session';
import { carSchema, categorySchema } from '@/lib/validations/car';
import type { ActionResult } from '@/lib/errors';
import * as cars from '@/services/admin-car.service';

const locale = (formData: FormData) => ((routing.locales as readonly string[]).includes(String(formData.get('locale'))) ? String(formData.get('locale')) : 'th');
const text = (formData: FormData, key: string) => String(formData.get(key) ?? '');

// Centralize the success/error redirect and invalidate every route that displays car data.
async function finish(formData: FormData, result: ActionResult<unknown>, href: string): Promise<never> {
  revalidatePath('/', 'layout');
  const query = result.ok ? 'ok=1' : `error=${result.error}`;
  return redirect({ href: `${href}${href.includes('?') ? '&' : '?'}${query}`, locale: locale(formData) }) as never;
}

function carValues(formData: FormData) {
  return {
    brand: text(formData, 'brand'), model: text(formData, 'model'), name: text(formData, 'name'), year: text(formData, 'year'),
    licensePlate: text(formData, 'licensePlate'), categoryId: text(formData, 'categoryId'), transmission: text(formData, 'transmission'),
    fuelType: text(formData, 'fuelType'), seats: text(formData, 'seats'), color: text(formData, 'color'), dailyPrice: text(formData, 'dailyPrice'),
    bufferMinutes: text(formData, 'bufferMinutes'), descriptionTh: text(formData, 'descriptionTh'), descriptionEn: text(formData, 'descriptionEn'),
    featuresTh: text(formData, 'featuresTh'), featuresEn: text(formData, 'featuresEn'), conditionsTh: text(formData, 'conditionsTh'),
    conditionsEn: text(formData, 'conditionsEn'), status: text(formData, 'status'),
  };
}

export async function saveCarAction(formData: FormData) {
  const currentLocale = locale(formData);
  await requirePermission('car.manage', currentLocale);
  const id = z.uuid().safeParse(text(formData, 'carId'));
  const parsed = carSchema.safeParse(carValues(formData));
  if (!parsed.success) return finish(formData, { ok: false, error: 'VALIDATION_FAILED' }, id.success ? `/admin/cars/${id.data}` : '/admin/cars/new');
  if (text(formData, 'carId')) {
    if (!id.success) return finish(formData, { ok: false, error: 'VALIDATION_FAILED' }, '/admin/cars');
    return finish(formData, await cars.updateCar(id.data, parsed.data), `/admin/cars/${id.data}`);
  }
  const result = await cars.createCar(parsed.data);
  return finish(formData, result, result.ok ? `/admin/cars/${result.data.id}` : '/admin/cars/new');
}

export async function setCarArchivedAction(formData: FormData) {
  await requirePermission('car.manage', locale(formData));
  const id = z.uuid().safeParse(text(formData, 'carId'));
  const archived = z.enum(['true', 'false']).safeParse(text(formData, 'archived'));
  if (!id.success || !archived.success) return finish(formData, { ok: false, error: 'VALIDATION_FAILED' }, '/admin/cars');
  return finish(formData, await cars.setCarArchived(id.data, archived.data === 'true'), '/admin/cars');
}

export async function createCategoryAction(formData: FormData) {
  await requirePermission('car.manage', locale(formData));
  const parsed = categorySchema.safeParse({
    slug: text(formData, 'slug'), nameTh: text(formData, 'nameTh'), nameEn: text(formData, 'nameEn'), sortOrder: text(formData, 'sortOrder'),
  });
  if (!parsed.success) return finish(formData, { ok: false, error: 'VALIDATION_FAILED' }, '/admin/cars');
  return finish(formData, await cars.createCategory(parsed.data), '/admin/cars');
}

export async function updateCategoryAction(formData: FormData) {
  await requirePermission('car.manage', locale(formData));
  const id = z.uuid().safeParse(text(formData, 'categoryId'));
  const parsed = categorySchema.safeParse({
    slug: text(formData, 'slug'), nameTh: text(formData, 'nameTh'), nameEn: text(formData, 'nameEn'), sortOrder: text(formData, 'sortOrder'),
  });
  if (!id.success || !parsed.success) return finish(formData, { ok: false, error: 'VALIDATION_FAILED' }, '/admin/cars');
  return finish(formData, await cars.updateCategory(id.data, parsed.data), '/admin/cars');
}

export async function setCategoryActiveAction(formData: FormData) {
  await requirePermission('car.manage', locale(formData));
  const id = z.uuid().safeParse(text(formData, 'categoryId'));
  const active = z.enum(['true', 'false']).safeParse(text(formData, 'active'));
  if (!id.success || !active.success) return finish(formData, { ok: false, error: 'VALIDATION_FAILED' }, '/admin/cars');
  return finish(formData, await cars.setCategoryActive(id.data, active.data === 'true'), '/admin/cars');
}

export async function registerCarImageAction(formData: FormData) {
  await requirePermission('car.manage', locale(formData));
  const carId = z.uuid().safeParse(text(formData, 'carId'));
  const path = z.string().min(1).max(500).safeParse(text(formData, 'storagePath'));
  if (!carId.success || !path.success || !path.data.startsWith(`${carId.data}/`) || path.data.includes('..')) {
    return { ok: false as const, error: 'VALIDATION_FAILED' as const };
  }
  revalidatePath('/', 'layout');
  return cars.addCarImage(carId.data, path.data);
}

export async function setPrimaryCarImageAction(formData: FormData) {
  await requirePermission('car.manage', locale(formData));
  const imageId = z.uuid().safeParse(text(formData, 'imageId'));
  const carId = z.uuid().safeParse(text(formData, 'carId'));
  if (!imageId.success || !carId.success) return finish(formData, { ok: false, error: 'VALIDATION_FAILED' }, '/admin/cars');
  return finish(formData, await cars.setPrimaryCarImage(imageId.data), `/admin/cars/${carId.data}`);
}

export async function reorderCarImagesAction(formData: FormData) {
  await requirePermission('car.manage', locale(formData));
  const carId = z.uuid().safeParse(text(formData, 'carId'));
  const imageIds = z.array(z.uuid()).min(1).max(30).safeParse(formData.getAll('imageId').map(String));
  if (!carId.success || !imageIds.success) return finish(formData, { ok: false, error: 'VALIDATION_FAILED' }, '/admin/cars');
  return finish(formData, await cars.reorderCarImages(carId.data, imageIds.data), `/admin/cars/${carId.data}`);
}

export async function deleteCarImageAction(formData: FormData) {
  await requirePermission('car.manage', locale(formData));
  const imageId = z.uuid().safeParse(text(formData, 'imageId'));
  const carId = z.uuid().safeParse(text(formData, 'carId'));
  if (!imageId.success || !carId.success) return finish(formData, { ok: false, error: 'VALIDATION_FAILED' }, '/admin/cars');
  return finish(formData, await cars.deleteCarImage(imageId.data), `/admin/cars/${carId.data}`);
}
