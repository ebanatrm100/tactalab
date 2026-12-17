import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useApp } from '../../../state/AppContext';
import {
  fetchTactaAuditLogs,
  fetchTactaOverview,
  createTactaOrganization,
  createTactaSchool,
  fetchTactaTeam,
  provisionTactaDeveloper,
  updateTactaDeveloper,
  TactaApiError,
  type DeveloperRole,
  type ProvisionDeveloperResult,
  type TactaAuditLog,
  type TactaDeveloper,
  type TactaOverview,
  type TactaTeam,
} from './tactaApi';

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

const DEVELOPER_ROLES: DeveloperRole[] = [
  'platform_admin',
  'frontend_eng',
  'backend_eng',
  'qa_accessibility',
  'partnerships_compliance',
];

const ROLE_LABELS: Record<string, string> = {
  platform_admin: 'Platform Admin & AI Transformation Lead',
  frontend_eng: 'Frontend & Accessibility Lead',
  backend_eng: 'Backend & Offline Infrastructure Lead',
  qa_accessibility: 'Product Research & QA Lead',
  partnerships_compliance: 'Partnerships & Compliance Lead',
  infra_deploy: 'Infrastructure & deploy',
};

const ROLE_DOMAINS: Record<string, string> = {
  platform_admin: 'Admin, Transformation & Intelligence Core (AI Integration)',
  frontend_eng: 'Experience & Accessibility Core (Frontend)',
  backend_eng: 'System & Offline Backbone (Backend)',
  qa_accessibility: 'Classroom Truth, Specs & Quality Assurance',
  partnerships_compliance: 'Ecosystem Bridge, Contracts & Compliance',
  infra_deploy: 'Infrastructure & deploy',
};

function roleLabel(value: string | null | undefined): string {
  if (!value) return 'Unspecified role';
  return ROLE_LABELS[value] ?? value;
}

function formatDateTime(value: string | number | null | undefined): string {
  if (value == null || value === '') return '—';
  const parsed = typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isFinite(parsed)) return String(value);
  return new Date(parsed).toLocaleString();
}

function formatUptime(seconds: number): string {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return `${hours}h ${minutes}m ${secs}s`;
}

function statusBadgeStyle(status: string): { background: string; color: string } {
  if (status === 'active') return { background: COLORS.teal, color: COLORS.white };
  if (status === 'suspended') return { background: '#8A1F1F', color: COLORS.white };
  return { background: COLORS.gold, color: COLORS.navy };
}

