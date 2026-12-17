import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useApp } from '../../../state/AppContext';
import {
  OrgApiError,
  fetchOrganizationMembers,
  fetchOrganizationOverview,
  fetchOrganizationReport,
  provisionOrganizationMember,
  type OrganizationMember,
  type OrganizationOverview,
  type OrganizationReport,
  type ProvisionMemberResult,
} from './orgApi';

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

const CATEGORY_LABELS: Record<string, string> = {
  national_institution: 'National institution',
  inclusive_education_org: 'Inclusive education organization',
  disability_org: 'Disability organization',
  development_partner: 'Development partner',
  research_partner: 'Research partner',
  implementation_partner: 'Implementation partner',
};

const FORMAT_KEYS: Array<'Braille' | 'Audio' | 'Captions' | 'Easy-Read' | 'Tactile'> = [
  'Braille',
  'Audio',
  'Captions',
  'Easy-Read',
  'Tactile',
];

function categoryLabel(value: string | null | undefined): string {
  if (!value) return 'Unspecified category';
  return CATEGORY_LABELS[value] ?? value;
}

function verificationBadgeStyle(status: string): { background: string; color: string } {
  if (status === 'verified') return { background: COLORS.teal, color: COLORS.white };
  if (status === 'suspended') return { background: '#8A1F1F', color: COLORS.white };
  return { background: COLORS.gold, color: COLORS.navy };
}

function formatDate(value: string | number | null | undefined): string {
  if (value == null || value === '') return '—';
  const parsed = typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isFinite(parsed)) return String(value);
  return new Date(parsed).toLocaleDateString();
}

function formatLabel(value: string): string {
  return value === 'org_admin' ? 'Organization administrator' : 'Organization member';
}

function anySuppressed(report: OrganizationReport): boolean {
  return (
    report.enrolledLearners.suppressed ||
    report.learnersBySchool.some((item) => item.suppressed) ||
    report.learnersByClassLevel.some((item) => item.suppressed) ||
    report.progressCompletion.completed.suppressed ||
    report.progressCompletion.inProgress.suppressed ||
    report.progressCompletion.totalRecords.suppressed
  );
}

