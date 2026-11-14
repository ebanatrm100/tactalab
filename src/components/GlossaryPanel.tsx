import { useRef, useState } from 'react';
import type { GlossaryEntry, GlossaryMedia, Lesson, Locale } from '../types';
import { sanitizeLine } from '../lib/adapt';
import { randomId } from '../lib/crypto';
import { useApp, useT } from '../state/AppContext';

const MAX_MEDIA_BYTES = 3 * 1024 * 1024;

function isSafeMediaUrl(value: string): boolean {
  return /^(https?:\/\/|\/|data:(image|video)\/)/i.test(value.trim());
}

export function GlossaryPanel({
  lesson,
  locale,
  canEdit,
}: {
  lesson: Lesson;
  locale: Locale;
  canEdit: boolean;
}) {
  const { saveLesson, notify } = useApp();
  const t = useT();
  const [editing, setEditing] = useState<string | null>(null);
  const [url, setUrl] = useState('');
  const [alt, setAlt] = useState('');
  const [keyword, setKeyword] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  const updateMedia = async (entryId: string, media: GlossaryMedia | undefined) => {
    const glossary = lesson.glossary.map((entry) =>
      entry.id === entryId ? { ...entry, media } : entry,
    );
    await saveLesson({ ...lesson, glossary });
    setEditing(null);
    setUrl('');
    setAlt('');
    setKeyword('');
    notify(media ? t('signCardSaved') : t('removeMedia'), 'success');
  };

  const attachFromUrl = (entry: GlossaryEntry) => {
    const trimmed = url.trim();
    if (!isSafeMediaUrl(trimmed)) {
      notify('Use an https:// video/GIF/image link or upload a file.', 'error');
      return;
    }
    const kind = /\.(mp4|webm|ogv|mov)(\?|#|$)/i.test(trimmed) || /^data:video\//i.test(trimmed)
      ? 'video'
      : 'image';
    void updateMedia(entry.id, {
      kind,
      src: trimmed,
      alt: sanitizeLine(alt || `${entry.term} sign language card`, 160),
    });
  };

  const attachFromFile = async (entry: GlossaryEntry, file: File) => {
    if (file.size > MAX_MEDIA_BYTES) {
      notify('Please use a file smaller than 3 MB so it fits in offline storage.', 'error');
      return;
    }
    const kind = file.type.startsWith('video/') ? 'video' : file.type.startsWith('image/') ? 'image' : null;
    if (!kind) {
      notify('Only video or image files can be attached.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result ?? '');
      if (!isSafeMediaUrl(src)) return;
      void updateMedia(entry.id, {
        kind,
        src,
        alt: sanitizeLine(alt || file.name || `${entry.term} sign card`, 160),
      });
      if (fileInput.current) fileInput.current.value = '';
    };
    reader.onerror = () => notify('Could not read that file.', 'error');
    reader.readAsDataURL(file);
  };

  const addTerm = async () => {
    const term = sanitizeLine(keyword, 60);
    if (!term) return;
    const entry: GlossaryEntry = {
      id: randomId('g'),
      term,
      termRw: term,
      definition:
        locale === 'rw' ? 'Ijambo ryongewe n\'umwarimu.' : 'Vocabulary added by the teacher.',
      definitionRw: 'Ijambo ryongewe n\'umwarimu.',
      emoji: '🆕',
    };
    await saveLesson({ ...lesson, glossary: [...lesson.glossary, entry] });
    setKeyword('');
    notify('Vocabulary term added', 'success');
  };

  return (
    <div>
      <p className="hint mb-4">{t('glossaryHint')}</p>

      <ul className="space-y-4">
        {lesson.glossary.map((entry) => {
          const definition = locale === 'rw' ? entry.definitionRw : entry.definition;
          return (
            <li key={entry.id} className="surface-muted overflow-hidden !p-0">
              <div className="flex flex-wrap items-start gap-3 p-4">
                <span
                  aria-hidden="true"
                  className="grid h-12 w-12 shrink-0 place-items-center rounded-xl text-2xl"
                  style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
                >
                  {entry.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-bold">
                    {locale === 'rw' ? entry.termRw : entry.term}
                    <span className="hint ml-2 font-normal">
                      {locale === 'rw' ? entry.term : entry.termRw}
                    </span>
                  </p>
                  <p className="mt-1 text-sm">{definition}</p>
                  <p className="hint mt-1 text-xs">🤟🏾 {t('signLanguage')}</p>
                </div>
                {canEdit ? (
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      className="btn btn-secondary !min-h-9 !px-2 text-sm"
                      onClick={() => {
                        setEditing(editing === entry.id ? null : entry.id);
                        setUrl(entry.media?.src.startsWith('data:') ? '' : entry.media?.src ?? '');
                        setAlt(entry.media?.alt ?? '');
                      }}
                      aria-expanded={editing === entry.id}
                    >
                      {entry.media ? t('edit') : t('attachSign')}
                    </button>
                    {entry.media ? (
                      <button
                        type="button"
                        className="btn btn-ghost !min-h-9 !px-2 text-sm"
                        onClick={() => void updateMedia(entry.id, undefined)}
                      >
                        {t('removeMedia')}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {entry.media ? (
                <div className="border-t px-4 pb-4 pt-3" style={{ borderColor: 'var(--border)' }}>
                  {entry.media.kind === 'video' ? (
                    <video
                      className="max-h-64 w-full rounded-lg border"
                      style={{ borderColor: 'var(--border)', background: '#000' }}
                      controls
                      preload="metadata"
                      src={entry.media.src}
                      poster={entry.media.poster}
                      aria-label={entry.media.alt}
                    >
                      <track kind="captions" />
                      {entry.media.alt}
                    </video>
                  ) : (
                    <img
                      className="max-h-64 w-full rounded-lg border object-contain"
                      style={{ borderColor: 'var(--border)', background: 'var(--card)' }}
                      src={entry.media.src}
                      alt={entry.media.alt}
                    />
                  )}
                </div>
              ) : (
                <p className="border-t px-4 py-2 text-sm" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
                  {t('noMedia')}
                </p>
              )}

              {canEdit && editing === entry.id ? (
                <div className="border-t p-4" style={{ borderColor: 'var(--border)' }}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="label" htmlFor={`media-url-${entry.id}`}>
                        {t('mediaUrl')}
                      </label>
                      <input
                        id={`media-url-${entry.id}`}
                        className="input"
                        type="url"
                        inputMode="url"
                        placeholder="https://…/asl-water.mp4"
                        value={url}
                        onChange={(event) => setUrl(event.target.value)}
                      />
                    </div>
                    <div>
                      <label className="label" htmlFor={`media-alt-${entry.id}`}>
                        {t('mediaAlt')}
                      </label>
                      <input
                        id={`media-alt-${entry.id}`}
                        className="input"
                        value={alt}
                        onChange={(event) => setAlt(event.target.value)}
                        placeholder={`${entry.term} — sign language`}
                      />
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button type="button" className="btn btn-primary" onClick={() => attachFromUrl(entry)}>
                      {t('saveCard')}
                    </button>
                    <label className="btn btn-secondary cursor-pointer">
                      {t('chooseFile')}
                      <input
                        ref={fileInput}
                        type="file"
                        accept="image/*,video/*"
                        className="sr-only"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (file) void attachFromFile(entry, file);
                        }}
                      />
                    </label>
                    <span className="hint">{t('signCardHelp')}</span>
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      {canEdit ? (
        <div className="mt-6 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
          <label className="label" htmlFor="new-term">
            Add a new vocabulary term
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id="new-term"
              className="input max-w-sm"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="e.g. evaporation"
            />
            <button type="button" className="btn btn-secondary" onClick={() => void addTerm()}>
              + {t('attachSign')}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
