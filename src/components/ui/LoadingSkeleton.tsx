export function LoadingSkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Chargement en cours">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="flex h-11 items-center justify-between gap-4 rounded-md border border-slate-200 bg-slate-50/70 px-4 dark:border-slate-800 dark:bg-slate-900/50"
        >
          <div className="h-3 w-1/2 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-3 w-20 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        </div>
      ))}
    </div>
  );
}