export function TactaWorkspacePage() {
  const { sessionUser, effectiveRole } = useApp();
  const role = effectiveRole ?? sessionUser?.role ?? null;
  const isDeveloper = role === 'developer';

  const [overview, setOverview] = useState<TactaOverview | null>(null);
  const [team, setTeam] = useState<TactaTeam | null>(null);
  const [logs, setLogs] = useState<TactaAuditLog[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'denied' | 'error'>('loading');
  const [error, setError] = useState('');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [developerRole, setDeveloperRole] = useState<DeveloperRole>('frontend_eng');
  const [provisionBusy, setProvisionBusy] = useState(false);
  const [provisionError, setProvisionError] = useState('');
  const [provisionResult, setProvisionResult] = useState<ProvisionDeveloperResult | null>(null);
  const [updateError, setUpdateError] = useState('');
  const [updateBusyId, setUpdateBusyId] = useState<string | null>(null);

  const [schoolName, setSchoolName] = useState('');
  const [schoolProvince, setSchoolProvince] = useState('');
  const [schoolDistrict, setSchoolDistrict] = useState('');
  const [schoolSector, setSchoolSector] = useState('');
  const [schoolCode, setSchoolCode] = useState('');
  const [schoolBusy, setSchoolBusy] = useState(false);
  const [schoolMessage, setSchoolMessage] = useState('');

  const [orgName, setOrgName] = useState('');
  const [orgCategory, setOrgCategory] = useState('');
  const [orgBusy, setOrgBusy] = useState(false);
  const [orgMessage, setOrgMessage] = useState('');

  const isPlatformAdmin = team?.viewer?.developerRole === 'platform_admin';

  const load = useCallback(async () => {
    if (!isDeveloper) {
      setStatus('denied');
      return;
    }
    setStatus('loading');
    setError('');
    try {
      const [overviewData, teamData, auditData] = await Promise.all([
        fetchTactaOverview(),
        fetchTactaTeam(),
        fetchTactaAuditLogs(),
      ]);
      setOverview(overviewData);
      setTeam(teamData);
      setLogs(auditData.logs);
      setStatus('ready');
    } catch (err) {
      if (err instanceof TactaApiError && (err.status === 401 || err.status === 403)) {
        setError(err.message || 'TACTA developer access is required.');
        setStatus('denied');
      } else {
        setError(err instanceof Error ? err.message : 'Could not load the TACTA console.');
        setStatus('error');
      }
    }
  }, [isDeveloper]);

  useEffect(() => {
    void load();
  }, [load]);

  const refreshTeamAndLogs = async () => {
    const [teamData, auditData] = await Promise.all([fetchTactaTeam(), fetchTactaAuditLogs()]);
    setTeam(teamData);
    setLogs(auditData.logs);
  };

  const handleProvision = async (event: FormEvent) => {
    event.preventDefault();
    setProvisionError('');
    setProvisionResult(null);
    if (!name.trim() || !email.trim()) {
      setProvisionError('A full name and an email address are required.');
      return;
    }
    setProvisionBusy(true);
    try {
      const result = await provisionTactaDeveloper({
        name: name.trim(),
        email: email.trim(),
        username: username.trim() || undefined,
        developerRole,
      });
      setProvisionResult(result);
      setName('');
      setEmail('');
      setUsername('');
      setDeveloperRole('frontend_eng');
      await refreshTeamAndLogs();
    } catch (err) {
      setProvisionError(
        err instanceof Error ? err.message : 'Could not provision the developer account.',
      );
    } finally {
      setProvisionBusy(false);
    }
  };

  const handleCreateSchool = async (event: FormEvent) => {
    event.preventDefault();
    setSchoolMessage('');
    if (!schoolName.trim()) {
      setSchoolMessage('School name is required.');
      return;
    }
    setSchoolBusy(true);
    try {
      const result = await createTactaSchool({
        name: schoolName.trim(),
        province: schoolProvince.trim(),
        district: schoolDistrict.trim(),
        sector: schoolSector.trim(),
        schoolCode: schoolCode.trim(),
      });
      setSchoolMessage(`Created school ${result.school.name}.`);
      setSchoolName('');
      setSchoolProvince('');
      setSchoolDistrict('');
      setSchoolSector('');
      setSchoolCode('');
      await load();
    } catch (err) {
      setSchoolMessage(err instanceof Error ? err.message : 'Could not create school.');
    } finally {
      setSchoolBusy(false);
    }
  };

  const handleCreateOrganization = async (event: FormEvent) => {
    event.preventDefault();
    setOrgMessage('');
    if (!orgName.trim()) {
      setOrgMessage('Organization name is required.');
      return;
    }
    setOrgBusy(true);
    try {
      const result = await createTactaOrganization({
        name: orgName.trim(),
        category: orgCategory.trim(),
      });
      setOrgMessage(`Created organization ${result.organization.name}.`);
      setOrgName('');
      setOrgCategory('');
      await load();
    } catch (err) {
      setOrgMessage(err instanceof Error ? err.message : 'Could not create organization.');
    } finally {
      setOrgBusy(false);
    }
  };

  const handleUpdate = async (
    developer: TactaDeveloper,
    changes: { developerRole?: DeveloperRole; status?: 'active' | 'suspended' },
  ) => {
    setUpdateError('');
    setUpdateBusyId(developer.id);
    try {
      await updateTactaDeveloper({ developerId: developer.id, ...changes });
      await refreshTeamAndLogs();
    } catch (err) {
      setUpdateError(err instanceof Error ? err.message : 'Could not update the developer account.');
    } finally {
      setUpdateBusyId(null);
    }
  };

  if (!isDeveloper || status === 'denied') {
    return (
      <section className="card space-y-3" role="alert" style={{ borderColor: COLORS.border }}>
        <h1 className="section-title" style={{ color: COLORS.navy }}>
          TACTA Developer Workspace
        </h1>
        <p className="text-sm" style={{ color: COLORS.ink }}>
          This workspace is private to authenticated TACTA developer accounts. No engineering data
          is shown for other roles.
        </p>
        <p className="hint" style={{ color: COLORS.muted }}>
          {error || 'Sign in with a developer account to open the TACTA console.'}
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section
        className="card"
        style={{ background: COLORS.navy, color: COLORS.white, borderColor: COLORS.navy }}
      >
        <p className="text-sm font-semibold" style={{ color: COLORS.mint }}>
          TACTA developer portal
        </p>
        <h1 className="mt-1 text-2xl font-black" style={{ color: COLORS.white }}>TACTA Console</h1>
        <p className="mt-2 text-sm" style={{ color: COLORS.bg }}>
          Runtime diagnostics, the engineering team directory (up to five individual developer
          accounts), and redacted security audit logs.
        </p>
      </section>

      {status === 'loading' ? (
        <p role="status" className="card" style={{ color: COLORS.ink }}>
          Loading TACTA diagnostics…
        </p>
      ) : null}

      {status === 'error' ? (
        <div className="card space-y-2" role="alert" style={{ borderColor: '#8A1F1F', color: '#8A1F1F' }}>
          <p className="font-semibold">{error || 'Could not load the TACTA console.'}</p>
          <button type="button" className="btn btn-secondary" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : null}

      {status === 'ready' && overview && team ? (
        <>
          <section
            aria-labelledby="tacta-health-heading"
            className="card space-y-4"
            style={{ borderColor: COLORS.border }}
          >
            <div>
              <h2 id="tacta-health-heading" className="section-title" style={{ color: COLORS.navy }}>
                System Health &amp; Runtime Diagnostics
              </h2>
              <p className="hint" style={{ color: COLORS.muted }}>
                Live server values. No environment variables, tokens, or secrets are included.
              </p>
            </div>

            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: 'Service', value: overview.service },
                { label: 'Node version', value: overview.nodeVersion },
                { label: 'Uptime', value: formatUptime(overview.uptimeSeconds) },
                { label: 'Storage mode', value: overview.storageMode },
                { label: 'Environment', value: overview.environment },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-lg border p-3"
                  style={{ borderColor: COLORS.border, background: COLORS.bg }}
                >
                  <dt className="hint" style={{ color: COLORS.muted }}>
                    {item.label}
                  </dt>
                  <dd className="mt-1 font-black" style={{ color: COLORS.navy }}>
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="grid gap-3 sm:grid-cols-4 lg:grid-cols-7">
              {[
                { label: 'Users', value: overview.counts.users },
                { label: 'Active sessions', value: overview.counts.activeSessions },
                { label: 'Schools', value: overview.counts.schools },
                { label: 'Organizations', value: overview.counts.organizations },
                { label: 'Lessons', value: overview.counts.lessons },
                { label: 'Students (count)', value: overview.counts.students },
                { label: 'Audit logs', value: overview.counts.auditLogs },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-lg border p-3 text-center"
                  style={{ borderColor: COLORS.border, background: COLORS.white }}
                >
                  <p className="text-2xl font-black" style={{ color: COLORS.teal }}>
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
                Security controls
              </h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {[
                  { key: 'serverSessions', label: 'Server sessions' },
                  { key: 'csrfProtection', label: 'CSRF protection' },
                  { key: 'rateLimiting', label: 'Rate limiting' },
                  { key: 'tenantIsolation', label: 'Tenant isolation' },
                ].map((item) => {
                  const enabled = Boolean(
                    overview.securityStatus[item.key as keyof TactaOverview['securityStatus']],
                  );
                  return (
                    <li
                      key={item.key}
                      className="rounded-full border px-3 py-1 text-sm font-semibold"
                      style={{
                        borderColor: COLORS.border,
                        background: enabled ? COLORS.mint : COLORS.bg,
                        color: COLORS.navy,
                      }}
                    >
                      {enabled ? '✓' : '✕'} {item.label}
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>

          <section
            aria-labelledby="tacta-team-heading"
            className="card space-y-4"
            style={{ borderColor: COLORS.border }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="tacta-team-heading" className="section-title" style={{ color: COLORS.navy }}>
                  TACTA Engineering Team Directory
                </h2>
                <p className="hint" style={{ color: COLORS.muted }}>
                  Individually identified developer accounts. {team.developers.length} of{' '}
                  {team.maxAccounts} slots used · {team.remainingSlots} remaining.
                </p>
              </div>
              <span
                className="badge"
                style={{ background: COLORS.teal, color: COLORS.white }}
              >
                {team.remainingSlots} / {team.maxAccounts} slots free
              </span>
            </div>

            {team.developers.length === 0 ? (
              <p className="hint">No developer accounts are registered yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr style={{ color: COLORS.muted }}>
                      <th className="py-2 pr-3">Developer</th>
                      <th className="py-2 pr-3">Professional title</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Last login</th>
                      {isPlatformAdmin ? <th className="py-2">Manage</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {team.developers.map((developer) => {
                      const busy = updateBusyId === developer.id;
                      const isSelf = developer.id === team.viewer.id;
                      return (
                        <tr key={developer.id} style={{ borderTop: `1px solid ${COLORS.border}` }}>
                          <td className="py-2 pr-3">
                            <p className="font-bold" style={{ color: COLORS.navy }}>
                              {developer.name}
                            </p>
                            <p className="hint" style={{ color: COLORS.muted }}>
                              {developer.email} · {developer.id}
                            </p>
                          </td>
                          <td className="py-2 pr-3" style={{ color: COLORS.ink }}>
                            {isPlatformAdmin ? (
                              <>
                                <select
                                  className="select !min-h-9 !py-1 text-sm"
                                  aria-label={`Engineering role for ${developer.name}`}
                                  value={developer.developerRole ?? ''}
                                  disabled={busy}
                                  onChange={(event) =>
                                    void handleUpdate(developer, {
                                      developerRole: event.target.value as DeveloperRole,
                                    })
                                  }
                                >
                                  {developer.developerRole &&
                                  !DEVELOPER_ROLES.includes(developer.developerRole as DeveloperRole) ? (
                                    <option value={developer.developerRole}>
                                      {roleLabel(developer.developerRole)}
                                    </option>
                                  ) : null}
                                  {DEVELOPER_ROLES.map((value) => (
                                    <option key={value} value={value}>
                                      {roleLabel(value)}
                                    </option>
                                  ))}
                                </select>
                                <p className="hint" style={{ color: COLORS.muted }}>
                                  {developer.developerDomain ??
                                    ROLE_DOMAINS[developer.developerRole ?? ''] ??
                                    '—'}
                                </p>
                              </>
                            ) : (
                              <>
                                <p className="font-semibold" style={{ color: COLORS.ink }}>
                                  {developer.developerTitle ??
                                    roleLabel(developer.developerRole)}
                                </p>
                                <p className="hint" style={{ color: COLORS.muted }}>
                                  {developer.developerDomain ??
                                    ROLE_DOMAINS[developer.developerRole ?? ''] ??
                                    '—'}
                                </p>
                              </>
                            )}
                          </td>
                          <td className="py-2 pr-3">
                            <span
                              className="badge"
                              style={statusBadgeStyle(developer.status)}
                            >
                              {developer.status}
                            </span>
                          </td>
                          <td className="py-2 pr-3" style={{ color: COLORS.muted }}>
                            {formatDateTime(developer.lastLoginAt)}
                          </td>
                          {isPlatformAdmin ? (
                            <td className="py-2">
                              <button
                                type="button"
                                className="btn btn-secondary !min-h-8 !px-3 text-sm"
                                disabled={busy || isSelf}
                                title={
                                  isSelf
                                    ? 'You cannot suspend your own account'
                                    : developer.status === 'active'
                                      ? 'Suspend developer account'
                                      : 'Reactivate developer account'
                                }
                                onClick={() =>
                                  void handleUpdate(developer, {
                                    status: developer.status === 'active' ? 'suspended' : 'active',
                                  })
                                }
                              >
                                {developer.status === 'active' ? 'Suspend' : 'Reactivate'}
                              </button>
                            </td>
                          ) : null}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {updateError ? (
              <p role="alert" className="text-sm font-semibold" style={{ color: '#8A1F1F' }}>
                {updateError}
              </p>
            ) : null}

            {isPlatformAdmin ? (
              <div
                className="space-y-3 rounded-lg border p-4"
                style={{ borderColor: COLORS.border, background: COLORS.bg }}
              >
                <div>
                  <h3 className="font-bold" style={{ color: COLORS.navy }}>
                    Provision an individual developer account
                  </h3>
                  <p className="hint" style={{ color: COLORS.muted }}>
                    Up to {team.maxAccounts} developer accounts in total. Each account receives a
                    one-time activation link.
                  </p>
                </div>

                {team.remainingSlots <= 0 ? (
                  <p className="text-sm font-semibold" style={{ color: COLORS.navy }}>
                    All {team.maxAccounts} developer slots are in use.
                  </p>
                ) : (
                  <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={handleProvision}>
                    <label className="text-sm font-semibold" style={{ color: COLORS.ink }}>
                      Full name
                      <input
                        className="input mt-1"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        autoComplete="off"
                        required
                      />
                    </label>
                    <label className="text-sm font-semibold" style={{ color: COLORS.ink }}>
                      Email
                      <input
                        className="input mt-1"
                        type="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        autoComplete="off"
                        required
                      />
                    </label>
                    <label className="text-sm font-semibold" style={{ color: COLORS.ink }}>
                      Username (optional)
                      <input
                        className="input mt-1"
                        value={username}
                        onChange={(event) => setUsername(event.target.value)}
                        autoComplete="off"
                      />
                    </label>
                    <label className="text-sm font-semibold" style={{ color: COLORS.ink }}>
                      Engineering role
                      <select
                        className="select mt-1"
                        value={developerRole}
                        onChange={(event) => setDeveloperRole(event.target.value as DeveloperRole)}
                      >
                        {DEVELOPER_ROLES.map((value) => (
                          <option key={value} value={value}>
                            {roleLabel(value)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="sm:col-span-2 lg:col-span-4">
                      <button type="submit" className="btn btn-primary" disabled={provisionBusy}>
                        {provisionBusy ? 'Provisioning…' : 'Provision developer account'}
                      </button>
                    </div>
                  </form>
                )}

                {provisionError ? (
                  <p role="alert" className="text-sm font-semibold" style={{ color: '#8A1F1F' }}>
                    {provisionError}
                  </p>
                ) : null}

                {provisionResult ? (
                  <div
                    className="space-y-2 rounded-lg border p-3"
                    style={{ borderColor: COLORS.teal, background: COLORS.white }}
                  >
                    <p className="font-bold" style={{ color: COLORS.teal }}>
                      Account created for {provisionResult.developer.name} (
                      {roleLabel(provisionResult.developer.developerRole)})
                    </p>
                    <p className="hint" style={{ color: COLORS.muted }}>
                      Share this one-time activation token securely. It is shown only once and
                      expires {formatDateTime(provisionResult.expiresAt)}.
                    </p>
                    <code
                      className="block break-all rounded p-2 text-sm"
                      style={{ background: COLORS.bg, color: COLORS.navy }}
                    >
                      {provisionResult.activationToken}
                    </code>
                    <p className="hint" style={{ color: COLORS.muted }}>
                      Activation link: /activate?token={provisionResult.activationToken}
                    </p>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="hint" style={{ color: COLORS.muted }}>
                Provisioning and account updates require the platform administrator role.
              </p>
            )}
          </section>

          {isPlatformAdmin ? (
            <section
              aria-labelledby="tacta-onboarding-heading"
              className="card space-y-4"
              style={{ borderColor: COLORS.border }}
            >
              <h2 id="tacta-onboarding-heading" className="section-title" style={{ color: COLORS.navy }}>
                Register New School &amp; Education Organization
              </h2>
              <form className="grid gap-3 sm:grid-cols-2" onSubmit={handleCreateSchool}>
                <label className="text-sm font-semibold" style={{ color: COLORS.ink }}>
                  School name
                  <input className="input mt-1" value={schoolName} onChange={(e) => setSchoolName(e.target.value)} required />
                </label>
                <label className="text-sm font-semibold" style={{ color: COLORS.ink }}>
                  Province
                  <input className="input mt-1" value={schoolProvince} onChange={(e) => setSchoolProvince(e.target.value)} />
                </label>
                <label className="text-sm font-semibold" style={{ color: COLORS.ink }}>
                  District
                  <input className="input mt-1" value={schoolDistrict} onChange={(e) => setSchoolDistrict(e.target.value)} />
                </label>
                <label className="text-sm font-semibold" style={{ color: COLORS.ink }}>
                  Sector
                  <input className="input mt-1" value={schoolSector} onChange={(e) => setSchoolSector(e.target.value)} />
                </label>
                <label className="text-sm font-semibold" style={{ color: COLORS.ink }}>
                  School code
                  <input className="input mt-1" value={schoolCode} onChange={(e) => setSchoolCode(e.target.value)} />
                </label>
                <div className="sm:col-span-2">
                  <button type="submit" className="btn btn-primary" disabled={schoolBusy}>
                    {schoolBusy ? 'Creating…' : 'Register school'}
                  </button>
                  {schoolMessage ? <p className="mt-2 text-sm" style={{ color: COLORS.muted }}>{schoolMessage}</p> : null}
                </div>
              </form>
              <form className="grid gap-3 sm:grid-cols-2" onSubmit={handleCreateOrganization}>
                <label className="text-sm font-semibold" style={{ color: COLORS.ink }}>
                  Organization name
                  <input className="input mt-1" value={orgName} onChange={(e) => setOrgName(e.target.value)} required />
                </label>
                <label className="text-sm font-semibold" style={{ color: COLORS.ink }}>
                  Category
                  <input className="input mt-1" value={orgCategory} onChange={(e) => setOrgCategory(e.target.value)} />
                </label>
                <div className="sm:col-span-2">
                  <button type="submit" className="btn btn-primary" disabled={orgBusy}>
                    {orgBusy ? 'Creating…' : 'Register organization'}
                  </button>
                  {orgMessage ? <p className="mt-2 text-sm" style={{ color: COLORS.muted }}>{orgMessage}</p> : null}
                </div>
              </form>
            </section>
          ) : null}

          <section
            aria-labelledby="tacta-audit-heading"
            className="card space-y-3"
            style={{ borderColor: COLORS.border }}
          >
            <div>
              <h2 id="tacta-audit-heading" className="section-title" style={{ color: COLORS.navy }}>
                Redacted Security &amp; Audit Log
              </h2>
              <p className="hint" style={{ color: COLORS.muted }}>
                Most recent {logs.length} entries (newest first, maximum 100). Sensitive values are
                removed.
              </p>
            </div>
            {logs.length === 0 ? (
              <p className="hint">No audit entries are recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr style={{ color: COLORS.muted }}>
                      <th className="py-2 pr-3">Timestamp</th>
                      <th className="py-2 pr-3">Event</th>
                      <th className="py-2 pr-3">Actor</th>
                      <th className="py-2 pr-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((entry, index) => (
                      <tr
                        key={entry.id ?? `${entry.action}-${index}`}
                        style={{ borderTop: `1px solid ${COLORS.border}` }}
                      >
                        <td className="py-2 pr-3" style={{ color: COLORS.muted }}>
                          {formatDateTime(entry.at)}
                        </td>
                        <td className="py-2 pr-3">
                          <p className="font-semibold" style={{ color: COLORS.navy }}>
                            {entry.action}
                          </p>
                          {entry.detail ? (
                            <p className="hint" style={{ color: COLORS.muted }}>
                              {entry.detail}
                            </p>
                          ) : null}
                        </td>
                        <td className="py-2 pr-3" style={{ color: COLORS.ink }}>
                          {entry.role || 'system'}
                          <span className="hint block" style={{ color: COLORS.muted }}>
                            {entry.actorId || '—'}
                          </span>
                        </td>
                        <td className="py-2 pr-3">
                          <span
                            className="badge"
                            style={
                              entry.status === 'denied' || entry.status === 'failed'
                                ? { background: '#8A1F1F', color: COLORS.white }
                                : { background: COLORS.mint, color: COLORS.navy }
                            }
                          >
                            {entry.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
