import { cn } from '../../utils/cn';

interface LogoProps {
  compact?: boolean;
  className?: string;
  showTagline?: boolean;
}

export function Logo({
  compact = false,
  className,
  showTagline = false,
}: LogoProps) {
  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <img
        src="/brand/smartoffice-icon-cutout.png"
        alt="SMARTOFFICE"
        width={34}
        height={34}
        className="h-8 w-8 shrink-0 object-contain"
      />
      {!compact && (
        <div className="min-w-0">
          <span className="block font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-white">
            SMARTOFFICE
          </span>
          {showTagline && (
            <span className="block text-[10px] font-medium tracking-wide text-slate-500 whitespace-nowrap dark:text-slate-400">
              OCTA Technology Group
            </span>
          )}
        </div>
      )}
    </div>
  );
}
