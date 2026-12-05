import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Info,
  XCircle,
} from 'lucide-react';
import { cn } from '../../utils/cn';

export type SemanticTone = 'success' | 'warning' | 'danger' | 'neutral' | 'info';

interface StatusIndicatorProps {
  tone: SemanticTone;
  label: string;
  className?: string;
}

const TONE_TEXT_CLASSES: Record<SemanticTone, string> = {
  success: 'text-emerald-700 dark:text-emerald-400',
  warning: 'text-amber-700 dark:text-amber-400',
  danger: 'text-red-700 dark:text-red-400',
  info: 'text-blue-700 dark:text-blue-400',
  neutral: 'text-slate-600 dark:text-slate-400',
};

const TONE_ICONS: Record<SemanticTone, typeof CheckCircle2> = {
  success: CheckCircle2,
  warning: Clock,
  danger: XCircle,
  info: Info,
  neutral: AlertCircle,
};

/**
 * Indicateur sémantique sobre sans pilule ni pastille décorative :
 * associe systématiquement une icône explicite et un libellé texte.
 */
export function StatusIndicator({
  tone,
  label,
  className,
}: StatusIndicatorProps) {
  const Icon = TONE_ICONS[tone];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0',
        TONE_TEXT_CLASSES[tone],
        className
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
