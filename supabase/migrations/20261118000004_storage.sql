-- HAUP CAR :: 0004 Storage buckets + policies
-- car-images: public read.  payment-slips / customer-documents: PRIVATE (use signed URLs from the server).
-- File convention for private buckets: <user_id>/<uuid>.<ext>  (enforced by policy below and in RPC)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('car-images',         'car-images',         true,  5242880,  array['image/jpeg','image/png','image/webp']),
  ('payment-slips',      'payment-slips',      false, 5242880,  array['image/jpeg','image/png','application/pdf']),
  ('customer-documents', 'customer-documents', false, 10485760, array['image/jpeg','image/png','application/pdf']),
  ('maintenance-images', 'maintenance-images', false, 5242880,  array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- car-images (public bucket: reads need no policy for public URLs)
create policy car_images_write on storage.objects for insert to authenticated
  with check (bucket_id = 'car-images' and public.has_permission('car.manage'));
create policy car_images_update on storage.objects for update to authenticated
  using (bucket_id = 'car-images' and public.has_permission('car.manage'));
create policy car_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'car-images' and public.has_permission('car.manage'));

-- payment-slips
create policy slips_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'payment-slips' and (storage.foldername(name))[1] = auth.uid()::text);
create policy slips_select on storage.objects for select to authenticated
  using (bucket_id = 'payment-slips' and ((storage.foldername(name))[1] = auth.uid()::text or public.has_permission('payment.view')));

-- customer-documents
create policy docs_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'customer-documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy docs_select on storage.objects for select to authenticated
  using (bucket_id = 'customer-documents' and ((storage.foldername(name))[1] = auth.uid()::text or public.has_permission('document.review')));

-- maintenance-images
create policy maint_img_all on storage.objects for all to authenticated
  using (bucket_id = 'maintenance-images' and public.has_permission('maintenance.manage'))
  with check (bucket_id = 'maintenance-images' and public.has_permission('maintenance.manage'));
