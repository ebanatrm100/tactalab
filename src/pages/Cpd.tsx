import { useMemo, useState } from 'react';
import { useApp, useT } from '../state/AppContext';

interface Module {
  id: string;
  title: string;
  titleRw: string;
  content: string;
  contentRw: string;
  questions: { q: string; options: string[]; answer: number }[];
}

const MODULES: Module[] = [
  {
    id: 'udl',
    title: 'Universal Design for Learning',
    titleRw: 'Gahunda yo Kwiga ku Bantu Bose (UDL)',
    content:
      'Universal Design for Learning means designing lessons that work for every learner from the start: multiple ways to engage, represent information, and express understanding. TACTALAB generates four accessible views from one lesson so no learner is left behind.',
    contentRw:
      'UDL ni ugutekanya amasomo akora ku banyeshuri bose kuva ku ntangiriro: uburyo bwinshi bwo kwishimisha, kumenya no kwerekana. TACTALAB ihindura isomo rimwe mu buryo bune.',
    questions: [
      { q: 'UDL focuses on…', options: ['Only gifted learners', 'All learners from the start', 'Only exams'], answer: 1 },
      { q: 'TACTALAB generates…', options: ['One view', 'Four accessible views', 'Only audio'], answer: 1 },
      { q: 'UDL stands for…', options: ['Universal Design for Learning', 'United Digital Lab', 'Universal Data Link'], answer: 0 },
    ],
  },
  {
    id: 'multi',
    title: 'Adapting lessons for multi-disabled learners',
    titleRw: 'Guhindura amasomo ku banyeshuri bafite ubumuga butandukanye',
    content:
      'Some learners have more than one disability (for example low vision + motor). Accommodations must stack, not replace each other. TACTALAB composes profiles so high contrast, captions, dwell click and easy-read can all be active together.',
    contentRw:
      'Abanyeshuri bamwe bafite ubumuga bwinshi (nk\'ubumuga bwo kutabona + kugenda). Ubufasha bugomba gukorana, ntibugomba gusimbura. TACTALAB ihuza uburyo kugira ngo byose bikore hamwe.',
    questions: [
      { q: 'When a learner has low vision + motor, supports should…', options: ['Replace each other', 'Stack together', 'Be disabled'], answer: 1 },
      { q: 'Stackable profiles keep…', options: ['Only one accommodation', 'All needed accommodations', 'No accommodations'], answer: 1 },
      { q: 'Keza Uwera has…', options: ['Low vision only', 'Low vision + motor', 'No disability'], answer: 1 },
    ],
  },
  {
    id: 'exam',
    title: 'Rwanda Ministerial Order exam accommodations',
    titleRw: 'Ubufasha mu bigerageza nk\'uko Ministeri ibiteganya',
    content:
      'NESA exam accommodations include extra time (1.0x, 1.25x, 1.5x, untimed), a scribe (voice-to-text with manual fallback), and accessible formats. SNECO issues an Accommodation Passport that travels with the learner.',
    contentRw:
      'Ubufasha mu bigerageza bwa NESA burimo igihe cyongerewe (1.0x, 1.25x, 1.5x, nta gipimo), umwanditsi (ijwi cyangwa ukuboko), n\'uburyo bworoshye. SNECO itanga pasiporo y\'ubufasha.',
    questions: [
      { q: 'Allowed extra-time options include…', options: ['Only 1.0x', '1.0x, 1.25x, 1.5x, untimed', 'Only 2x'], answer: 1 },
      { q: 'A scribe can be…', options: ['Voice-to-text only', 'Manual only', 'Voice-to-text or manual fallback'], answer: 2 },
      { q: 'Accommodation Passport is issued by…', options: ['Teacher only', 'SNECO', 'Student'], answer: 1 },
    ],
  },
];