export function OrganizationWorkspacePage() {
  const { sessionUser, effectiveRole } = useApp();
  const role = effectiveRole ?? sessionUser?.role ?? null;
  const isAdmin = role === 'org_admin';

  const [overview, setOverview] = useState<OrganizationOverview | null>(null);
  const [report, setReport] = useState<OrganizationReport | null>(null);
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'pending' | 'error'>('loading');
  const [pendingMessage, setPendingMessage] = useState('');
  const [error, setError] = useState('');

  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberUsername, setMemberUsername] = useState('');
  const [memberRole, setMemberRole] = useState<'org_member' | 'org_admin'>('org_member');
  const [provisionBusy, setProvisionBusy] = useState(false);
  const [provisionError, setProvisionError] = useState('');
  const [provisionResult, setProvisionResult] = useState<ProvisionMemberResult | null>(null);

  const load = useCallback(async () => {
    setStatus('loading');
    setError('');
    setPendingMessage('');
    try {
      const overviewData = await fetchOrganizationOverview();
      setOverview(overviewData);
      const reportData = await fetchOrganizationReport();
      setReport(reportData);
      if (isAdmin) {
        const memberData = await fetchOrganizationMembers();
        setMembers(memberData.members);
      } else {
        setMembers([]);
      }
      setStatus('ready');
    } catch (err) {
      if (err instanceof OrgApiError && err.status === 403) {
        const message =
          err.code === 'organization-not-verified'
            ? 'Your organization is still pending verification. Reports and member management unlock after verification is complete.'
            : err.code === 'organization-not-found'
              ? 'No organization record is linked to your account yet. Contact the TACTALAB platform administrator to complete setup.'
              : err.message;
        setPendingMessage(message);
        setStatus('pending');
      } else {
        setError(err instanceof Error ? err.message : 'Could not load organization workspace.');
        setStatus('error');
      }
    }
  }, [isAdmin]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleProvision = async (event: FormEvent) => {
    event.preventDefault();
    setProvisionError('');
    setProvisionResult(null);
    if (!memberName.trim() || !memberEmail.trim()) {
      setProvisionError('A full name and an email address are required.');
      return;
    }
    setProvisionBusy(true);
    try {
      const result = await provisionOrganizationMember({
        name: memberName.trim(),
        email: memberEmail.trim(),
        username: memberUsername.trim() || undefined,
        role: memberRole,
      });
      setProvisionResult(result);
      setMemberName('');
      setMemberEmail('');
      setMemberUsername('');
      setMemberRole('org_member');
      const memberData = await fetchOrganizationMembers();
      setMembers(memberData.members);
    } catch (err) {
      setProvisionError(
        err instanceof Error ? err.message : 'Could not provision the organization member.',
      );
    } finally {
      setProvisionBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <section
        className="card"
        style={{ background: COLORS.navy, color: COLORS.white, borderColor: COLORS.navy }}
      >
        <p className="text-sm font-semibold" style={{ color: COLORS.mint }}>
          Organization portal
        </p>
        <h1 className="mt-1 text-2xl font-black" style={{ color: COLORS.white }}>Organization Workspace</h1>
        <p className="mt-2 text-sm" style={{ color: COLORS.bg }}>
          View your organization profile, approved programmes, and de-identified inclusion reports
          across linked schools.
        </p>
      </section>

      {status === 'loading' ? (
        <p role="status" className="card" style={{ color: COLORS.ink }}>
          Loading organization workspace…
        </p>
      ) : null}

      {status === 'pending' ? (
        <section
          aria-labelledby="org-pending-heading"
          className="card space-y-3"
          style={{ borderColor: COLORS.border, background: COLORS.bg }}
        >
          <span
            className="badge"
            style={{ background: COLORS.gold, color: COLORS.navy }}
          >
            Verification pending
          </span>
          <h2 id="org-pending-heading" className="section-title" style={{ color: COLORS.navy }}>
            Your organization is not verified yet
          </h2>
          <p className="text-sm" style={{ color: COLORS.ink }}>
            {pendingMessage ||
              'Your organization is still pending verification. Reports and member management unlock after verification is complete.'}
          </p>
          <p className="text-sm" style={{ color: COLORS.muted }}>
            No learner records or reports are shown while an organization is pending or suspended.
            This protects learners and keeps access limited to verified institutions.
          </p>
          <div>
            <button type="button" className="btn btn-secondary" onClick={() => void load()}>
              Check again
            </button>
          </div>
        </section>
      ) : null}

      {status === 'error' ? (
        <div className="card space-y-2" role="alert" style={{ borderColor: '#8A1F1F', color: '#8A1F1F' }}>
          <p className="font-semibold">{error || 'Could not load organization workspace.'}</p>
          <button type="button" className="btn btn-secondary" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : null}

      {status === 'ready' && overview ? (
        <>
          <section
            aria-labelledby="org-profile-heading"
            className="card space-y-4"
            style={{ borderColor: COLORS.border }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="org-profile-heading" className="section-title" style={{ color: COLORS.navy }}>
                  {overview.organization.name}
                </h2>
                <p className="hint" style={{ color: COLORS.muted }}>
                  {categoryLabel(overview.organization.category)} · Organization ID:{' '}
                  {overview.organization.id}
                </p>
              </div>
              <span
                className="badge"
                style={verificationBadgeStyle(overview.organization.verificationStatus)}
              >
                {overview.organization.verificationStatus === 'verified'
                  ? 'Verified organization'
                  : `Verification: ${overview.organization.verificationStatus}`}
              </span>
            </div>

            <dl className="grid gap-3 sm:grid-cols-3">
              {[
                { label: 'Linked schools', value: String(overview.linkedSchoolCount) },
                { label: 'Organization members', value: String(overview.memberCount) },
                {
                  label: 'Approved programmes',
                  value: String(overview.approvedProgrammes.length),
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-lg border p-3"
                  style={{ borderColor: COLORS.border, background: COLORS.bg }}
                >
                  <dt className="hint" style={{ color: COLORS.muted }}>
                    {item.label}
                  </dt>
                  <dd className="mt-1 text-2xl font-black" style={{ color: COLORS.navy }}>
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>

            <div>
              <h3 className="font-bold" style={{ color: COLORS.navy }}>
                Approved programmes
              </h3>
              {overview.approvedProgrammes.length === 0 ? (
                <p className="hint mt-1">No approved programmes are recorded for this organization.</p>
              ) : (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {overview.approvedProgrammes.map((programme) => (
                    <li
                      key={programme}
                      className="rounded-full border px-3 py-1 text-sm font-semibold"
                      style={{
                        borderColor: COLORS.border,
                        background: COLORS.bg,
                        color: COLORS.ink,
                      }}
                    >
                      {programme}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {report ? (
            <section
              aria-labelledby="org-report-heading"
              className="card space-y-4"
              style={{ borderColor: COLORS.border }}
            >
              <div>
                <h2 id="org-report-heading" className="section-title" style={{ color: COLORS.navy }}>
                  Participating Schools &amp; Aggregate Inclusion Summary
                </h2>
                <p className="hint" style={{ color: COLORS.muted }}>
                  De-identified totals across linked schools only. Generated {formatDate(report.generatedAt)}.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: 'Participating schools', value: String(report.participatingSchools) },
                  { label: 'Enrolled learners', value: report.enrolledLearners.displayValue },
                  { label: 'Total lessons', value: String(report.totalLessons) },
                  {
                    label: 'Completed progress records',
                    value: report.progressCompletion.completed.displayValue,
                  },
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

              <div>
                <h3 className="font-bold" style={{ color: COLORS.navy }}>
                  Accessible format availability
                </h3>
                <p className="hint" style={{ color: COLORS.muted }}>
                  Number of linked-school lessons that provide each format.
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-5">
                  {FORMAT_KEYS.map((key) => (
                    <div
                      key={key}
                      className="rounded-lg border p-3 text-center"
                      style={{ borderColor: COLORS.border, background: COLORS.white }}
                    >
                      <p className="text-2xl font-black" style={{ color: COLORS.teal }}>
                        {report.accessibleFormats[key] ?? 0}
                      </p>
                      <p className="hint" style={{ color: COLORS.muted }}>
                        {key}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <div>
                  <h3 className="font-bold" style={{ color: COLORS.navy }}>
                    Learners by linked school
                  </h3>
                  {report.learnersBySchool.length === 0 ? (
                    <p className="hint mt-1">No linked schools are recorded yet.</p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {report.learnersBySchool.map((item) => (
                        <li
                          key={item.schoolId}
                          className="flex items-center justify-between gap-2 rounded-lg border p-2 text-sm"
                          style={{ borderColor: COLORS.border, background: COLORS.bg, color: COLORS.ink }}
                        >
                          <span className="font-semibold" style={{ color: COLORS.navy }}>
                            {item.schoolId}
                          </span>
                          <span className="flex items-center gap-2">
                            <span className="font-bold">{item.displayValue}</span>
                            {item.suppressed ? (
                              <span className="badge" style={{ background: COLORS.gold, color: COLORS.navy }}>
                                Suppressed
                              </span>
                            ) : null}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <h3 className="font-bold" style={{ color: COLORS.navy }}>
                    Learners by grade level
                  </h3>
                  {report.learnersByClassLevel.length === 0 ? (
                    <p className="hint mt-1">No learner counts are available yet.</p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {report.learnersByClassLevel.map((item) => (
                        <li
                          key={item.label}
                          className="flex items-center justify-between gap-2 rounded-lg border p-2 text-sm"
                          style={{ borderColor: COLORS.border, background: COLORS.bg, color: COLORS.ink }}
                        >
                          <span className="font-semibold" style={{ color: COLORS.navy }}>
                            {item.label}
                          </span>
                          <span className="flex items-center gap-2">
                            <span className="font-bold">{item.displayValue}</span>
                            {item.suppressed ? (
                              <span className="badge" style={{ background: COLORS.gold, color: COLORS.navy }}>
                                Suppressed
                              </span>
                            ) : null}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div>
                <h3 className="font-bold" style={{ color: COLORS.navy }}>
                  Aggregate progress completion
                </h3>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {[
                    { label: 'Completed', cell: report.progressCompletion.completed },
                    { label: 'In progress', cell: report.progressCompletion.inProgress },
                    { label: 'Total records', cell: report.progressCompletion.totalRecords },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-lg border p-3"
                      style={{ borderColor: COLORS.border, background: COLORS.bg }}
                    >
                      <p className="text-2xl font-black" style={{ color: COLORS.navy }}>
                        {item.cell.displayValue}
                      </p>
                      <p className="hint" style={{ color: COLORS.muted }}>
                        {item.label}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div
                className="rounded-lg border p-3 text-sm"
                style={{ borderColor: COLORS.border, background: COLORS.bg, color: COLORS.ink }}
              >
                <p className="font-bold" style={{ color: COLORS.navy }}>
                  Privacy protection
                </p>
                <p className="mt-1">{report.privacy.suppressionNote}</p>
                {anySuppressed(report) ? (
                  <p className="mt-2 font-semibold" style={{ color: COLORS.teal }}>
                    Some small counts are shown as &quot;&lt; 5&quot; to protect learner privacy.
                  </p>
                ) : null}
                <p className="mt-2 hint" style={{ color: COLORS.muted }}>
                  Only schools linked to your organization are included. Unlinked schools are
                  excluded, and no learner names or learner IDs appear in this report.
                </p>
              </div>
            </section>
          ) : null}

          {isAdmin ? (
            <section
              aria-labelledby="org-members-heading"
              className="card space-y-4"
              style={{ borderColor: COLORS.border }}
            >
              <div>
                <h2 id="org-members-heading" className="section-title" style={{ color: COLORS.navy }}>
                  Organization Member Provisioning
                </h2>
                <p className="hint" style={{ color: COLORS.muted }}>
                  Add members to your own organization only. New accounts receive a one-time
                  activation token.
                </p>
              </div>

              {provisionError ? (
                <p
                  role="alert"
                  className="rounded-xl border px-3 py-2 text-sm font-semibold"
                  style={{ borderColor: '#8A1F1F', background: COLORS.white, color: '#8A1F1F' }}
                >
                  {provisionError}
                </p>
              ) : null}

              {provisionResult ? (
                <div
                  className="rounded-lg border p-3 text-sm"
                  style={{ borderColor: COLORS.teal, background: COLORS.bg, color: COLORS.ink }}
                >
                  <p className="font-bold" style={{ color: COLORS.navy }}>
                    Member provisioned: {provisionResult.member.name}
                  </p>
                  <p className="mt-1">
                    Role: {formatLabel(provisionResult.member.role)} · Status:{' '}
                    {provisionResult.member.status}
                  </p>
                  <p className="mt-2 font-semibold" style={{ color: COLORS.navy }}>
                    One-time activation token
                  </p>
                  <p
                    className="mt-1 break-all rounded border p-2 font-mono text-xs"
                    style={{ borderColor: COLORS.border, background: COLORS.white, color: COLORS.ink }}
                  >
                    {provisionResult.activationToken}
                  </p>
                  <p className="hint mt-1" style={{ color: COLORS.muted }}>
                    Share this token privately with the member. It expires on{' '}
                    {formatDate(provisionResult.expiresAt)} and cannot be shown again.
                  </p>
                </div>
              ) : null}

              <form
                className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
                onSubmit={(event) => void handleProvision(event)}
              >
                <div>
                  <label className="label" htmlFor="org-member-name">
                    Full name
                  </label>
                  <input
                    id="org-member-name"
                    className="input"
                    value={memberName}
                    onChange={(event) => setMemberName(event.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="label" htmlFor="org-member-email">
                    Email
                  </label>
                  <input
                    id="org-member-email"
                    type="email"
                    className="input"
                    value={memberEmail}
                    onChange={(event) => setMemberEmail(event.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="label" htmlFor="org-member-username">
                    Username (optional)
                  </label>
                  <input
                    id="org-member-username"
                    className="input"
                    value={memberUsername}
                    onChange={(event) => setMemberUsername(event.target.value)}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="org-member-role">
                    Role
                  </label>
                  <select
                    id="org-member-role"
                    className="select"
                    value={memberRole}
                    onChange={(event) => setMemberRole(event.target.value as 'org_member' | 'org_admin')}
                  >
                    <option value="org_member">Organization member</option>
                    <option value="org_admin">Organization administrator</option>
                  </select>
                </div>
                <div className="sm:col-span-2 lg:col-span-4">
                  <button type="submit" className="btn btn-primary" disabled={provisionBusy}>
                    {provisionBusy ? 'Provisioning…' : 'Provision member'}
                  </button>
                </div>
              </form>

              <div>
                <h3 className="font-bold" style={{ color: COLORS.navy }}>
                  Current members
                </h3>
                {members.length === 0 ? (
                  <p className="hint mt-1">No members are recorded for this organization yet.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {members.map((member) => (
                      <li
                        key={member.id}
                        className="rounded-lg border p-3 text-sm"
                        style={{ borderColor: COLORS.border, background: COLORS.bg, color: COLORS.ink }}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold" style={{ color: COLORS.navy }}>
                            {member.name}
                          </span>
                          <span className="flex flex-wrap items-center gap-1">
                            <span
                              className="badge"
                              style={{ background: COLORS.white, color: COLORS.ink, border: `1px solid ${COLORS.border}` }}
                            >
                              {formatLabel(member.role)}
                            </span>
                            <span
                              className="badge"
                              style={{ background: COLORS.white, color: COLORS.muted, border: `1px solid ${COLORS.border}` }}
                            >
                              {member.status}
                            </span>
                          </span>
                        </div>
                        <p className="hint mt-1" style={{ color: COLORS.muted }}>
                          {member.email}
                          {member.username ? ` · ${member.username}` : ''}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          ) : null}

          <section
            aria-labelledby="org-privacy-heading"
            className="card space-y-2"
            style={{ borderColor: COLORS.border, background: COLORS.bg }}
          >
            <h2 id="org-privacy-heading" className="section-title">
              Organization Privacy Notice
            </h2>
            <p className="text-sm" style={{ color: COLORS.ink }}>
              Your organization can only see aggregate data for schools linked to it by the
              TACTALAB platform. Reports never include learner names, learner IDs, or personal
              records. Small counts are suppressed to prevent re-identification. Organization
              access follows Rwanda Law No. 058/2021 on personal data protection.
            </p>
          </section>
        </>
      ) : null}
    </div>
  );
}
