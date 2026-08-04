export function RouteSkeleton() {
  return (
    <div className="min-h-screen bg-gradient-hero px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl animate-pulse space-y-5">
        <div className="h-8 w-56 rounded-lg bg-muted/70" />
        <div className="h-4 w-72 rounded bg-muted/50" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl bg-card/80 shadow-card" />
          ))}
        </div>
        <div className="h-72 rounded-2xl bg-card/70 shadow-card" />
      </div>
    </div>
  );
}
