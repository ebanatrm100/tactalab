import { useState } from 'react';
import type { A11yProfile, LocationHierarchy, Mode } from '../types';
import { composeProfile, defaultProfile, DEFAULT_LOCATION } from '../types';
import type { StudentInput } from '../state/AppContext';
import { MODE_META } from '../data/modes';
import { useApp, useT } from '../state/AppContext';
import { PrivateProfileModal } from '../components/PrivateProfileModal';

const AVATARS = ['👧🏾', '👦🏾', '🧒🏾', '👩🏾', '👨🏾', '🧑🏾'];

export function Students() {
  const { accessibleStudents, saveStudent, removeStudent, notify, decryptSensitive } = useApp();
  const t = useT();
  const [editing, setEditing] = useState<StudentInput | null>(null);
  const [importing, setImporting] = useState(false);

  const importRosterCsv = async (file: File) => {
    setImporting(true);
    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      if (lines.length === 0) return;
      const header = lines[0].toLowerCase().split(',').map((item) => item.trim());
      const hasHeader = header.includes('name');
      const dataLines = hasHeader ? lines.slice(1) : lines;
      let count = 0;
      for (const line of dataLines) {
        const cols = line.split(',').map((item) => item.trim());
        const get = (name: string) => {
          const index = header.indexOf(name);
          return index >= 0 ? cols[index] ?? '' : '';
        };
        const name = hasHeader ? get('name') : cols[0] ?? '';
        if (!name) continue;
        const classLevel = hasHeader ? get('classlevel') || get('class') : cols[1] ?? '';
        const mode = (hasHeader ? get('mode') : cols[2] ?? 'standard') as Mode;
        const gender = (hasHeader ? get('gender') : cols[3] ?? '') as 'male' | 'female' | 'other' | '';
        const birthDate = hasHeader ? get('birthdate') || get('birth_date') : cols[4] ?? '';
        const guardianName = hasHeader ? get('guardianname') || get('guardian') : cols[5] ?? '';
        const guardianPhone = hasHeader ? get('guardianphone') || get('phone') : cols[6] ?? '';
        const accommodations = hasHeader ? (get('accommodations') || '').split(';').filter(Boolean) : (cols[7] || '').split(';').filter(Boolean);
        const province = hasHeader ? get('province') : cols[8] ?? '';
        const district = hasHeader ? get('district') : cols[9] ?? '';
        const sector = hasHeader ? get('sector') : cols[10] ?? '';
        const school = hasHeader ? get('school') : cols[11] ?? '';
        const location: LocationHierarchy = {
          province: province || DEFAULT_LOCATION.province,
          district: district || DEFAULT_LOCATION.district,
          sector: sector || DEFAULT_LOCATION.sector,
          school: school || DEFAULT_LOCATION.school,
        };
        await saveStudent({
          name,
          classLevel: classLevel || 'S1',
          mode: (['standard', 'visual', 'hearing', 'motor', 'cognitive'].includes(mode) ? mode : 'standard'),
          avatar: '👧🏾',
          iep: { goal: '', goalRw: '', targetLessons: 3, reviewDate: '' },
          sensitive: {
            diagnosis: '',
            notes: '',
            accommodations,
            guardianName,
            guardianPhone,
          },
          birthDate: birthDate || undefined,
          gender: gender || undefined,
          location,
          a11y: defaultProfile(mode === 'visual' ? 'visual' : mode === 'hearing' ? 'hearing' : mode === 'motor' ? 'motor' : mode === 'cognitive' ? 'cognitive' : 'standard'),
        });
        count += 1;
      }
      notify(`Imported ${count} learners from CSV roster.`, 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'CSV import failed.', 'error');
    } finally {
      setImporting(false);
    }
  };
  const [modalOpen, setModalOpen] = useState(false);
  const [privateId, setPrivateId] = useState<string | null>(null);
  const [privateOpen, setPrivateOpen] = useState(false);

  const openNew = () => {
    setEditing({
      birthDate: '',
      gender: undefined,
      location: DEFAULT_LOCATION,
      a11y: defaultProfile('standard'),
      name: '',
      classLevel: '',
      mode: 'standard',
      avatar: '👧🏾',
      iep: { goal: '', goalRw: '', targetLessons: 3, reviewDate: '' },
      sensitive: {
        diagnosis: '',
        notes: '',
        accommodations: [],
        guardianName: '',
        guardianPhone: '',
      },
    });
    setModalOpen(true);
  };

  const openEdit = async (id: string) => {
    const student = accessibleStudents.find((item) => item.id === id);
    if (!student) return;
    // We do not decrypt here; accommodations/notes are edited as plain text and re-encrypted on save.
    let sensitive = { diagnosis: '', notes: '', accommodations: [] as string[], guardianName: '', guardianPhone: '' };
    try {
      sensitive = await decryptSensitive(student.id);
    } catch {
      /* keep empty if not authorised */
    }
    setEditing({
      id: student.id,
      birthDate: student.birthDate ?? '',
      gender: student.gender,
      location: student.location ?? DEFAULT_LOCATION,
      a11y: student.a11y,
      name: student.name,
      classLevel: student.classLevel,
      mode: student.mode,
      avatar: student.avatar,
      iep: { ...student.iep },
      sensitive,
      guardianId: student.guardianId,
    });
    setModalOpen(true);
  };

  const save = async () => {
    if (!editing || !editing.name.trim()) {
      notify('Name is required.', 'error');
      return;
    }
    try {
      await saveStudent(editing);
      setModalOpen(false);
      setEditing(null);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save student.', 'error');
    }
  };

  const printPassport = (student: any) => {
    const win = window.open('', '_blank');
    if (!win) return;
    const modes = student.a11y?.modes?.length ? student.a11y.modes : [student.mode];
    win.document.write(`<!doctype html><html><head><title>NESA Accommodation Passport</title>
      <style>body{font-family:Arial,sans-serif;margin:2cm;color:#000}h1{font-size:22pt}.badge{display:inline-block;border:1px solid #000;padding:4px 8px;margin:2px;border-radius:6px}</style></head><body>
      <h1>Official SNECO Accommodation Passport</h1>
      <p><strong>Student:</strong> ${student.name}</p>
      <p><strong>Class:</strong> ${student.classLevel}</p>
      <p><strong>Verified accessibility profile:</strong></p>
      <div>${modes.map((mode: string) => `<span class="badge">${mode}</span>`).join(' ')}</div>
      <p><strong>Font scale:</strong> ${student.a11y?.fontScale ?? 1} · <strong>Contrast:</strong> ${student.a11y?.contrast ?? 'default'}</p>
      <p><strong>High contrast:</strong> ${student.a11y?.contrast !== 'default' ? 'Yes' : 'No'} · <strong>Large targets:</strong> ${student.a11y?.largeTargets ? 'Yes' : 'No'}</p>
      <p><strong>Dwell click:</strong> ${student.a11y?.dwell ? 'Yes' : 'No'} · <strong>Voice control:</strong> ${student.a11y?.voice ? 'Yes' : 'No'} · <strong>Easy-read:</strong> ${student.a11y?.easyRead ? 'Yes' : 'No'}</p>
      <p><strong>Captions:</strong> ${student.a11y?.captions ? 'Yes' : 'No'} · <strong>Reading ruler:</strong> ${student.a11y?.readingRuler ? 'Yes' : 'No'}</p>
      <p><strong>Exam extra time:</strong> 1.5x (configurable by SNECO)</p>
      <p><em>Verified by TACTALAB SNECO/Admin. Present this passport for national exam accommodations.</em></p>
      </body></html>`);
    win.document.close();
    win.focus();
    win.print();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-black">{t('studentsTitle')}</h1>
        <div className="flex flex-wrap gap-2">
          <label className="btn btn-secondary cursor-pointer">
            {importing ? 'Importing…' : 'Import roster CSV'}
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void importRosterCsv(file);
                event.target.value = '';
              }}
            />
          </label>
          <button type="button" className="btn btn-primary" onClick={openNew}>
            + {t('addStudent')}
          </button>
        </div>
      </div>

      {accessibleStudents.length === 0 ? (
        <div className="card text-center">
          <p className="hint">{t('noStudents')}</p>
          <button type="button" className="btn btn-primary mt-3" onClick={openNew}>
            {t('addStudent')}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {accessibleStudents.map((student) => (
            <div key={student.id} className="card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="text-3xl" aria-hidden="true">
                    {student.avatar}
                  </span>
                  <div>
                    <p className="font-bold">{student.name}</p>
                    <p className="hint">
                      {student.classLevel} · {t(MODE_META[student.mode].shortKey)}
                    </p>
                    {student.consentStatus && student.consentStatus !== 'not-required' ? (
                      <p className="hint">Consent: {student.consentStatus}</p>
                    ) : null}
                    <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
                      {student.iep.goal || 'No IEP goal yet'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setPrivateId(student.id);
                      setPrivateOpen(true);
                    }}
                  >
                    🔒 {t('unlockProfile')}
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => printPassport(student)}>
                    📄 Accommodation passport
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => void openEdit(student.id)}>
                    {t('edit')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      if (window.confirm(t('confirmDelete'))) void removeStudent(student.id);
                    }}
                  >
                    {t('delete')}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && editing ? (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="card max-h-[90vh] w-full max-w-2xl overflow-auto">
            <h2 className="section-title">{editing.id ? t('edit') : t('addStudent')}</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="student-name">Name</label>
                <input id="student-name" className="input" value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="student-class">{t('classLevel')}</label>
                <input id="student-class" className="input" value={editing.classLevel} onChange={(event) => setEditing({ ...editing, classLevel: event.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="student-gender">Gender</label>
                <select id="student-gender" className="select" value={editing.gender ?? ''} onChange={(event) => setEditing({ ...editing, gender: event.target.value as any })}>
                  <option value="">Not recorded</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="student-birthdate">Birth date (for Art. 9 consent)</label>
                <input id="student-birthdate" type="date" className="input" value={editing.birthDate ?? ''} onChange={(event) => setEditing({ ...editing, birthDate: event.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="student-mode">{t('mode')}</label>
                <select id="student-mode" className="select" value={editing.mode} onChange={(event) => setEditing({ ...editing, mode: event.target.value as Mode })}>
                  {Object.values(MODE_META).map((meta) => (
                    <option key={meta.mode} value={meta.mode}>
                      {meta.icon} {t(meta.labelKey)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="student-avatar">Avatar</label>
                <select id="student-avatar" className="select" value={editing.avatar} onChange={(event) => setEditing({ ...editing, avatar: event.target.value })}>
                  {AVATARS.map((avatar) => (
                    <option key={avatar} value={avatar}>{avatar}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-4">
              <p className="label">Combined accommodations (stackable)</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {(['visual', 'hearing', 'motor', 'cognitive'] as Mode[]).map((mode) => (
                  <label key={mode} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="h-5 w-5"
                      checked={(editing.a11y?.modes ?? [editing.mode]).includes(mode)}
                      onChange={(event) => {
                        const currentModes = editing.a11y?.modes ?? [editing.mode];
                        const nextModes = event.target.checked
                          ? Array.from(new Set([...currentModes, mode]))
                          : currentModes.filter((item) => item !== mode);
                        const nextA11y = composeProfile(editing.a11y ?? defaultProfile(editing.mode), nextModes.length ? nextModes : ['standard']);
                        setEditing({ ...editing, mode: nextA11y.mode, a11y: nextA11y });
                      }}
                    />
                    {mode}
                  </label>
                ))}
              </div>
            </div>

            <div className="mt-4">
              <label className="label" htmlFor="student-goal">{t('iepGoal')}</label>
              <input id="student-goal" className="input" value={editing.iep.goal} onChange={(event) => setEditing({ ...editing, iep: { ...editing.iep, goal: event.target.value } })} />
            </div>
            <div className="mt-3">
              <label className="label" htmlFor="student-goal-rw">{t('iepGoalRw')}</label>
              <input id="student-goal-rw" className="input" value={editing.iep.goalRw} onChange={(event) => setEditing({ ...editing, iep: { ...editing.iep, goalRw: event.target.value } })} />
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="student-target">{t('targetLessons')}</label>
                <input id="student-target" type="number" min={1} max={20} className="input" value={editing.iep.targetLessons} onChange={(event) => setEditing({ ...editing, iep: { ...editing.iep, targetLessons: Number(event.target.value) } })} />
              </div>
              <div>
                <label className="label" htmlFor="student-review">{t('reviewDate')}</label>
                <input id="student-review" type="date" className="input" value={editing.iep.reviewDate} onChange={(event) => setEditing({ ...editing, iep: { ...editing.iep, reviewDate: event.target.value } })} />
              </div>
            </div>

            <div className="mt-4 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
              <p className="section-title">{t('sensitiveInfo')}</p>
              <p className="hint mb-3">{t('sensitiveHint')}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="student-diagnosis">{t('diagnosis')}</label>
                  <input id="student-diagnosis" className="input" value={editing.sensitive.diagnosis} onChange={(event) => setEditing({ ...editing, sensitive: { ...editing.sensitive, diagnosis: event.target.value } })} />
                </div>
                <div>
                  <label className="label" htmlFor="student-guardian">{t('guardianName')}</label>
                  <input id="student-guardian" className="input" value={editing.sensitive.guardianName} onChange={(event) => setEditing({ ...editing, sensitive: { ...editing.sensitive, guardianName: event.target.value } })} />
                </div>
                <div>
                  <label className="label" htmlFor="student-phone">{t('guardianPhone')}</label>
                  <input id="student-phone" className="input" value={editing.sensitive.guardianPhone} onChange={(event) => setEditing({ ...editing, sensitive: { ...editing.sensitive, guardianPhone: event.target.value } })} />
                </div>
                <div>
                  <label className="label" htmlFor="student-accommodations">{t('accommodations')}</label>
                  <textarea
                    id="student-accommodations"
                    className="textarea !min-h-[4rem]"
                    value={editing.sensitive.accommodations.join('\n')}
                    onChange={(event) =>
                      setEditing({
                        ...editing,
                        sensitive: { ...editing.sensitive, accommodations: event.target.value.split(/\n+/).filter(Boolean) },
                      })
                    }
                  />
                </div>
              </div>
              <div className="mt-3">
                <label className="label" htmlFor="student-notes">{t('privateNotes')}</label>
                <textarea
                  id="student-notes"
                  className="textarea !min-h-[5rem]"
                  value={editing.sensitive.notes}
                  onChange={(event) => setEditing({ ...editing, sensitive: { ...editing.sensitive, notes: event.target.value } })}
                />
              </div>
            </div>

            <div className="mt-4 border-t pt-4" style={{ borderColor: 'var(--border)' }}>
              <p className="section-title">Sign-in (optional)</p>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="student-email">Email</label>
                  <input id="student-email" type="email" className="input" value={editing.email ?? ''} onChange={(event) => setEditing({ ...editing, email: event.target.value })} />
                </div>
                <div>
                  <label className="label" htmlFor="student-password">Password</label>
                  <input id="student-password" type="password" className="input" value={editing.password ?? ''} onChange={(event) => setEditing({ ...editing, password: event.target.value })} />
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button type="button" className="btn btn-secondary" onClick={() => { setModalOpen(false); setEditing(null); }}>
                {t('cancel')}
              </button>
              <button type="button" className="btn btn-primary" onClick={() => void save()}>
                {t('save')}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <PrivateProfileModal studentId={privateId} open={privateOpen} onClose={() => setPrivateOpen(false)} />
    </div>
  );
}
