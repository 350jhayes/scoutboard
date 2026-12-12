import { Skeleton, SkeletonRows } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <div>
      <Skeleton className="mb-5 h-7 w-40" />
      <SkeletonRows rows={8} />
    </div>
  );
}
