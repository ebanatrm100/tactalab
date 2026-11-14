import { useMemo, useState } from 'react';
import type { Student } from '../types';
import { DEFAULT_LOCATION } from '../types';
import { useApp, useT } from '../state/AppContext';

function disabilityCategory(student: Student): string {
  const modes = student.a11y?.modes?.length ? student.a11y.modes : [student.mode];
  if (modes.length > 1) return `Multiple (${modes.join(' + ')})`;
  const labels: Record<string, string> = {
    visual: 'Visual impairment',
    hearing: 'Hearing impairment',
    motor: 'Motor / physical',
    cognitive: 'Cognitive / intellectual',
    standard: 'No recorded disability',
  };
  return labels[student.mode] ?? student.mode;
}

function masteryForStudent(student: Student, progress: ReturnType<typeof useApp>['progress']): number {
  const records = progress.filter((record) => record.studentId === student.id);
  if (records.length === 0) return 0;
  const totalQuestions = records.reduce((sum, record) => sum + (record.total || 0), 0);
  const totalScore = records.reduce((sum, record) => sum + (record.score || 0), 0);
  if (totalQuestions > 0) return Math.round((totalScore / totalQuestions) * 100);
  const completed = records.filter((record) => record.completed).length;
  return Math.round((completed / records.length) * 100);
}

