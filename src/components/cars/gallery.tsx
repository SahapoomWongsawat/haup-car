'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { CarImage } from './car-image';

export function Gallery({ images, name }: { images: string[]; name: string }) {
  const t = useTranslations('car');
  const [i, setI] = useState(0);
  const list = images.length ? images : [undefined];
  const previous = () => setI((current) => (current - 1 + images.length) % images.length);
  const next = () => setI((current) => (current + 1) % images.length);
  return (
    <div className="space-y-3">
      <div className="relative aspect-16/10 overflow-hidden rounded-card bg-brand-light shadow-soft">
        <CarImage src={list[i]} alt={t('imageOf', { name })} className="size-full" />
        {images.length > 1 ? <>
          <button type="button" onClick={previous} aria-label={t('previousImage')} title={t('previousImage')}
            className="absolute left-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full border border-white/70 bg-white/90 text-brand-primary shadow-soft transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-secondary">
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <button type="button" onClick={next} aria-label={t('nextImage')} title={t('nextImage')}
            className="absolute right-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full border border-white/70 bg-white/90 text-brand-primary shadow-soft transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-secondary">
            <ChevronRight className="size-5" aria-hidden />
          </button>
          <span aria-live="polite" className="absolute bottom-3 right-3 rounded-full bg-brand-navy/85 px-3 py-1 text-xs font-medium tabular-nums text-white">
            {t('imageCounter', { current: i + 1, total: images.length })}
          </span>
        </> : null}
      </div>
      {images.length > 1 ? (
        <ul className="flex gap-2 overflow-x-auto pb-1">
          {images.map((src, idx) => (
            <li key={src}>
              <button type="button" onClick={() => setI(idx)} aria-label={`${idx + 1}/${images.length}`} aria-current={idx === i}
                className={`block h-16 w-24 overflow-hidden rounded-lg border-2 ${idx === i ? 'border-brand-secondary' : 'border-transparent opacity-70 hover:opacity-100'}`}>
                <CarImage src={src} alt="" className="size-full" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
