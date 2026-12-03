'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ImagePlus, UploadCloud } from 'lucide-react';
import { registerCarImageAction } from '@/actions/car.actions';
import { Button } from '@/components/ui/button';
import { createClient } from '@/lib/supabase/client';

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function CarImageUploader({ carId, locale, remaining, labels }: {
  carId: string;
  locale: string;
  remaining: number;
  labels: { upload: string; uploading: string; invalid: string; failed: string; uploaded: string; remaining: string; limitReached: string };
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const router = useRouter();

  // Upload bytes with the signed-in browser client; Storage RLS checks car.manage before accepting them.
  async function uploadFiles(formData: FormData) {
    const files = formData.getAll('images').filter((value): value is File => value instanceof File && value.size > 0);
    if (!files.length) return;
    if (files.length > remaining) {
      setMessage(labels.limitReached);
      return;
    }
    if (files.some((file) => !ACCEPTED_TYPES.has(file.type) || file.size > MAX_FILE_SIZE)) {
      setMessage(labels.invalid);
      return;
    }

    setBusy(true);
    setMessage('');
    const supabase = createClient();
    let uploadedAny = false;
    try {
      for (const file of files) {
        const path = `${carId}/${crypto.randomUUID()}-${file.name.replace(/[^\p{L}\p{N}._-]/gu, '_')}`;
        const { error: uploadError } = await supabase.storage.from('car-images').upload(path, file, {
          cacheControl: '3600',
          contentType: file.type,
          upsert: false,
        });
        if (uploadError) throw uploadError;

        const metadata = new FormData();
        metadata.set('locale', locale);
        metadata.set('carId', carId);
        metadata.set('storagePath', path);
        const result = await registerCarImageAction(metadata);
        if (!result.ok) {
          await supabase.storage.from('car-images').remove([path]);
          throw new Error(result.error);
        }
        uploadedAny = true;
      }
      setMessage(labels.uploaded);
    } catch {
      setMessage(labels.failed);
    } finally {
      setBusy(false);
      if (uploadedAny) router.refresh();
    }
  }

  return (
    <div className="space-y-2 rounded-xl border border-dashed border-brand-primary/25 bg-canvas p-4 sm:p-5">
      <form action={uploadFiles} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <input type="hidden" name="locale" value={locale} />
        <label className="flex-1 space-y-2 text-sm font-medium">
          <span className="flex items-center gap-2 text-brand-primary"><UploadCloud className="size-4" aria-hidden />{labels.upload}</span>
          <input name="images" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy || remaining === 0}
            className="block min-h-11 w-full rounded-xl border border-brand-primary/15 bg-white px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-light file:px-3 file:py-1 file:font-medium file:text-brand-primary disabled:opacity-60" />
          <span className="block text-xs font-normal text-ink/60">{remaining ? labels.remaining : labels.limitReached}</span>
        </label>
        <Button type="submit" disabled={busy || remaining === 0}><ImagePlus className="size-4" aria-hidden />{busy ? labels.uploading : labels.upload}</Button>
      </form>
      {message ? <p role="status" aria-live="polite" className="text-sm text-ink/70">{message}</p> : null}
    </div>
  );
}
