import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { mapDbError, type ActionResult, type AppErrorCode } from '@/lib/errors';
import type { CarInput, CategoryInput } from '@/lib/validations/car';
import { storageUrl } from '@/services/car.service';

export type AdminCar = {
  id: string;
  brand: string;
  model: string;
  name: string;
  year: number;
  license_plate: string;
  category_id: string;
  transmission: 'auto' | 'manual';
  fuel_type: string;
  seats: number;
  color: string | null;
  daily_price: number;
  buffer_minutes: number | null;
  description_th: string | null;
  description_en: string | null;
  features_th: string[];
  features_en: string[];
  conditions_th: string | null;
  conditions_en: string | null;
  status: 'active' | 'inactive';
  deleted_at: string | null;
  created_at: string;
};

export type AdminCategory = { id: string; slug: string; name_th: string; name_en: string; sort_order: number; is_active: boolean };
export type CarImage = { id: string; storage_path: string; sort_order: number; is_primary: boolean; url: string };

const ok = <T,>(data: T): ActionResult<T> => ({ ok: true, data });
const fail = (error: Parameters<typeof mapDbError>[0]) => ({ ok: false as const, error: mapDbError(error) });
const failCode = (error: AppErrorCode) => ({ ok: false as const, error });
const CAR_ADMIN_COLUMNS = 'id,brand,model,name,year,license_plate,category_id,transmission,fuel_type,seats,color,daily_price,buffer_minutes,description_th,description_en,features_th,features_en,conditions_th,conditions_en,status,deleted_at,created_at';

export async function listAdminCars(): Promise<AdminCar[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('cars').select(CAR_ADMIN_COLUMNS).order('created_at', { ascending: false });
  if (error) throw new Error(mapDbError(error));
  return (data ?? []) as unknown as AdminCar[];
}

export async function getAdminCar(id: string): Promise<AdminCar | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('cars').select(CAR_ADMIN_COLUMNS).eq('id', id).maybeSingle();
  if (error) throw new Error(mapDbError(error));
  return (data as unknown as AdminCar | null) ?? null;
}

export async function listAdminCategories(activeOnly = false): Promise<AdminCategory[]> {
  const supabase = await createClient();
  let query = supabase.from('car_categories').select('id,slug,name_th,name_en,sort_order,is_active').order('sort_order').order('name_en');
  if (activeOnly) query = query.eq('is_active', true);
  const { data, error } = await query;
  if (error) throw new Error(mapDbError(error));
  return (data ?? []) as AdminCategory[];
}

export async function createCar(input: CarInput): Promise<ActionResult<{ id: string }>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('cars').insert(toCarRow(input)).select('id').single();
  return error ? fail(error) : ok({ id: data.id });
}

export async function updateCar(id: string, input: CarInput): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('cars').update(toCarRow(input)).eq('id', id).select('id').maybeSingle();
  return error ? fail(error) : data ? ok(undefined) : failCode('NOT_FOUND');
}

export async function setCarArchived(id: string, archived: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('cars').update({ deleted_at: archived ? new Date().toISOString() : null }).eq('id', id).select('id').maybeSingle();
  return error ? fail(error) : data ? ok(undefined) : failCode('NOT_FOUND');
}

export async function createCategory(input: CategoryInput): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from('car_categories').insert({ slug: input.slug, name_th: input.nameTh, name_en: input.nameEn, sort_order: input.sortOrder });
  return error ? fail(error) : ok(undefined);
}

export async function updateCategory(id: string, input: CategoryInput): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('car_categories').update({ slug: input.slug, name_th: input.nameTh, name_en: input.nameEn, sort_order: input.sortOrder }).eq('id', id).select('id').maybeSingle();
  return error ? fail(error) : data ? ok(undefined) : failCode('NOT_FOUND');
}

export async function setCategoryActive(id: string, active: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('car_categories').update({ is_active: active }).eq('id', id).select('id').maybeSingle();
  return error ? fail(error) : data ? ok(undefined) : failCode('NOT_FOUND');
}

export async function listCarImages(carId: string): Promise<CarImage[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('car_images').select('id,storage_path,sort_order,is_primary').eq('car_id', carId).order('sort_order');
  if (error) throw new Error(mapDbError(error));
  return ((data ?? []) as Omit<CarImage, 'url'>[]).map((image) => ({ ...image, url: storageUrl(image.storage_path) }));
}

export async function addCarImage(carId: string, storagePath: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { count, error: countError } = await supabase.from('car_images').select('id', { count: 'exact', head: true }).eq('car_id', carId);
  if (countError) return fail(countError);
  if ((count ?? 0) >= 30) return failCode('VALIDATION_FAILED');
  const { error } = await supabase.from('car_images').insert({ car_id: carId, storage_path: storagePath, sort_order: count ?? 0, is_primary: count === 0 });
  return error ? fail(error) : ok(undefined);
}

export async function setPrimaryCarImage(imageId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc('set_primary_car_image', { p_image_id: imageId });
  return error ? fail(error) : ok(undefined);
}

export async function reorderCarImages(carId: string, imageIds: string[]): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc('reorder_car_images', { p_car_id: carId, p_image_ids: imageIds });
  return error ? fail(error) : ok(undefined);
}

export async function deleteCarImage(imageId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('delete_car_image', { p_image_id: imageId });
  if (error) return fail(error);
  const { error: storageError } = await supabase.storage.from('car-images').remove([data as string]);
  return storageError ? fail(storageError) : ok(undefined);
}

function toCarRow(input: CarInput) {
  return {
    brand: input.brand,
    model: input.model,
    name: input.name,
    year: input.year,
    license_plate: input.licensePlate,
    category_id: input.categoryId,
    transmission: input.transmission,
    fuel_type: input.fuelType,
    seats: input.seats,
    color: input.color,
    daily_price: input.dailyPrice,
    buffer_minutes: input.bufferMinutes,
    description_th: input.descriptionTh,
    description_en: input.descriptionEn,
    features_th: input.featuresTh,
    features_en: input.featuresEn,
    conditions_th: input.conditionsTh,
    conditions_en: input.conditionsEn,
    status: input.status,
  };
}