function csvEscape(value: unknown): string {
  const text = String(value ?? '');
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function MinEducReportPanel() {
  const { accessibleStudents, progress, lessons, notify } = useApp();
  const t = useT();
  const [status, setStatus] = useState('');

  const stats = useMemo(() => {
    const byDisability = new Map<string, number>();
    const byGender = new Map<string, number>();
    const byAccommodation = new Map<string, number>();
    const bySchool = new Map<string, { learners: number; masterySum: number; count: number }>();
    let masterySum = 0;

    for (const student of accessibleStudents) {
      const category = disabilityCategory(student);
      byDisability.set(category, (byDisability.get(category) ?? 0) + 1);

      const gender = student.gender ?? 'not-recorded';
      byGender.set(gender, (byGender.get(gender) ?? 0) + 1);

      const modes = student.a11y?.modes?.length ? student.a11y.modes : [student.mode];
      for (const mode of modes) byAccommodation.set(mode, (byAccommodation.get(mode) ?? 0) + 1);
      for (const accommodation of []) {
        byAccommodation.set(accommodation, (byAccommodation.get(accommodation) ?? 0) + 1);
      }

      const location = student.location ?? DEFAULT_LOCATION;
      const schoolKey = `${location.province} / ${location.district} / ${location.sector} / ${location.school}`;
      const mastery = masteryForStudent(student, progress);
      masterySum += mastery;
      const school = bySchool.get(schoolKey) ?? { learners: 0, masterySum: 0, count: 0 };
      school.learners += 1;
      school.masterySum += mastery;
      school.count += 1;
      bySchool.set(schoolKey, school);
    }

    // Accommodation usage from encrypted-style sensitive data is not decrypted here;
    // mode-derived supports are used for the live aggregate.
    return {
      totalLearners: accessibleStudents.length,
      byDisability: Array.from(byDisability.entries()).sort((a, b) => b[1] - a[1]),
      byGender: Array.from(byGender.entries()),
      byAccommodation: Array.from(byAccommodation.entries()).sort((a, b) => b[1] - a[1]),
      bySchool: Array.from(bySchool.entries()),
      averageMastery: accessibleStudents.length ? Math.round(masterySum / accessibleStudents.length) : 0,
      lessons: lessons.length,
    };
  }, [accessibleStudents, lessons.length, progress]);

  const exportCsv = () => {
    const header = [
      'Student ID',
      'Name',
      'Gender',
      'Class',
      'Province',
      'District',
      'Sector',
      'School',
      'Disability category',
      'Primary mode',
      'Stacked modes',
      'Mastery %',
    ];
    const rows = accessibleStudents.map((student) => {
      const location = student.location ?? DEFAULT_LOCATION;
      return [
        student.id,
        student.name,
        student.gender ?? '',
        student.classLevel,
        location.province,
        location.district,
        location.sector,
        location.school,
        disabilityCategory(student),
        student.mode,
        (student.a11y?.modes ?? [student.mode]).join(';'),
        masteryForStudent(student, progress),
      ];
    });
    const csv = [header, ...rows].map((row) => row.map(csvEscape).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'tactalab-mineduc-sdms-roster.csv';
    anchor.click();
    URL.revokeObjectURL(url);
    setStatus('SDMS-compatible CSV exported.');
    notify('MINEDUC CSV exported.', 'success');
  };

  const printMinistrySummary = () => {
    const win = window.open('', '_blank');
    if (!win) {
      notify('Allow pop-ups to print the ministry summary.', 'error');
      return;
    }
    const disabilityRows = stats.byDisability
      .map(([name, count]) => `<tr><td>${name}</td><td>${count}</td><td>${Math.round((count / Math.max(1, stats.totalLearners)) * 100)}%</td></tr>`)
      .join('');
    const genderRows = stats.byGender
      .map(([name, count]) => `<tr><td>${name}</td><td>${count}</td></tr>`)
      .join('');
    const accommodationRows = stats.byAccommodation
      .map(([name, count]) => `<tr><td>${name}</td><td>${count}</td></tr>`)
      .join('');
    const schoolRows = stats.bySchool
      .map(([name, value]) => `<tr><td>${name}</td><td>${value.learners}</td><td>${value.count ? Math.round(value.masterySum / value.count) : 0}%</td></tr>`)
      .join('');

    win.document.write(`<!doctype html><html><head><title>MINEDUC / NESA Special Needs Compliance Summary</title>
      <style>
        body { font-family: Arial, sans-serif; margin: 2cm; color: #000; }
        h1 { font-size: 20pt; }
        h2 { font-size: 14pt; margin-top: 1.2rem; }
        table { width: 100%; border-collapse: collapse; margin-top: 0.5rem; }
        th, td { border: 1px solid #000; padding: 6px; text-align: left; }
        .meta { margin: 0.5rem 0 1rem; }
      </style></head><body>
      <h1>MINEDUC / NESA Special Needs Compliance Summary</h1>
      <p class="meta">Generated: ${new Date().toLocaleString()} · Platform: TACTALAB · Scope: ${stats.totalLearners} learners · ${stats.lessons} lessons</p>
      <h2>1. Learners by disability category</h2>
      <table><thead><tr><th>Category</th><th>Count</th><th>Share</th></tr></thead><tbody>${disabilityRows || '<tr><td colspan="3">No learners</td></tr>'}</tbody></table>
      <h2>2. Learners by gender</h2>
      <table><thead><tr><th>Gender</th><th>Count</th></tr></thead><tbody>${genderRows || '<tr><td colspan="2">No learners</td></tr>'}</tbody></table>
      <h2>3. Accommodation usage (stackable modes)</h2>
      <table><thead><tr><th>Accommodation</th><th>Learners</th></tr></thead><tbody>${accommodationRows || '<tr><td colspan="2">No data</td></tr>'}</tbody></table>
      <h2>4. Mastery rate by school / district</h2>
      <table><thead><tr><th>Location</th><th>Learners</th><th>Average mastery</th></tr></thead><tbody>${schoolRows || '<tr><td colspan="3">No data</td></tr>'}</tbody></table>
      <h2>5. Overall mastery rate</h2>
      <p><strong>${stats.averageMastery}%</strong> average mastery across all recorded quiz attempts.</p>
      </body></html>`);
    win.document.close();
    win.focus();
    win.print();
  };

  return (
    <div className="surface-muted p-4 space-y-3">
      <p className="font-semibold">📚 MINEDUC / NESA Special Needs Compliance Report</p>
      <p className="hint">
        Real-time aggregates for learners by disability category, gender, accommodation usage and mastery rate.
      </p>
      <div className="grid gap-2 sm:grid-cols-4 text-sm">
        <div className="surface-muted p-2">
          <p className="font-bold">{stats.totalLearners}</p>
          <p className="hint">Learners</p>
        </div>
        <div className="surface-muted p-2">
          <p className="font-bold">{stats.byDisability.length}</p>
          <p className="hint">Disability categories</p>
        </div>
        <div className="surface-muted p-2">
          <p className="font-bold">{stats.byAccommodation.length}</p>
          <p className="hint">Accommodations used</p>
        </div>
        <div className="surface-muted p-2">
          <p className="font-bold">{stats.averageMastery}%</p>
          <p className="hint">Average mastery</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 text-sm">
        <div className="surface-muted p-3">
          <p className="font-semibold mb-2">Learners by disability category</p>
          <ul className="space-y-1">
            {stats.byDisability.map(([name, count]) => (
              <li key={name} className="flex justify-between gap-2">
                <span>{name}</span>
                <span className="font-bold">{count}</span>
              </li>
            ))}
            {stats.byDisability.length === 0 ? <li className="hint">No learners</li> : null}
          </ul>
        </div>
        <div className="surface-muted p-3">
          <p className="font-semibold mb-2">Accommodation usage</p>
          <ul className="space-y-1">
            {stats.byAccommodation.map(([name, count]) => (
              <li key={name} className="flex justify-between gap-2">
                <span>{name}</span>
                <span className="font-bold">{count}</span>
              </li>
            ))}
            {stats.byAccommodation.length === 0 ? <li className="hint">No data</li> : null}
          </ul>
        </div>
      </div>

      {status ? <p className="hint" role="status">{status}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={exportCsv}>
          Export SDMS CSV
        </button>
        <button type="button" className="btn btn-secondary" onClick={printMinistrySummary}>
          Print ministry summary
        </button>
      </div>
    </div>
  );
}
