import { useMemo, useState, type FormEvent } from 'react';
import {
  VOCAB_CATEGORIES,
  getEffectiveVocabularyStatus,
  searchAndFilterVocabulary,
} from '../../shared/learningMemory.mjs';
import type { LearnerProfile } from '../../shared/personalization.mjs';
import { BookIcon, TrashIcon, VolumeIcon } from '../components/ui/Icons.tsx';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FieldLabel,
  SectionHeader,
  SelectInput,
  TextInput,
} from '../components/ui/Primitives.tsx';
import type {
  VocabReviewOutcome,
  VocabularyVaultItem,
} from '../learning/types.ts';

interface VocabularyVaultPageProps {
  profile: LearnerProfile;
  vocabulary: VocabularyVaultItem[];
  isCallActive: boolean;
  onAddWord: (word: {
    wordOrExpression: string;
    simpleMeaning: string;
    partOfSpeech: string;
    naturalExample: string;
    nativeLanguageMeaning: string | null;
    category: string;
  }) => void;
  onReviewWord: (wordId: string, outcome: VocabReviewOutcome) => void;
  onRemoveWord: (wordId: string) => void;
}

const STATUS_BADGE: Record<
  string,
  { tone: 'slate' | 'cyan' | 'amber' | 'emerald'; label: string }
> = {
  new: { tone: 'slate', label: 'New' },
  learning: { tone: 'cyan', label: 'Learning' },
  due: { tone: 'amber', label: 'Due for Revision' },
  practiced: { tone: 'emerald', label: 'Practiced Successfully' },
};

const SOURCE_LABELS: Record<string, string> = {
  used_by_learner: 'Used by You',
  recommended_upgrade: 'Recommended in Feedback',
  manual: 'Added Manually',
};

