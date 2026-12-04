export default function EditorLoading() {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="border-b border-ga-border px-6 py-3">
        <div className="h-8 w-48 animate-pulse rounded-full bg-ga-elevated" />
      </div>
      <div className="flex min-h-0 flex-1 gap-0">
        <div className="hidden w-72 shrink-0 border-r border-ga-border p-4 md:block">
          <div className="h-4 w-24 animate-pulse rounded bg-ga-elevated" />
          <div className="mt-4 space-y-2">
            {Array.from({ length: 8 }, (_, index) => (
              <div
                key={index}
                className="h-16 animate-pulse rounded-lg bg-ga-elevated"
              />
            ))}
          </div>
        </div>
        <div className="min-w-0 flex-1 p-6">
          <div className="h-7 w-56 animate-pulse rounded bg-ga-elevated" />
          <div className="mt-2 h-4 w-80 max-w-full animate-pulse rounded bg-ga-elevated/70" />
          <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }, (_, index) => (
              <div
                key={index}
                className="h-64 animate-pulse rounded-xl border border-ga-border bg-ga-card"
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
