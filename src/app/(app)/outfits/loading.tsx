import { OutfitCardSkeleton } from "@/components/brand/outfit-card"

export default function Loading() {
  return (
    <div>
      <div className="shimmer mb-3 h-3 w-24 rounded" />
      <div className="shimmer mb-10 h-12 w-72 rounded" />
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <OutfitCardSkeleton key={i} />
        ))}
      </div>
    </div>
  )
}
