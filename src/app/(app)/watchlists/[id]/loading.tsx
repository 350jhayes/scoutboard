import { Skeleton, SkeletonRows } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <div>
      <Skeleton className="mb-2 h-3 w-20" />
      <Skeleton className="mb-1.5 h-7 w-60" />
      <Skeleton className="mb-4 h-4 w-48" />
      <SkeletonRows rows={8} />
    </div>
  );
}
