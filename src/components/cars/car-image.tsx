/* eslint-disable @next/next/no-img-element -- remote Supabase Storage URLs / SVG placeholder; sized by CSS */
export const PLACEHOLDER_SRC = '/images/placeholders/car.svg';

export function CarImage({ src, alt, className = '' }: { src?: string; alt: string; className?: string }) {
  return <img src={src ?? PLACEHOLDER_SRC} alt={alt} loading="lazy" decoding="async" className={`block size-full object-cover ${className}`} />;
}
