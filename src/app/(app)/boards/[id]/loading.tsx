import { Skeleton, SkeletonRows } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <div>
      <Skeleton className="mb-2 h-3 w-32" />
      <Skeleton className="mb-1.5 h-7 w-72" />
      <Skeleton className="mb-4 h-4 w-96 max-w-full" />
      <div className="mb-3 flex gap-2">
        <Skeleton className="h-9 w-28" />
        <Skeleton className="h-9 w-24" />
      </div>
      <SkeletonRows rows={14} />
    </div>
  );
}
