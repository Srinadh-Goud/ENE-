import { useState } from 'react';
import type { TutorProfile } from '../../../shared/personalization.mjs';

interface TutorPortraitProps {
  tutor: TutorProfile;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'stage';
  speaking?: boolean;
  audioLevel?: number;
  rounded?: 'full' | '2xl';
}

const SIZE_CLASSES = {
  sm: 'h-10 w-10',
  md: 'h-14 w-14',
  lg: 'h-24 w-24',
  xl: 'h-36 w-36 sm:h-44 sm:w-44',
  stage: 'h-52 w-52 sm:h-64 sm:w-64',
};

/**
 * Displays a natural tutor portrait with subtle audio-reactive speaking halo
 * driven strictly by output audio RMS energy (never simulated lip-sync).
 */
export function TutorPortrait({
  tutor,
  size = 'lg',
  speaking = false,
  audioLevel = 0,
  rounded = 'full',
}: TutorPortraitProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const clampedLevel = speaking ? Math.min(1, Math.max(0, audioLevel)) : 0;
  const ringScale = 1 + Math.min(0.12, clampedLevel * 0.45);
  const radiusClass = rounded === '2xl' ? 'rounded-3xl' : 'rounded-full';

  return (
    <div className={`relative inline-flex items-center justify-center ${SIZE_CLASSES[size]}`}>
      {speaking && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-2.5 ${radiusClass} border-2 border-[#007D80] transition-transform duration-150`}
          style={{
            transform: `scale(${ringScale})`,
            opacity: 0.25 + clampedLevel * 0.65,
          }}
        />
      )}
      <div
        className={`relative h-full w-full overflow-hidden ${radiusClass} border border-[#E0DCD5] bg-[#F2EFE8] shadow-sm`}
      >
        {!imgFailed ? (
          <img
            src={tutor.avatarPath}
            alt={`${tutor.name} — ${tutor.title}`}
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover object-top"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-lg font-semibold text-[#007D80]">
            {tutor.name.slice(0, 2).toUpperCase()}
          </div>
        )}
      </div>
    </div>
  );
}
