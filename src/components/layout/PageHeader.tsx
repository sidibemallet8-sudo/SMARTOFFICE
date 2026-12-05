import type { ReactNode } from 'react';
import { HelpTooltip } from '../ui/HelpTooltip';

interface PageHeaderProps {
  title: string;
  subtitle: string;
  helpText?: string;
  actions?: ReactNode;
}

export function PageHeader({
  title,
  subtitle,
  helpText,
  actions,
}: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-3 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-slate-800">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {title}
          </h1>
          {helpText && <HelpTooltip title={title} content={helpText} />}
        </div>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {subtitle}
        </p>
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
}
