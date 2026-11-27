import { useState } from 'react';
import type { TutorProfile } from '../../../shared/personalization.mjs';

interface TutorPortraitProps {
  tutor: TutorProfile;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  speaking?: boolean;
  audioLevel?: number;
}

const SIZE_CLASSES = {
  sm: 'h-10 w-10',
  md: 'h-14 w-14',
  lg: 'h-24 w-24',
  xl: 'h-36 w-36 sm:h-44 sm:w-44',
};

/**
 * Displays a realistic tutor portrait with subtle audio-reactive ring driven
 * strictly by live output audio RMS energy (never simulated lip-sync).
 */
export function TutorPortrait({
  tutor,
  size = 'lg',
  speaking = false,
  audioLevel = 0,
}: TutorPortraitProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const clampedLevel = speaking ? Math.min(1, Math.max(0, audioLevel)) : 0;
  const ringScale = 1 + Math.min(0.16, clampedLevel * 0.65);

  return (
    <div className={`relative inline-flex items-center justify-center ${SIZE_CLASSES[size]}`}>
      {speaking && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-2 rounded-full border-2 border-cyan-400/70 transition-transform duration-100"
          style={{
            transform: `scale(${ringScale})`,
            opacity: 0.35 + clampedLevel * 0.65,
          }}
        />
      )}
      <div className="relative h-full w-full overflow-hidden rounded-full border border-slate-700/80 bg-gradient-to-br from-slate-800 to-slate-950 shadow-lg">
        {!imgFailed ? (
          <img
            src={tutor.avatarPath}
            alt={`${tutor.name} — ${tutor.title}`}
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover object-top"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-lg font-semibold text-cyan-300">
            {tutor.name.slice(0, 2).toUpperCase()}
          </div>
        )}
      </div>
    </div>
  );
}
