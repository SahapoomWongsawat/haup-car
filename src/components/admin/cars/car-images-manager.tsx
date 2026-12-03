import { ArrowDown, ArrowUp, Image as ImageIcon, Star, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CarImage } from '@/components/cars/car-image';
import { CarImageUploader } from '@/components/admin/cars/car-image-uploader';
import { ConfirmSubmitButton } from '@/components/admin/confirm-submit-button';
import { deleteCarImageAction, reorderCarImagesAction, setPrimaryCarImageAction } from '@/actions/car.actions';
import type { CarImage as CarImageRow } from '@/services/admin-car.service';

export function CarImagesManager({ carId, locale, images, labels }: {
  carId: string;
  locale: string;
  images: CarImageRow[];
  labels: {
    title: string; help: string; noImages: string; primary: string; setPrimary: string;
    delete: string; confirmDelete: string; up: string; down: string; upload: string; uploading: string; invalid: string; failed: string; uploaded: string; remaining: string; limitReached: string;
  };
}) {
  return (
    <section className="space-y-4 rounded-card border border-brand-primary/10 bg-surface p-5 shadow-soft sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-light text-brand-primary"><ImageIcon className="size-4" aria-hidden /></span>
        <div><h2 className="font-semibold text-brand-primary">{labels.title}</h2><p className="text-sm text-ink/60">{labels.help}</p></div>
      </div>

      {/* Image controls submit only stable IDs; the server verifies ownership and car.manage permission. */}
      {images.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {images.map((image, index) => {
            const reordered = [...images];
            return (
              <li key={image.id} className="group overflow-hidden rounded-xl border border-brand-primary/10 bg-white transition-colors hover:border-brand-secondary/40">
                <div className="relative aspect-16/10 bg-brand-light">
                  <CarImage src={image.url} alt={`${labels.title} ${index + 1}`} className="size-full" />
                  {image.is_primary ? <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-brand-navy/90 px-2.5 py-1 text-xs font-medium text-white"><Star className="size-3 fill-current" aria-hidden />{labels.primary}</span> : null}
                </div>
                <div className="space-y-2 p-3">
                  <div className="flex min-h-9 flex-wrap items-center gap-2">
                    {!image.is_primary ? (
                      <form action={setPrimaryCarImageAction}>
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="carId" value={carId} />
                        <input type="hidden" name="imageId" value={image.id} />
                        <Button type="submit" variant="outline" size="sm"><Star className="size-4" aria-hidden />{labels.setPrimary}</Button>
                      </form>
                    ) : null}
                    {index > 0 ? (
                      <form action={reorderCarImagesAction}>
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="carId" value={carId} />
                        {[...reordered.slice(0, index - 1), reordered[index]!, reordered[index - 1]!, ...reordered.slice(index + 1)].map((row) => <input key={row.id} type="hidden" name="imageId" value={row.id} />)}
                        <Button type="submit" variant="outline" size="sm" aria-label={labels.up} title={labels.up}><ArrowUp className="size-4" aria-hidden /></Button>
                      </form>
                    ) : null}
                    {index < images.length - 1 ? (
                      <form action={reorderCarImagesAction}>
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="carId" value={carId} />
                        {[...reordered.slice(0, index), reordered[index + 1]!, reordered[index]!, ...reordered.slice(index + 2)].map((row) => <input key={row.id} type="hidden" name="imageId" value={row.id} />)}
                        <Button type="submit" variant="outline" size="sm" aria-label={labels.down} title={labels.down}><ArrowDown className="size-4" aria-hidden /></Button>
                      </form>
                    ) : null}
                    <form action={deleteCarImageAction}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="carId" value={carId} />
                      <input type="hidden" name="imageId" value={image.id} />
                      <ConfirmSubmitButton confirmMessage={labels.confirmDelete} variant="danger" size="sm" aria-label={labels.delete} title={labels.delete}><Trash2 className="size-4" aria-hidden /></ConfirmSubmitButton>
                    </form>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : <p className="rounded-xl bg-canvas p-4 text-sm text-ink/70">{labels.noImages}</p>}

      <CarImageUploader carId={carId} locale={locale} remaining={Math.max(0, 30 - images.length)} labels={{ upload: labels.upload, uploading: labels.uploading, invalid: labels.invalid, failed: labels.failed, uploaded: labels.uploaded, remaining: labels.remaining, limitReached: labels.limitReached }} />
    </section>
  );
}
