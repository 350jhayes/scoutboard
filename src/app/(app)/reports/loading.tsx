import { Skeleton, SkeletonRows } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <div>
      <Skeleton className="mb-1.5 h-7 w-64" />
      <Skeleton className="mb-5 h-4 w-32" />
      <div className="mb-3 flex items-end justify-between gap-3">
        <Skeleton className="h-9 w-80" />
        <Skeleton className="h-12 w-36" />
      </div>
      <SkeletonRows rows={12} />
    </div>
  );
}
