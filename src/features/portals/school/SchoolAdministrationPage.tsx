import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../../state/AppContext';
import {
  assignSchoolTeacher,
  fetchSchoolClasses,
  fetchSchoolOverview,
  fetchSchoolUsers,
  provisionSchoolUser,
  saveSchoolClass,
  updateSchoolUserStatus,
  type ProvisionUserResult,
  type SchoolClass,
  type SchoolOverview,
  type SchoolUser,
} from './schoolApi';
import { AcademicPromotionPanel } from './AcademicPromotionPanel';
import { ParentChildLinkPanel } from './ParentChildLinkPanel';

const COLORS = {
  navy: '#142E40',
  teal: '#0D8278',
  mint: '#62D5BC',
  gold: '#E9B85B',
  bg: '#DCE8EA',
  white: '#FFFFFF',
  ink: '#173344',
  muted: '#425B69',
  border: '#C8D8DA',
};

const STATUS_LABEL: Record<string, string> = {
  active: 'Active',
  pending_activation: 'Pending activation',
  suspended: 'Suspended',
};

const STATUS_STYLE: Record<string, { background: string; color: string }> = {
  active: { background: '#E3F5EF', color: COLORS.teal },
  pending_activation: { background: '#FBF0D9', color: '#7A5A12' },
  suspended: { background: '#FBE5E5', color: '#8A1F1F' },
};

