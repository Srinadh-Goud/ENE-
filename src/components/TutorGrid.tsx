import { TUTOR_PROFILES, type TutorId } from '../../shared/personalization.mjs';
import { Badge, Button, Card } from './ui/Primitives.tsx';
import { TutorPortrait } from './voice/TutorPortrait.tsx';

interface TutorGridProps {
  selectedTutorId: TutorId;
  onSelectTutor: (tutorId: TutorId) => void;
  disabled?: boolean;
  compact?: boolean;
}

export function TutorGrid({
  selectedTutorId,
  onSelectTutor,
  disabled = false,
  compact = false,
}: TutorGridProps) {
  return (
    <div className={`grid grid-cols-1 gap-4 ${compact ? 'sm:grid-cols-2' : 'md:grid-cols-2 xl:grid-cols-4'}`}>
      {TUTOR_PROFILES.map((tutor) => {
        const isSelected = tutor.id === selectedTutorId;
        return (
          <Card
            key={tutor.id}
            className={`flex flex-col justify-between p-5 transition ${
              isSelected
                ? 'border-cyan-500/70 bg-gradient-to-b from-cyan-950/30 to-[#0c1222]'
                : 'hover:border-slate-700'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <TutorPortrait tutor={tutor} size="md" />
                <Badge tone={isSelected ? 'cyan' : 'slate'}>Voice: {tutor.voiceName}</Badge>
              </div>

              <div className="mt-4">
                <h3 className="text-base font-semibold text-white">{tutor.name}</h3>
                <p className="text-xs font-medium text-cyan-300">{tutor.title}</p>
              </div>

              <dl className="mt-3 space-y-2 text-xs">
                <div>
                  <dt className="text-slate-500">Personality</dt>
                  <dd className="text-slate-300">{tutor.personality}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Teaching style</dt>
                  <dd className="text-slate-300">{tutor.teachingStyle}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Specialization</dt>
                  <dd className="text-slate-300">{tutor.specialization}</dd>
                </div>
              </dl>
            </div>

            <div className="mt-5">
              <Button
                variant={isSelected ? 'primary' : 'secondary'}
                size="sm"
                className="w-full"
                disabled={disabled}
                onClick={() => onSelectTutor(tutor.id)}
              >
                {isSelected ? 'Selected Tutor' : `Select ${tutor.name}`}
              </Button>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
