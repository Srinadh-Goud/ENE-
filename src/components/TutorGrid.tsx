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
                ? 'border-[#007D80] bg-[#E6F3F3]/35 ring-1 ring-[#007D80]/20'
                : 'hover:border-[#C9C3B8]'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <TutorPortrait tutor={tutor} size="md" />
                <Badge tone={isSelected ? 'cyan' : 'slate'}>AI · {tutor.voiceName}</Badge>
              </div>

              <div className="mt-4">
                <h3 className="text-base font-semibold text-[#172335]">{tutor.name}</h3>
                <p className="text-xs font-medium text-[#007D80]">{tutor.title}</p>
              </div>

              <dl className="mt-3 space-y-2 text-xs">
                <div>
                  <dt className="text-[#657080]">Personality</dt>
                  <dd className="text-[#172335]">{tutor.personality}</dd>
                </div>
                <div>
                  <dt className="text-[#657080]">Teaching style</dt>
                  <dd className="text-[#172335]">{tutor.teachingStyle}</dd>
                </div>
                <div>
                  <dt className="text-[#657080]">Specialization</dt>
                  <dd className="text-[#172335]">{tutor.specialization}</dd>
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
