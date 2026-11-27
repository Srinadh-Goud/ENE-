import { useState } from 'react';

interface EneLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showFullName?: boolean;
}

/**
 * Displays the original ENE logo asset when placed at /ene-logo.png,
 * falling back cleanly to a typographic wordmark without inventing a replacement emblem.
 */
export function EneLogo({ size = 'md', showFullName = false }: EneLogoProps) {
  const [hasAsset, setHasAsset] = useState(true);
  const imgDims = size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-10 w-10' : 'h-8 w-8';
  const wordSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <div className="inline-flex items-center gap-2.5">
      {hasAsset && (
        <img
          src="/ene-logo.png"
          alt="ENE"
          onError={() => setHasAsset(false)}
          className={`${imgDims} shrink-0 rounded-lg object-contain`}
        />
      )}
      <div className="min-w-0 leading-tight">
        <div className="flex items-baseline gap-1.5">
          <span className={`font-editorial font-semibold tracking-tight text-[#172335] ${wordSize}`}>
            ENE
          </span>
          <span className="h-1.5 w-1.5 rounded-full bg-[#007D80]" aria-hidden="true" />
        </div>
        {showFullName && (
          <p className="truncate text-[11px] font-medium text-[#657080]">
            Ee Nagaraniki Emaindi
          </p>
        )}
      </div>
    </div>
  );
}