export function VocabularyVaultPage({
  profile,
  vocabulary,
  isCallActive,
  onAddWord,
  onReviewWord,
  onRemoveWord,
}: VocabularyVaultPageProps) {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [flashcardActive, setFlashcardActive] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [speechNote, setSpeechNote] = useState<string | null>(null);

  const [newWord, setNewWord] = useState('');
  const [newPos, setNewPos] = useState('expression');
  const [newMeaning, setNewMeaning] = useState('');
  const [newExample, setNewExample] = useState('');
  const [newNative, setNewNative] = useState('');
  const [newCategory, setNewCategory] = useState('everyday');

  const dueOrNewList = useMemo(
    () =>
      vocabulary.filter((item) => {
        const st = getEffectiveVocabularyStatus(item);
        return st === 'due' || st === 'new' || st === 'learning';
      }),
    [vocabulary]
  );

  const dueCount = useMemo(
    () => vocabulary.filter((item) => getEffectiveVocabularyStatus(item) === 'due').length,
    [vocabulary]
  );

  const practicedCount = useMemo(
    () => vocabulary.filter((item) => getEffectiveVocabularyStatus(item) === 'practiced').length,
    [vocabulary]
  );

  const filtered = useMemo(
    () =>
      searchAndFilterVocabulary(vocabulary, {
        query,
        category: categoryFilter,
        status: statusFilter,
        source: sourceFilter,
      }) as VocabularyVaultItem[],
    [vocabulary, query, categoryFilter, statusFilter, sourceFilter]
  );

  const activeFlashcard = dueOrNewList[0] ?? null;

  const handleSpeakWord = (text: string) => {
    setSpeechNote(null);
    if (isCallActive) {
      setSpeechNote('Device pronunciation audio is paused while your Gemini Live voice call is active.');
      return;
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setSpeechNote('Device speech synthesis is unavailable in this browser.');
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.rate = 0.92;
      window.speechSynthesis.speak(utterance);
    } catch {
      setSpeechNote('Device audio playback could not be started.');
    }
  };

  const handleManualAdd = (e: FormEvent) => {
    e.preventDefault();
    if (!newWord.trim() || !newMeaning.trim()) return;
    onAddWord({
      wordOrExpression: newWord.trim(),
      partOfSpeech: newPos.trim() || 'expression',
      simpleMeaning: newMeaning.trim(),
      naturalExample: newExample.trim() || `I practiced using "${newWord.trim()}" today.`,
      nativeLanguageMeaning:
        profile.nativeLanguage !== 'English' && newNative.trim() ? newNative.trim() : null,
      category: newCategory,
    });
    setNewWord('');
    setNewMeaning('');
    setNewExample('');
    setNewNative('');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Vocabulary Vault"
        subtitle="Words from your real conversations, transparent spaced repetition, and device audio practice."
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowAddForm((v) => !v)}
            >
              {showAddForm ? 'Cancel' : 'Add Word Manually'}
            </Button>
            {dueOrNewList.length > 0 && (
              <Button
                size="sm"
                onClick={() => {
                  setFlashcardActive((f) => !f);
                  setRevealed(false);
                }}
              >
                {flashcardActive ? 'Close Flashcards' : `Practice (${dueOrNewList.length})`}
              </Button>
            )}
          </div>
        }
      />

      {/* Genuine Counts */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs text-[#657080]">Saved Words & Expressions</p>
          <p className="mt-1 font-editorial text-2xl font-semibold text-[#172335]">
            {vocabulary.length}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[#657080]">Due for Revision</p>
          <p className="mt-1 font-editorial text-2xl font-semibold text-[#94580A]">{dueCount}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[#657080]">Practiced Successfully</p>
          <p className="mt-1 font-editorial text-2xl font-semibold text-[#15803D]">
            {practicedCount}
          </p>
        </Card>
      </div>

      {speechNote && (
        <div
          role="status"
          className="rounded-xl border border-[#F2D59F] bg-[#FEF8EC] px-4 py-2.5 text-xs text-[#94580A]"
        >
          {speechNote}
        </div>
      )}

      {/* Flashcard Spaced Repetition Mode */}
      {flashcardActive && activeFlashcard && (
        <Card className="space-y-4 border-[#007D80] bg-[#FFFFFF] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge tone="cyan">Spaced Repetition Flashcard</Badge>
            <span className="text-xs text-[#657080]">
              {dueOrNewList.length} item(s) ready for review · Device voice pronunciation
            </span>
          </div>

          <div className="rounded-2xl border border-[#E0DCD5] bg-[#F9F7F3] p-5 text-center">
            <p className="font-editorial text-2xl font-semibold text-[#172335]">
              {activeFlashcard.wordOrExpression}
            </p>
            <p className="mt-1 text-xs text-[#657080]">{activeFlashcard.partOfSpeech}</p>
            <div className="mt-3 flex justify-center">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => handleSpeakWord(activeFlashcard.wordOrExpression)}
              >
                <VolumeIcon className="h-3.5 w-3.5" />
                Listen (Device Audio)
              </Button>
            </div>

            {revealed ? (
              <div className="mt-4 space-y-1.5 border-t border-[#E0DCD5] pt-4 text-left text-sm">
                <p className="text-[#172335]">
                  <strong>Meaning:</strong> {activeFlashcard.simpleMeaning}
                </p>
                <p className="italic text-[#657080]">“{activeFlashcard.naturalExample}”</p>
                {activeFlashcard.nativeLanguageMeaning && (
                  <p className="text-xs text-[#007D80]">
                    <strong>{profile.nativeLanguage}:</strong>{' '}
                    {activeFlashcard.nativeLanguageMeaning}
                  </p>
                )}
              </div>
            ) : (
              <div className="mt-4">
                <Button size="sm" variant="secondary" onClick={() => setRevealed(true)}>
                  Show Meaning & Example
                </Button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                onReviewWord(activeFlashcard.id, 'forgotten');
                setRevealed(false);
              }}
            >
              Forgotten (Review in 1 day)
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                onReviewWord(activeFlashcard.id, 'difficult');
                setRevealed(false);
              }}
            >
              Difficult (Short interval)
            </Button>
            <Button
              size="sm"
              onClick={() => {
                onReviewWord(activeFlashcard.id, 'easy');
                setRevealed(false);
              }}
            >
              Easy (Increase interval)
            </Button>
          </div>
        </Card>
      )}

      {/* Manual Add Word Form */}
      {showAddForm && (
        <Card className="p-5">
          <form onSubmit={handleManualAdd} className="space-y-3">
            <h3 className="text-sm font-semibold text-[#172335]">Add Word or Expression</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FieldLabel label="Word or expression">
                <TextInput
                  required
                  value={newWord}
                  onChange={(e) => setNewWord(e.target.value)}
                  placeholder="e.g., clarify"
                />
              </FieldLabel>
              <FieldLabel label="Part of speech">
                <TextInput
                  value={newPos}
                  onChange={(e) => setNewPos(e.target.value)}
                  placeholder="verb / phrase"
                />
              </FieldLabel>
              <FieldLabel label="Category">
                <SelectInput
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                >
                  {VOCAB_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </SelectInput>
              </FieldLabel>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FieldLabel label="Simple meaning">
                <TextInput
                  required
                  value={newMeaning}
                  onChange={(e) => setNewMeaning(e.target.value)}
                  placeholder="Explain something clearly so there is no confusion"
                />
              </FieldLabel>
              <FieldLabel label="Natural example sentence">
                <TextInput
                  value={newExample}
                  onChange={(e) => setNewExample(e.target.value)}
                  placeholder="Could you clarify the meeting time?"
                />
              </FieldLabel>
            </div>
            {profile.nativeLanguage !== 'English' && (
              <FieldLabel label={`${profile.nativeLanguage} meaning (optional)`}>
                <TextInput
                  value={newNative}
                  onChange={(e) => setNewNative(e.target.value)}
                  placeholder={`Meaning in ${profile.nativeLanguage}`}
                />
              </FieldLabel>
            )}
            <Button type="submit" size="sm">
              Save Word
            </Button>
          </form>
        </Card>
      )}

      {/* Search & Filter Controls */}
      <Card className="space-y-4 p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <TextInput
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search words, meanings, examples..."
          />
          <SelectInput value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="all">All categories</option>
            {VOCAB_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </SelectInput>
          <SelectInput value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All statuses</option>
            <option value="due">Due for revision</option>
            <option value="new">New</option>
            <option value="learning">Learning</option>
            <option value="practiced">Practiced</option>
          </SelectInput>
          <SelectInput value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}>
            <option value="all">All sources</option>
            <option value="used_by_learner">Used by you</option>
            <option value="recommended_upgrade">Recommended in feedback</option>
            <option value="manual">Added manually</option>
          </SelectInput>
        </div>

        <p className="text-[11px] text-[#657080]">
          Pronunciation playback uses your browser&apos;s built-in speech synthesis (separate from Gemini
          Live tutor audio).
        </p>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<BookIcon className="h-5 w-5" />}
            title={
              vocabulary.length === 0
                ? 'Your Vocabulary Vault is empty'
                : 'No matching vocabulary items'
            }
            description={
              vocabulary.length === 0
                ? 'Words extracted from your Phase E2 conversation reviews or saved manually will appear here.'
                : 'Try clearing your search text or filter selections.'
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {filtered.map((item) => {
              const effStatus = getEffectiveVocabularyStatus(item);
              const stBadge = STATUS_BADGE[effStatus] || STATUS_BADGE.new;
              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between space-y-2.5 rounded-2xl border border-[#E0DCD5] bg-[#F9F7F3] p-4 text-xs"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="font-editorial text-base font-semibold text-[#172335]">
                          {item.wordOrExpression}
                        </span>{' '}
                        <span className="text-[11px] text-[#657080]">({item.partOfSpeech})</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={stBadge.tone}>{stBadge.label}</Badge>
                        <Badge tone="slate">{SOURCE_LABELS[item.sourceType] || item.sourceType}</Badge>
                      </div>
                    </div>

                    <p className="text-sm text-[#172335]">{item.simpleMeaning}</p>
                    <p className="italic text-[#657080]">“{item.naturalExample}”</p>
                    {item.nativeLanguageMeaning && (
                      <p className="rounded-lg bg-[#FFFFFF] px-2.5 py-1.5 text-[#172335]">
                        <strong className="text-[#007D80]">{profile.nativeLanguage}:</strong>{' '}
                        {item.nativeLanguageMeaning}
                      </p>
                    )}
                    <p className="text-[11px] text-[#657080]">
                      Category: {item.category} · Added {new Date(item.dateAdded).toLocaleDateString()} ·
                      Reviews: {item.revisionHistory.length} · Next review:{' '}
                      {new Date(item.nextReviewAt).toLocaleDateString()}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E0DCD5] pt-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleSpeakWord(item.wordOrExpression)}
                      >
                        <VolumeIcon className="h-3.5 w-3.5" />
                        Listen
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onReviewWord(item.id, 'easy')}
                      >
                        Mark Easy
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onReviewWord(item.id, 'difficult')}
                      >
                        Difficult
                      </Button>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Remove ${item.wordOrExpression}`}
                      onClick={() => onRemoveWord(item.id)}
                    >
                      <TrashIcon className="h-3.5 w-3.5 text-[#657080] hover:text-[#C83746]" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
