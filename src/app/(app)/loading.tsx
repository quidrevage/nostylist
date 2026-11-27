export default function Loading() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading">
      <div>
        <div className="shimmer h-3 w-28 rounded" />
        <div className="shimmer mt-4 h-12 w-72 max-w-full rounded" />
      </div>
      <div className="shimmer h-80 w-full rounded-2xl" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="shimmer h-28 rounded-2xl" />
        ))}
      </div>
    </div>
  )
}
