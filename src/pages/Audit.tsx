import { useMemo, useState } from 'react';
import { useApp, useT } from '../state/AppContext';

const ITEMS: { key: string; label: string; rw: string }[] = [
  { key: 'ramps', label: 'Ramps at entrances', rw: 'Inzira z\'imodoka ku muryango' },
  { key: 'washrooms', label: 'Accessible washrooms', rw: 'Musarani zihawe bose' },
  { key: 'tactilePaths', label: 'Tactile paths', rw: 'Inzira zafatika' },
  { key: 'lighting', label: 'Adequate lighting', rw: 'Umucyo uhagije' },
  { key: 'ictLab', label: 'ICT lab readiness', rw: 'Laboratwari ya ICT iteguye' },
];

export function Audit() {
  const t = useT();
  const { notify } = useApp();
  const [scores, setScores] = useState<Record<string, number>>(() =>
    Object.fromEntries(ITEMS.map((item) => [item.key, 3])),
  );
  const [school, setSchool] = useState('Mukamira Secondary School');
  const [district, setDistrict] = useState('Nyabihu');

  const total = useMemo(
    () => ITEMS.reduce((sum, item) => sum + (scores[item.key] ?? 0), 0),
    [scores],
  );
  const max = ITEMS.length * 5;
  const pct = Math.round((total / max) * 100);

  const printProposal = () => {
    const win = window.open('', '_blank');
    if (!win) {
      notify('Allow pop-ups to print the proposal.', 'error');
      return;
    }
    const rows = ITEMS.map(
      (item) => `<tr><td>${item.label}</td><td>${scores[item.key]}/5</td><td>${scores[item.key] < 3 ? 'HIGH' : scores[item.key] < 4 ? 'MEDIUM' : 'LOW'}</td></tr>`,
    ).join('');
    const gaps = ITEMS.filter((item) => (scores[item.key] ?? 0) < 4)
      .map((item) => `<li>${item.label} — current ${scores[item.key]}/5</li>`)
      .join('');
    win.document.write(`<!doctype html><html><head><title>District / Donor Upgrade Proposal</title>
      <style>body{font-family:Arial,sans-serif;margin:2cm;color:#000;}h1{font-size:18pt;}table{width:100%;border-collapse:collapse;margin-top:1rem;}th,td{border:1px solid #000;padding:6px;}</style></head><body>
      <h1>District / Donor Upgrade Proposal — School Accessibility</h1>
      <p>School: ${school} · District: ${district} · Date: ${new Date().toLocaleDateString()}</p>
      <p>Overall readiness score: ${pct}% (${total}/${max})</p>
      <h2>Scorecard</h2>
      <table><thead><tr><th>Area</th><th>Score</th><th>Priority</th></tr></thead><tbody>${rows}</tbody></table>
      <h2>Prioritised gaps</h2>
      <ul>${gaps || '<li>No critical gaps — maintain standards.</li>'}</ul>
      <h2>Recommended actions</h2>
      <ol>
        <li>Install ramps and handrails at all entrances.</li>
        <li>Adapt at least one washroom for wheelchair users.</li>
        <li>Paint tactile paths from gate to classrooms.</li>
        <li>Improve lighting in classrooms and corridors.</li>
        <li>Equip an ICT lab with accessible devices and TACTALAB.</li>
      </ol>
      <p><em>Prepared by TACTALAB for district officers and donors (e.g. UNICEF, Mastercard Foundation).</em></p>
      </body></html>`);
    win.document.close();
    win.focus();
    win.print();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-black">{t('audit')}</h1>
      <p className="hint">{t('auditScorecard')}</p>

      <section className="card space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">
            School
            <input className="input mt-1" value={school} onChange={(e) => setSchool(e.target.value)} />
          </label>
          <label className="text-sm font-semibold">
            District
            <input className="input mt-1" value={district} onChange={(e) => setDistrict(e.target.value)} />
          </label>
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="section-title">Scorecard (1 = poor, 5 = excellent)</h2>
        {ITEMS.map((item) => (
          <div key={item.key} className="surface-muted p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-sm">{item.label}</span>
              <span className="hint text-xs">{item.rw}</span>
            </div>
            <input
              type="range"
              min={1}
              max={5}
              value={scores[item.key]}
              onChange={(e) => setScores((prev) => ({ ...prev, [item.key]: Number(e.target.value) }))}
              className="mt-2 w-full"
            />
            <span className="hint">{scores[item.key]}/5</span>
          </div>
        ))}
        <p className="text-lg font-black">
          Overall readiness: {pct}% ({total}/{max})
        </p>
      </section>

      <section className="card space-y-3">
        <h2 className="section-title">{t('upgradeProposal')}</h2>
        <button type="button" className="btn btn-primary" onClick={printProposal}>
          {t('printProposal')}
        </button>
      </section>
    </div>
  );
}