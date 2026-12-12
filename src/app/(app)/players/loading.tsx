import { Skeleton, SkeletonRows } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <div>
      <Skeleton className="mb-1.5 h-7 w-56" />
      <Skeleton className="mb-5 h-4 w-40" />
      <div className="mb-3 flex gap-3">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-12 w-36" />
        ))}
      </div>
      <SkeletonRows rows={12} />
    </div>
  );
}