function splitList(value: string): string[] {
  return value
    .split(/[\n,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function statusLabel(status: string): string {
  return STATUS_LABEL[status] ?? status;
}

function statusStyle(status: string) {
  return STATUS_STYLE[status] ?? { background: COLORS.bg, color: COLORS.ink };
}

export function SchoolAdministrationPage() {
  const { sessionUser, notify } = useApp();
  const [overview, setOverview] = useState<SchoolOverview | null>(null);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [users, setUsers] = useState<SchoolUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [provName, setProvName] = useState('');
  const [provEmail, setProvEmail] = useState('');
  const [provRole, setProvRole] = useState<'teacher' | 'student' | 'parent'>('teacher');
  const [provGradeLevel, setProvGradeLevel] = useState('');
  const [provClassId, setProvClassId] = useState('');
  const [provLinkedIds, setProvLinkedIds] = useState('');
  const [activation, setActivation] = useState<ProvisionUserResult | null>(null);

  const [className, setClassName] = useState('');
  const [classGrade, setClassGrade] = useState('');
  const [classYear, setClassYear] = useState('');
  const [classSubjects, setClassSubjects] = useState('');
  const [editingClassId, setEditingClassId] = useState<string | null>(null);

  const [assignClassId, setAssignClassId] = useState('');
  const [assignTeacherId, setAssignTeacherId] = useState('');
  const [assignSubjects, setAssignSubjects] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [nextOverview, nextClasses, nextUsers] = await Promise.all([
        fetchSchoolOverview(),
        fetchSchoolClasses(),
        fetchSchoolUsers(),
      ]);
      setOverview(nextOverview);
      setClasses(nextClasses.classes);
      setUsers(nextUsers.users);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load school data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const teachers = useMemo(() => users.filter((user) => user.role === 'teacher'), [users]);
  const parents = useMemo(() => users.filter((user) => user.role === 'parent'), [users]);
  const teacherNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const user of users) map.set(user.id, user.name);
    return map;
  }, [users]);

  const activationLink = activation
    ? `${window.location.origin}/activate?token=${encodeURIComponent(activation.activationToken)}`
    : '';

  const copyActivation = async () => {
    if (!activationLink) return;
    try {
      await navigator.clipboard.writeText(activationLink);
      notify('Activation link copied.', 'success');
    } catch {
      notify('Could not copy automatically. Select and copy the link.', 'error');
    }
  };

  const handleProvision = async (event: FormEvent) => {
    event.preventDefault();
    if (!provName.trim() || !provEmail.trim()) {
      notify('Name and email are required.', 'error');
      return;
    }
    setBusy('provision');
    try {
      const result = await provisionSchoolUser({
        name: provName.trim(),
        email: provEmail.trim(),
        role: provRole,
        ...(provGradeLevel.trim() ? { gradeLevel: provGradeLevel.trim() } : {}),
        ...(provClassId ? { classId: provClassId } : {}),
        ...(splitList(provLinkedIds).length > 0 ? { linkedStudentIds: splitList(provLinkedIds) } : {}),
      });
      setActivation(result);
      setProvName('');
      setProvEmail('');
      setProvGradeLevel('');
      setProvClassId('');
      setProvLinkedIds('');
      notify(`${result.user.name} provisioned as ${result.user.role}.`, 'success');
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Provisioning failed.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleStatus = async (user: SchoolUser, status: 'active' | 'suspended') => {
    if (status === 'suspended' && !window.confirm(`Suspend ${user.name}? They will not be able to sign in.`)) {
      return;
    }
    setBusy(`status:${user.id}`);
    try {
      await updateSchoolUserStatus(user.id, status);
      notify(`${user.name} is now ${statusLabel(status).toLowerCase()}.`, 'success');
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not update account status.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleSaveClass = async (event: FormEvent) => {
    event.preventDefault();
    if (!className.trim()) {
      notify('Class name is required.', 'error');
      return;
    }
    setBusy('class');
    try {
      const result = await saveSchoolClass({
        ...(editingClassId ? { id: editingClassId } : {}),
        name: className.trim(),
        gradeLevel: classGrade.trim(),
        academicYear: classYear.trim(),
        subjects: splitList(classSubjects),
      });
      notify(result.class.name + (editingClassId ? ' updated.' : ' created.'), 'success');
      setClassName('');
      setClassGrade('');
      setClassYear('');
      setClassSubjects('');
      setEditingClassId(null);
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save class.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const startEditClass = (cls: SchoolClass) => {
    setEditingClassId(cls.id);
    setClassName(cls.name);
    setClassGrade(cls.gradeLevel ?? '');
    setClassYear(cls.academicYear ?? '');
    setClassSubjects((cls.subjects ?? []).join(', '));
  };

  const handleAssign = async (event: FormEvent) => {
    event.preventDefault();
    if (!assignClassId || !assignTeacherId) {
      notify('Choose a class and a teacher.', 'error');
      return;
    }
    setBusy('assign');
    try {
      await assignSchoolTeacher({
        classId: assignClassId,
        teacherId: assignTeacherId,
        ...(splitList(assignSubjects).length > 0 ? { subjects: splitList(assignSubjects) } : {}),
      });
      notify('Teacher assigned to the class.', 'success');
      setAssignSubjects('');
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not assign teacher.', 'error');
    } finally {
      setBusy(null);
    }
  };

  if (loading && !overview) {
    return (
      <div className="card" role="status">
        Loading school administration…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="card" style={{ background: COLORS.navy, color: COLORS.white, borderColor: COLORS.navy }}>
        <p className="text-sm font-semibold" style={{ color: COLORS.mint }}>
          School portal
        </p>
        <h1 className="mt-1 text-2xl font-black" style={{ color: COLORS.white }}>School Administration</h1>
        <p className="mt-2 text-sm" style={{ color: COLORS.bg }}>
          Manage accounts, classes and teacher assignments for your school only.
        </p>
        <p className="mt-1 text-sm font-semibold" style={{ color: COLORS.gold }}>
          School: {overview?.schoolId ?? sessionUser?.schoolId ?? '—'}
        </p>
      </header>

      {loadError ? (
        <div className="card" role="alert" style={{ borderColor: '#8A1F1F', color: '#8A1F1F' }}>
          <p className="font-semibold">{loadError}</p>
          <button type="button" className="btn btn-secondary mt-2" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : null}

      <section aria-labelledby="school-overview-heading" className="space-y-3">
        <h2 id="school-overview-heading" className="section-title">
          School overview
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: 'Teachers', value: overview?.counts.teachers ?? 0 },
            { label: 'Students', value: overview?.counts.students ?? 0 },
            { label: 'Classes', value: overview?.counts.classes ?? 0 },
            { label: 'Lessons', value: overview?.counts.lessons ?? 0 },
            { label: 'Accessible formats', value: overview?.counts.accessibleFormats ?? 0 },
          ].map((item) => (
            <div key={item.label} className="card" style={{ borderColor: COLORS.border, background: COLORS.white }}>
              <p className="text-3xl font-black" style={{ color: COLORS.navy }}>
                {item.value}
              </p>
              <p className="hint" style={{ color: COLORS.muted }}>
                {item.label}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="provision-heading" className="card space-y-4" style={{ borderColor: COLORS.border }}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 id="provision-heading" className="section-title">
              Provision a school account
            </h2>
            <p className="hint">Create a Teacher, Student or Parent account and hand over the one-time activation link.</p>
          </div>
          <span className="badge" style={{ background: COLORS.bg, color: COLORS.ink }}>
            Single-school only
          </span>
        </div>

        <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => void handleProvision(event)}>
          <div>
            <label className="label" htmlFor="prov-name">
              Full name
            </label>
            <input
              id="prov-name"
              className="input"
              value={provName}
              onChange={(event) => setProvName(event.target.value)}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="prov-email">
              Email
            </label>
            <input
              id="prov-email"
              type="email"
              className="input"
              value={provEmail}
              onChange={(event) => setProvEmail(event.target.value)}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="prov-role">
              Role
            </label>
            <select
              id="prov-role"
              className="select"
              value={provRole}
              onChange={(event) => setProvRole(event.target.value as 'teacher' | 'student' | 'parent')}
            >
              <option value="teacher">Teacher</option>
              <option value="student">Student</option>
              <option value="parent">Parent</option>
            </select>
          </div>
          {provRole === 'student' ? (
            <>
              <div>
                <label className="label" htmlFor="prov-grade">
                  Grade level (optional)
                </label>
                <input
                  id="prov-grade"
                  className="input"
                  value={provGradeLevel}
                  onChange={(event) => setProvGradeLevel(event.target.value)}
                />
              </div>
              <div>
                <label className="label" htmlFor="prov-class">
                  Class (optional)
                </label>
                <select
                  id="prov-class"
                  className="select"
                  value={provClassId}
                  onChange={(event) => setProvClassId(event.target.value)}
                >
                  <option value="">No class selected</option>
                  {classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : null}
          {provRole === 'parent' ? (
            <div className="sm:col-span-2">
              <label className="label" htmlFor="prov-linked">
                Linked student IDs (comma separated, optional)
              </label>
              <input
                id="prov-linked"
                className="input"
                value={provLinkedIds}
                onChange={(event) => setProvLinkedIds(event.target.value)}
              />
            </div>
          ) : null}
          <div className="sm:col-span-2">
            <button type="submit" className="btn btn-primary" disabled={busy === 'provision'}>
              {busy === 'provision' ? 'Provisioning…' : 'Provision account'}
            </button>
          </div>
        </form>

        {activation ? (
          <div
            role="status"
            className="space-y-2 rounded-lg border p-3"
            style={{ borderColor: COLORS.teal, background: COLORS.bg }}
          >
            <p className="font-semibold" style={{ color: COLORS.navy }}>
              One-time activation for {activation.user.name} ({activation.user.email})
            </p>
            <p className="hint">
              Share this link privately. It expires at {new Date(activation.expiresAt).toLocaleString()}.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <code
                className="block max-w-full flex-1 overflow-x-auto rounded p-2 text-sm"
                style={{ background: COLORS.white, color: COLORS.ink, border: `1px solid ${COLORS.border}` }}
              >
                {activationLink}
              </code>
              <button type="button" className="btn btn-secondary" onClick={() => void copyActivation()}>
                Copy link
              </button>
            </div>
            <p className="hint">
              Activation code: <strong>{activation.activationToken}</strong>
            </p>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="directory-heading" className="card space-y-3" style={{ borderColor: COLORS.border }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="directory-heading" className="section-title">
            Staff &amp; account directory
          </h2>
          <span className="badge" style={{ background: COLORS.bg, color: COLORS.ink }}>
            {users.length} account{users.length === 1 ? '' : 's'}
          </span>
        </div>
        {users.length === 0 ? (
          <p className="hint">No accounts have been provisioned for this school yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm" style={{ borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ color: COLORS.muted }}>
                  <th className="p-2">Name</th>
                  <th className="p-2">Email</th>
                  <th className="p-2">Role</th>
                  <th className="p-2">Status</th>
                  <th className="p-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => {
                  const isSelf = user.id === sessionUser?.id;
                  const style = statusStyle(user.status);
                  return (
                    <tr key={user.id} style={{ borderTop: `1px solid ${COLORS.border}` }}>
                      <td className="p-2 font-semibold" style={{ color: COLORS.ink }}>
                        {user.name}
                        {isSelf ? (
                          <span className="badge ml-2" style={{ background: COLORS.bg, color: COLORS.muted }}>
                            You
                          </span>
                        ) : null}
                      </td>
                      <td className="p-2" style={{ color: COLORS.muted }}>
                        {user.email}
                      </td>
                      <td className="p-2">
                        <span
                          className="badge"
                          style={{ background: COLORS.navy, color: COLORS.white }}
                        >
                          {user.role.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="p-2">
                        <span className="badge" style={{ background: style.background, color: style.color }}>
                          {statusLabel(user.status)}
                        </span>
                      </td>
                      <td className="p-2">
                        {isSelf ? (
                          <span className="hint">Cannot change own status</span>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {user.status === 'suspended' ? (
                              <button
                                type="button"
                                className="btn btn-secondary !min-h-8 !px-3 text-sm"
                                disabled={busy === `status:${user.id}`}
                                onClick={() => void handleStatus(user, 'active')}
                              >
                                Activate
                              </button>
                            ) : (
                              <>
                                {user.status === 'pending_activation' ? (
                                  <button
                                    type="button"
                                    className="btn btn-secondary !min-h-8 !px-3 text-sm"
                                    disabled={busy === `status:${user.id}`}
                                    onClick={() => void handleStatus(user, 'active')}
                                  >
                                    Activate
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  className="btn btn-ghost !min-h-8 !px-3 text-sm"
                                  disabled={busy === `status:${user.id}`}
                                  onClick={() => void handleStatus(user, 'suspended')}
                                >
                                  Suspend
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="classes-heading" className="card space-y-4" style={{ borderColor: COLORS.border }}>
        <h2 id="classes-heading" className="section-title">
          Classes &amp; teacher assignments
        </h2>

        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(event) => void handleSaveClass(event)}>
          <div>
            <label className="label" htmlFor="class-name">
              Class name
            </label>
            <input
              id="class-name"
              className="input"
              value={className}
              onChange={(event) => setClassName(event.target.value)}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="class-grade">
              Grade / level
            </label>
            <input
              id="class-grade"
              className="input"
              value={classGrade}
              onChange={(event) => setClassGrade(event.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="class-year">
              Academic year
            </label>
            <input
              id="class-year"
              className="input"
              value={classYear}
              onChange={(event) => setClassYear(event.target.value)}
              placeholder="2026"
            />
          </div>
          <div>
            <label className="label" htmlFor="class-subjects">
              Subjects (comma separated)
            </label>
            <input
              id="class-subjects"
              className="input"
              value={classSubjects}
              onChange={(event) => setClassSubjects(event.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
            <button type="submit" className="btn btn-primary" disabled={busy === 'class'}>
              {editingClassId ? 'Update class' : 'Create class'}
            </button>
            {editingClassId ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setEditingClassId(null);
                  setClassName('');
                  setClassGrade('');
                  setClassYear('');
                  setClassSubjects('');
                }}
              >
                Cancel edit
              </button>
            ) : null}
          </div>
        </form>

        {classes.length === 0 ? (
          <p className="hint">No classes have been created for this school yet.</p>
        ) : (
          <ul className="space-y-3">
            {classes.map((cls) => (
              <li
                key={cls.id}
                className="rounded-lg border p-3"
                style={{ borderColor: COLORS.border, background: COLORS.white }}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-bold" style={{ color: COLORS.navy }}>
                      {cls.name}
                    </p>
                    <p className="hint">
                      {[cls.gradeLevel, cls.academicYear].filter(Boolean).join(' · ') || 'No grade or year set'}
                    </p>
                    <p className="mt-1 text-sm" style={{ color: COLORS.ink }}>
                      Subjects: {cls.subjects.length ? cls.subjects.join(', ') : 'None yet'}
                    </p>
                    <p className="mt-1 text-sm" style={{ color: COLORS.ink }}>
                      Teachers:{' '}
                      {cls.assignedTeacherIds.length
                        ? cls.assignedTeacherIds.map((id) => teacherNames.get(id) ?? id).join(', ')
                        : 'Unassigned'}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary !min-h-8 !px-3 text-sm"
                    onClick={() => startEditClass(cls)}
                  >
                    Edit class
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="rounded-lg border p-3" style={{ borderColor: COLORS.border, background: COLORS.bg }}>
          <h3 className="font-semibold" style={{ color: COLORS.navy }}>
            Assign a teacher
          </h3>
          <form className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(event) => void handleAssign(event)}>
            <div>
              <label className="label" htmlFor="assign-class">
                Class
              </label>
              <select
                id="assign-class"
                className="select"
                value={assignClassId}
                onChange={(event) => setAssignClassId(event.target.value)}
                required
              >
                <option value="">Choose a class</option>
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="assign-teacher">
                Teacher
              </label>
              <select
                id="assign-teacher"
                className="select"
                value={assignTeacherId}
                onChange={(event) => setAssignTeacherId(event.target.value)}
                required
              >
                <option value="">Choose a teacher</option>
                {teachers.map((teacher) => (
                  <option key={teacher.id} value={teacher.id}>
                    {teacher.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="assign-subjects">
                Subjects (comma separated)
              </label>
              <input
                id="assign-subjects"
                className="input"
                value={assignSubjects}
                onChange={(event) => setAssignSubjects(event.target.value)}
              />
            </div>
            <div className="flex items-end">
              <button type="submit" className="btn btn-primary" disabled={busy === 'assign' || teachers.length === 0}>
                {teachers.length === 0 ? 'Provision a teacher first' : 'Assign teacher'}
              </button>
            </div>
          </form>
        </div>
      </section>

      <AcademicPromotionPanel
        students={overview?.students ?? []}
        classes={classes}
        onCommitted={load}
      />

      <ParentChildLinkPanel
        parents={parents}
        students={overview?.students ?? []}
        onChanged={load}
      />

      <section className="card" style={{ borderColor: COLORS.border }}>
        <h2 className="section-title mb-2">School reports</h2>
        <div className="flex flex-wrap gap-2">
          <Link to="/audit" className="btn btn-secondary">
            Open Audit report
          </Link>
          <Link to="/licensing" className="btn btn-secondary">
            Open Licensing report
          </Link>
        </div>
      </section>
    </div>
  );
}
