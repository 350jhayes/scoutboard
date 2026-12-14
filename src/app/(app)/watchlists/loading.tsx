import { Skeleton, SkeletonRows } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <div>
      <Skeleton className="mb-1.5 h-7 w-40" />
      <Skeleton className="mb-5 h-4 w-80 max-w-full" />
      <div className="grid gap-4 xl:grid-cols-2">
        <SkeletonRows rows={5} />
        <SkeletonRows rows={5} />
      </div>
    </div>
  );
}
