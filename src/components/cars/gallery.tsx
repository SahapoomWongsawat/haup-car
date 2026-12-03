'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { CarImage } from './car-image';

export function Gallery({ images, name }: { images: string[]; name: string }) {
  const t = useTranslations('car');
  const [i, setI] = useState(0);
  const list = images.length ? images : [undefined];
  return (
    <div className="space-y-3">
      <div className="aspect-[16/10] overflow-hidden rounded-card bg-brand-light shadow-soft">
        <CarImage src={list[i]} alt={t('imageOf', { name })} className="size-full" />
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
