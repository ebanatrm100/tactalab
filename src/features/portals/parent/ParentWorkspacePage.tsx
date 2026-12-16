import { useCallback, useEffect, useState } from 'react';
import {
  fetchLinkedChildDetail,
  fetchLinkedChildren,
  type LinkedChildDetail,
  type LinkedChildSummary,
} from './parentApi';

const COLORS = {
  navy: '#142E40',
  teal: '#0D8278',
  mint: '#62D5BC',
  gold: '#E9B85B',
  bg: '#F3F7F7',
  white: '#FFFFFF',
  ink: '#203746',
  muted: '#536773',
  border: '#D9E3E6',
};

function formatDate(value: string | number | null | undefined): string {
  if (value == null || value === '') return '—';
  const parsed = typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isFinite(parsed)) return String(value);
  return new Date(parsed).toLocaleDateString();
}

export function ParentWorkspacePage() {
  const [children, setChildren] = useState<LinkedChildSummary[]>([]);
  const [loadingChildren, setLoadingChildren] = useState(true);
  const [childrenError, setChildrenError] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [detail, setDetail] = useState<LinkedChildDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState('');

  const loadChildren = useCallback(async () => {
    setLoadingChildren(true);
    setChildrenError('');
    try {
      const result = await fetchLinkedChildren();
      setChildren(result.children);
      setSelectedId((current) => {
        if (current && result.children.some((child) => child.id === current)) return current;
        return result.children[0]?.id ?? '';
      });
    } catch (error) {
      setChildrenError(
        error instanceof Error ? error.message : 'Could not load linked children.',
      );
    } finally {
      setLoadingChildren(false);
    }
  }, []);

  useEffect(() => {
    void loadChildren();
  }, [loadChildren]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    let active = true;
    setLoadingDetail(true);
    setDetailError('');
    fetchLinkedChildDetail(selectedId)
      .then((result) => {
        if (active) setDetail(result);
      })
      .catch((error) => {
        if (!active) return;
        setDetail(null);
        setDetailError(
          error instanceof Error ? error.message : 'Could not load this child\'s details.',
        );
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId, children]);

  const child = detail?.child ?? children.find((item) => item.id === selectedId) ?? null;

  return (
    <div className="space-y-6">
      <section
        className="card"
        style={{ background: COLORS.navy, color: COLORS.white, borderColor: COLORS.navy }}
      >
        <p className="text-sm font-semibold" style={{ color: COLORS.mint }}>
          Family portal
        </p>
        <h1 className="mt-1 text-2xl font-black" style={{ color: COLORS.white }}>Family Workspace</h1>
        <p className="mt-2 text-sm" style={{ color: COLORS.bg }}>
          View academic placement, learning progress, and home support for your linked children.
        </p>
      </section>

      {childrenError ? (
        <div className="card space-y-2" role="alert" style={{ borderColor: '#8A1F1F', color: '#8A1F1F' }}>
          <p className="font-semibold">{childrenError}</p>
          <button type="button" className="btn btn-secondary" onClick={() => void loadChildren()}>
            Try again
          </button>
        </div>
      ) : null}

      {loadingChildren ? (
        <p role="status" className="card" style={{ color: COLORS.ink }}>
          Loading linked children…
        </p>
      ) : null}

      {!loadingChildren && !childrenError && children.length === 0 ? (
        <section className="card space-y-2" style={{ borderColor: COLORS.border }}>
          <h2 className="section-title">No linked children yet</h2>
          <p className="text-sm" style={{ color: COLORS.ink }}>
            Your school director links family accounts to verified learners. Contact your school
            office and ask them to link your account to your child. Nothing else is needed from you.
          </p>
        </section>
      ) : null}

      {children.length > 1 ? (
        <div className="card" style={{ borderColor: COLORS.border }}>
          <label className="label" htmlFor="parent-child-select">
            Choose a child
          </label>
          <select
            id="parent-child-select"
            className="select"
            value={selectedId}
            onChange={(event) => setSelectedId(event.target.value)}
          >
            {children.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {detailError ? (
        <p
          role="alert"
          className="card font-semibold"
          style={{ borderColor: '#8A1F1F', color: '#8A1F1F' }}
        >
          {detailError}
        </p>
      ) : null}

      {child ? (
        <>
          {loadingDetail ? (
            <p role="status" className="hint">
              Loading placement and progress…
            </p>
          ) : null}

          <section
            aria-labelledby="parent-placement-heading"
            className="card space-y-3"
            style={{ borderColor: COLORS.border }}
          >
            <h2 id="parent-placement-heading" className="section-title">
              Academic Placement — {child.name}
            </h2>
            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {[
                { label: 'School', value: child.schoolId ?? '—' },
                { label: 'Academic Year', value: child.academicYear || '—' },
                { label: 'Class', value: child.classId ?? '—' },
                { label: 'Grade / Year Level', value: child.gradeLevel || child.classLevel || '—' },
                { label: 'Status', value: child.enrolmentStatus },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-lg border p-3"
                  style={{ borderColor: COLORS.border, background: COLORS.bg }}
                >
                  <dt className="hint" style={{ color: COLORS.muted }}>
                    {item.label}
                  </dt>
                  <dd className="mt-1 font-bold" style={{ color: COLORS.navy }}>
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <section
            aria-labelledby="parent-progress-heading"
            className="card space-y-3"
            style={{ borderColor: COLORS.border }}
          >
            <h2 id="parent-progress-heading" className="section-title">
              Learning Progress
            </h2>
            {detail ? (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  {[
                    { label: 'Completed lessons', value: detail.progressSummary.completedLessons },
                    { label: 'In progress', value: detail.progressSummary.inProgressLessons },
                    { label: 'Progress records', value: detail.progressSummary.totalRecords },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-lg border p-3"
                      style={{ borderColor: COLORS.border, background: COLORS.bg }}
                    >
                      <p className="text-2xl font-black" style={{ color: COLORS.navy }}>
                        {item.value}
                      </p>
                      <p className="hint" style={{ color: COLORS.muted }}>
                        {item.label}
                      </p>
                    </div>
                  ))}
                </div>
                {detail.progressSummary.recentProgress.length === 0 ? (
                  <p className="hint">No progress records yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {detail.progressSummary.recentProgress.map((item) => (
                      <li
                        key={item.id ?? `${item.lessonId}-${item.lastAt ?? ''}`}
                        className="rounded-lg border p-2 text-sm"
                        style={{ borderColor: COLORS.border, background: COLORS.white, color: COLORS.ink }}
                      >
                        <span className="font-semibold" style={{ color: COLORS.navy }}>
                          {item.lessonTitle || item.lessonId || 'Lesson'}
                        </span>{' '}
                        · {item.completed ? 'Completed' : 'In progress'}
                        {item.total > 0 ? ` · ${item.score}/${item.total}` : ''} ·{' '}
                        {formatDate(item.lastAt)}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <p className="hint">Select a child to see progress.</p>
            )}
          </section>

          {detail ? (
            <section
              aria-labelledby="parent-resources-heading"
              className="card space-y-3"
              style={{ borderColor: COLORS.border }}
            >
              <h2 id="parent-resources-heading" className="section-title">
                Home Accessibility Support Resources
              </h2>
              {detail.accessibleResources.length === 0 ? (
                <p className="hint">No resources are available yet.</p>
              ) : (
                <ul className="space-y-2">
                  {detail.accessibleResources.map((resource) => (
                    <li
                      key={`${resource.type ?? 'resource'}-${resource.id}`}
                      className="rounded-lg border p-3"
                      style={{ borderColor: COLORS.border, background: COLORS.bg }}
                    >
                      <p className="font-bold" style={{ color: COLORS.navy }}>
                        {resource.title}
                      </p>
                      <p className="hint" style={{ color: COLORS.muted }}>
                        {resource.subject}
                        {resource.summary ? ` · ${resource.summary}` : ''}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {resource.formats.map((format) => (
                          <span
                            key={format}
                            className="badge"
                            style={{ background: COLORS.white, color: COLORS.ink, border: `1px solid ${COLORS.border}` }}
                          >
                            {format}
                          </span>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}

          {detail && detail.schoolUpdates.length > 0 ? (
            <section
              aria-labelledby="parent-updates-heading"
              className="card space-y-3"
              style={{ borderColor: COLORS.border }}
            >
              <h2 id="parent-updates-heading" className="section-title">
                School Updates
              </h2>
              <ul className="space-y-2">
                {detail.schoolUpdates.map((update, index) => (
                  <li
                    key={update.id ?? `update-${index}`}
                    className="rounded-lg border p-3 text-sm"
                    style={{ borderColor: COLORS.border, background: COLORS.bg, color: COLORS.ink }}
                  >
                    <p className="font-bold" style={{ color: COLORS.navy }}>
                      {update.title}
                    </p>
                    <p className="mt-1">{update.message}</p>
                    <p className="hint mt-1">{formatDate(update.date)}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}

      <section
        aria-labelledby="family-privacy-heading"
        className="card space-y-2"
        style={{ borderColor: COLORS.border, background: COLORS.bg }}
      >
        <h2 id="family-privacy-heading" className="section-title">
          Family Privacy Notice
        </h2>
        <p className="text-sm" style={{ color: COLORS.ink }}>
          You can only see children linked to your account by your school director. Confidential
          teacher notes and sensitive clinical or disability records are never shown here. Family
          access follows Rwanda Law No. 058/2021 on personal data protection.
        </p>
      </section>
    </div>
  );
}
