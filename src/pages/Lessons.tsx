import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MODE_META } from '../data/modes';
import { useApp, useT } from '../state/AppContext';

export function Lessons() {
  const { lessonsForUser, sessionUser } = useApp();
  const t = useT();
  const [query, setQuery] = useState('');

  const filtered = lessonsForUser.filter((lesson) => {
    const haystack = `${lesson.title} ${lesson.titleRw} ${lesson.subject} ${lesson.summary}`.toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-black">{t('lessons')}</h1>
        {sessionUser?.role === 'teacher' ? (
          <Link to="/studio" className="btn btn-primary">
            + {t('newLesson')}
          </Link>
        ) : null}
      </div>

      <div className="card">
        <label className="label" htmlFor="lesson-search">
          {t('chooseLesson')}
        </label>
        <input
          id="lesson-search"
          className="input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by title, subject or summary"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="card text-center">
          <p className="hint">{t('noLessons')}</p>
          {sessionUser?.role === 'teacher' ? (
            <Link to="/studio" className="btn btn-primary mt-3">
              {t('createFirst')}
            </Link>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filtered.map((lesson) => (
            <Link key={lesson.id} to={`/lesson/${lesson.id}`} className="card block no-underline">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold">{lesson.title}</p>
                  <p className="hint">
                    {lesson.subject}
                  </p>
                  <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
                    {lesson.summary.slice(0, 130)}
                  </p>
                </div>
                <span className="badge shrink-0">{lesson.language.toUpperCase()}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-1">
                <span className="badge">{lesson.published ? t('published') : t('draft')}</span>
                {lesson.quiz.length ? <span className="badge">{lesson.quiz.length} quiz</span> : null}
                {lesson.glossary.length ? <span className="badge">{lesson.glossary.length} glossary</span> : null}
              </div>
              <p className="mt-3 text-sm font-semibold" style={{ color: 'var(--accent)' }}>
                {t('open')} →
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
