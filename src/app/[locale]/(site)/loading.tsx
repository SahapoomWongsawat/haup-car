import { PageSkeleton } from '@/components/layout/page-skeleton';

export default function SiteLoading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <PageSkeleton />
    </div>
  );
}
