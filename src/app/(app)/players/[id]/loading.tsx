import { Skeleton, SkeletonRows } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-44 w-full rounded-lg" />
      <Skeleton className="h-9 w-80" />
      <SkeletonRows rows={5} />
    </div>
  );
}