export function Cpd() {
  const t = useT();
  const { notify } = useApp();
  const [answers, setAnswers] = useState<Record<string, number[]>>({});
  const [scores, setScores] = useState<Record<string, number>>({});
  const [certificateId, setCertificateId] = useState('');

  const passedAll = useMemo(
    () => MODULES.every((m) => (scores[m.id] ?? 0) >= 2),
    [scores],
  );

  const submitModule = (mod: Module) => {
    const selected = answers[mod.id] ?? [];
    let score = 0;
    mod.questions.forEach((q, i) => {
      if (selected[i] === q.answer) score += 1;
    });
    setScores((prev) => ({ ...prev, [mod.id]: score }));
    notify(score >= 2 ? 'Module passed.' : 'Try again — need 2/3.', score >= 2 ? 'success' : 'error');
  };

  const generateCertificate = async () => {
    if (!passedAll) {
      notify('Complete all modules first.', 'error');
      return;
    }
    const seed = `tactalab-cpd:${Date.now()}:${Math.random()}`;
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(seed));
    const id = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 24)
      .toUpperCase();
    setCertificateId(id);
    notify('Certificate generated.', 'success');
  };

  const printCertificate = () => {
    if (!certificateId) return;
    const win = window.open('', '_blank');
    if (!win) {
      notify('Allow pop-ups to print.', 'error');
      return;
    }
    win.document.write(`<!doctype html><html><head><title>Inclusive Educator Certificate</title>
      <style>
        body { font-family: Georgia, serif; margin: 2cm; color: #000; text-align: center; }
        h1 { font-size: 26pt; }
        .box { border: 4px double #000; padding: 2cm; margin-top: 1cm; }
        .id { font-family: monospace; font-size: 12pt; margin-top: 1cm; }
      </style></head><body>
      <div class="box">
        <h1>Official Inclusive Educator Certificate</h1>
        <p>TACTALAB — Teacher Inclusion Training &amp; CPD</p>
        <p>This certifies that the holder has completed all three CPD modules on Universal Design for Learning, adapting lessons for multi-disabled learners, and Rwanda Ministerial Order exam accommodations.</p>
        <p class="id">Verification ID (SHA-256): ${certificateId}</p>
        <p>Issued: ${new Date().toLocaleDateString()}</p>
      </div>
      </body></html>`);
    win.document.close();
    win.focus();
    win.print();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-black">{t('cpd')}</h1>
      <p className="hint">{t('cpdModules')} — 3 bite-sized interactive modules.</p>

      {MODULES.map((mod) => {
        const selected = answers[mod.id] ?? [];
        const score = scores[mod.id];
        return (
          <section key={mod.id} className="card space-y-3">
            <h2 className="section-title">{mod.title}</h2>
            <p className="text-sm" style={{ color: 'var(--muted)' }}>{mod.content}</p>
            <p className="text-sm italic" style={{ color: 'var(--muted)' }}>{mod.contentRw}</p>
            <div className="space-y-2">
              {mod.questions.map((q, qi) => (
                <div key={qi} className="surface-muted p-3">
                  <p className="font-semibold text-sm">{q.q}</p>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {q.options.map((opt, oi) => (
                      <button
                        key={oi}
                        type="button"
                        className={`chip ${selected[qi] === oi ? 'ring-2 ring-[var(--accent)]' : ''}`}
                        onClick={() =>
                          setAnswers((prev) => {
                            const arr = [...(prev[mod.id] ?? [])];
                            arr[qi] = oi;
                            return { ...prev, [mod.id]: arr };
                          })
                        }
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="btn btn-primary" onClick={() => submitModule(mod)}>
                Submit check
              </button>
              {score !== undefined ? (
                <span className="badge">
                  Score: {score}/3 {score >= 2 ? '✓' : ''}
                </span>
              ) : null}
            </div>
          </section>
        );
      })}

      <section className="card space-y-3">
        <h2 className="section-title">{t('generateCertificate')}</h2>
        <p className="hint">Pass all three modules (2/3 each) to generate your certificate.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={() => void generateCertificate()} disabled={!passedAll}>
            {t('generateCertificate')}
          </button>
          <button type="button" className="btn btn-secondary" onClick={printCertificate} disabled={!certificateId}>
            Print certificate
          </button>
        </div>
        {certificateId ? (
          <p className="hint" role="status">
            {t('certificateId')}: <span className="font-mono">{certificateId}</span>
          </p>
        ) : null}
      </section>
    </div>
  );
}