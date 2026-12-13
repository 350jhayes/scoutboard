import { Skeleton, SkeletonRows } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <div>
      <Skeleton className="mb-5 h-7 w-64" />
      <div className="grid gap-4 lg:grid-cols-3">
        <SkeletonRows rows={6} className="lg:col-span-2" />
        <SkeletonRows rows={6} />
      </div>
    </div>
  );
}
