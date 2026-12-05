import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from '../ui/Card';

export interface KpiCardData {
  id: string;
  label: string;
  value: number | null;
  emptyLabel: string;
  contextText: string;
  href: string;
  linkLabel: string;
}

interface KpiGridProps {
  items: KpiCardData[];
}

export function KpiGrid({ items }: KpiGridProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => (
        <Card
          key={item.id}
          padding="md"
          className="flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {item.label}
              </span>
              <Link
                to={item.href}
                aria-label={`${item.label} — ${item.linkLabel}`}
                className="inline-flex items-center gap-0.5 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0 dark:text-blue-400"
              >
                <span>{item.linkLabel}</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <p className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
              {item.value !== null && item.value > 0 ? item.value : '0'}
            </p>
          </div>

          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {item.value !== null && item.value > 0
              ? item.contextText
              : item.emptyLabel}
          </p>
        </Card>
      ))}
    </div>
  );
}
