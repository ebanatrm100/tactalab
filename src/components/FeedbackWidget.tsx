import { useState } from 'react';
import type { Locale, Mode } from '../types';
import { randomId } from '../lib/crypto';
import { readKv, writeKv } from '../lib/storage';
import { useApp, useT } from '../state/AppContext';

interface FeedbackEntry {
  id: string;
  lessonId: string;
  mode: Mode;
  locale: Locale;
  rating: 1 | 2 | 3 | 4 | 5;
  barrier: string;
  comment: string;
  createdAt: number;
  role: string;
}

const STORAGE_KEY = 'feedback-log';

export function FeedbackWidget({
  lessonId,
  mode,
  locale,
}: {
  lessonId: string;
  mode: Mode;
  locale: Locale;
}) {
  const { notify, sessionUser } = useApp();
  const t = useT();
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState<5 | 4 | 3 | 2 | 1>(5);
  const [barrier, setBarrier] = useState('');
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    try {
      const existing = (await readKv<FeedbackEntry[]>(STORAGE_KEY)) ?? [];
      const entry: FeedbackEntry = {
        id: randomId('fb'),
        lessonId,
        mode,
        locale,
        rating,
        barrier: barrier.trim().slice(0, 120),
        comment: comment.trim().slice(0, 500),
        createdAt: Date.now(),
        role: sessionUser?.role ?? 'guest',
      };
      await writeKv(STORAGE_KEY, [entry, ...existing].slice(0, 200));
      notify(t('feedbackThanks'), 'success');
      setOpen(false);
      setBarrier('');
      setComment('');
      setRating(5);
    } catch {
      notify('Could not save feedback.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="surface-muted p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">💬 {t('feedbackWidget')}</p>
        <button
          type="button"
          className="btn btn-secondary !min-h-9 !px-3"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
        >
          {open ? t('close') : t('giveFeedback')}
        </button>
      </div>
      {open ? (
        <div className="mt-3 space-y-3">
          <fieldset>
            <legend className="label">{t('rating')}</legend>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('rating')}>
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={rating === value}
                  className="btn btn-secondary !min-h-9 !min-w-9 !px-2"
                  onClick={() => setRating(value as 1 | 2 | 3 | 4 | 5)}
                >
                  {value} ⭐
                </button>
              ))}
            </div>
          </fieldset>
          <div>
            <label className="label" htmlFor="feedback-barrier">
              {t('barrier')}
            </label>
            <input
              id="feedback-barrier"
              className="input"
              value={barrier}
              onChange={(event) => setBarrier(event.target.value)}
              placeholder="e.g. captions too small"
            />
          </div>
          <div>
            <label className="label" htmlFor="feedback-comment">
              {t('comment')}
            </label>
            <textarea
              id="feedback-comment"
              className="textarea !min-h-[5rem]"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
            />
          </div>
          <button type="button" className="btn btn-primary" onClick={() => void submit()} disabled={saving}>
            {saving ? t('loading') : t('submitFeedback')}
          </button>
        </div>
      ) : null}
    </div>
  );
}
