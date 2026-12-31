export default function AppLoading() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Loading">
      <div className="space-y-2">
        <div className="h-7 w-44 rounded-lg bg-slate-200/80" />
        <div className="h-4 w-64 rounded-md bg-slate-200/60" />
      </div>
      <div className="h-32 rounded-xl border border-slate-200 bg-white p-5">
        <div className="h-7 w-32 rounded-md bg-slate-200/70" />
        <div className="mt-3 h-4 w-56 rounded-md bg-slate-100" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-24 rounded-xl border border-slate-200 bg-white p-4"
          >
            <div className="h-3 w-20 rounded bg-slate-200/70" />
            <div className="mt-3 h-7 w-16 rounded bg-slate-200/80" />
          </div>
        ))}
      </div>
    </div>
  );
}
