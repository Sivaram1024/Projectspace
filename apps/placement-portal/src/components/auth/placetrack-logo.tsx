import { useId } from 'react';
import { cn } from '@/lib/utils';

interface PlaceTrackLogoProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  showTagline?: boolean;
}

/**
 * Official transparent-background PlaceTrack brand mark & wordmark
 * styled with studio obsidian emblem, brushed amber-gold trajectory & glass edge rim.
 */
export function PlaceTrackLogo({
  variant = 'light',
  size = 'md',
  className,
  showTagline = false,
}: PlaceTrackLogoProps) {
  const uid = useId().replace(/:/g, '');
  const gradId = `pt-gold-${uid}`;
  const accentId = `pt-accent-${uid}`;

  const iconDimension =
    size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';

  const textSize =
    size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';

  return (
    <div className={cn('sp-logo inline-flex items-center gap-2.5 select-none', className)}>
      <svg
        viewBox="0 0 44 44"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn(iconDimension, 'shrink-0 drop-shadow-[0_4px_12px_rgba(229,169,82,0.22)]')}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="4" y1="4" x2="40" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFE1A4" />
            <stop offset="52%" stopColor="#F0C671" />
            <stop offset="100%" stopColor="#C39340" />
          </linearGradient>
          <linearGradient id={accentId} x1="12" y1="30" x2="36" y2="10" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#C39340" />
            <stop offset="55%" stopColor="#F0C671" />
            <stop offset="100%" stopColor="#FFE1A4" />
          </linearGradient>
        </defs>

        <path d="M2 12 22 2l20 10-20 10Z" fill={`url(#${gradId})`} />
        <path d="m2 21 6-3 14 7 14-7 6 3-20 10Z" fill={`url(#${accentId})`} />
        <path d="m2 30 6-3 14 7 14-7 6 3-20 10Z" fill={`url(#${gradId})`} />
      </svg>

      <div className="flex flex-col leading-none">
        <span
          className={cn(
            'font-display font-bold tracking-tight',
            textSize,
            variant === 'dark' ? 'text-[#F3F5F8]' : 'text-[#F3F5F8]'
          )}
        >
          Place<span className="text-[#F0C671]">Track</span>
        </span>
        {showTagline && (
          <span className="mt-0.5 text-[10px] font-medium tracking-wider uppercase text-[#B2B9C5]">
            Placement &amp; Skill Intelligence
          </span>
        )}
      </div>
    </div>
  );
}
