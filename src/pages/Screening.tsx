import { useState } from 'react';
import { useApp, useT } from '../state/AppContext';
import type { A11yProfile, Mode } from '../types';
import { defaultProfile } from '../types';

type Step = 'visual' | 'audio' | 'reading' | 'motor' | 'result';

const STEPS: Step[] = ['visual', 'audio', 'reading', 'motor', 'result'];

export function Screening() {
  const t = useT();
  const { notify } = useApp();
  const [step, setStep] = useState<Step>('visual');
  const [childName, setChildName] = useState('');
  const [visualScore, setVisualScore] = useState(5);
  const [audioScore, setAudioScore] = useState(5);
  const [readingChunk, setReadingChunk] = useState<'short' | 'medium' | 'long'>('short');
  const [readingSpeed, setReadingSpeed] = useState(5);
  const [targetSize, setTargetSize] = useState<'small' | 'medium' | 'large'>('large');
  const [motorScore, setMotorScore] = useState(5);

  const recommendedModes: Mode[] = [];
  if (visualScore < 4) recommendedModes.push('visual');
  if (audioScore < 4) recommendedModes.push('hearing');
  if (motorScore < 4) recommendedModes.push('motor');
  if (readingSpeed < 4 || readingChunk === 'short') recommendedModes.push('cognitive');
  if (recommendedModes.length === 0) recommendedModes.push('standard');

  const recommendedProfile: A11yProfile = defaultProfile(recommendedModes[0]);
  recommendedProfile.modes = recommendedModes;
  recommendedProfile.fontScale = visualScore < 4 ? 1.6 : 1.2;
  recommendedProfile.largeTargets = motorScore < 4 || visualScore < 4;
  recommendedProfile.captions = audioScore < 4;
  recommendedProfile.dyslexiaFont = readingChunk === 'short';
  recommendedProfile.readingRuler = readingChunk === 'short';
  recommendedProfile.easyRead = readingChunk === 'short';
  recommendedProfile.dwell = motorScore < 4;
  recommendedProfile.voice = motorScore < 4;

  const printReferral = () => {
    const win = window.open('', '_blank');
    if (!win) {
      notify('Allow pop-ups to print the referral summary.', 'error');
      return;
    }
    win.document.write(`<!doctype html><html><head><title>Parent Referral Summary</title>
      <style>body{font-family:Arial,sans-serif;margin:2cm;color:#000;}h1{font-size:18pt;}table{width:100%;border-collapse:collapse;margin-top:1rem;}th,td{border:1px solid #000;padding:6px;}</style></head><body>
      <h1>Functional Screening — Parent Referral Summary</h1>
      <p>Child: ${childName || 'Not named'} · Date: ${new Date().toLocaleDateString()}</p>
      <p>This is a supportive, non-diagnostic screening to help the school provide the right learning supports. It does not label the child.</p>
      <h2>Results</h2>
      <table><thead><tr><th>Area</th><th>Score (1-10)</th></tr></thead><tbody>
        <tr><td>Visual clarity &amp; contrast</td><td>${visualScore}</td></tr>
        <tr><td>Audio &amp; speech clarity</td><td>${audioScore}</td></tr>
        <tr><td>Reading speed</td><td>${readingSpeed}</td></tr>
        <tr><td>Motor precision</td><td>${motorScore}</td></tr>
      </table>
      <h2>Recommended supports</h2>
      <p>${recommendedModes.join(', ')}</p>
      <p>Reading chunk preference: ${readingChunk}. Target size comfort: ${targetSize}.</p>
      <h2>Next steps for parents</h2>
      <ul>
        <li>Encourage the child to use the recommended learning mode at home.</li>
        <li>Share this summary with the class teacher for classroom accommodations.</li>
        <li>If concerns persist, request a formal assessment through the school SNECO focal point.</li>
      </ul>
      <p><em>Prepared by TACTALAB — inclusive learning support, not a medical diagnosis.</em></p>
      </body></html>`);
    win.document.close();
    win.focus();
    win.print();
  };

  const next = () => {
    const index = STEPS.indexOf(step);
    if (index < STEPS.length - 1) setStep(STEPS[index + 1]);
  };
  const back = () => {
    const index = STEPS.indexOf(step);
    if (index > 0) setStep(STEPS[index - 1]);
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-black">{t('screening')}</h1>
      <p className="hint">{t('screeningWizard')} — non-stigmatizing, supportive screening.</p>

      <section className="card space-y-3">
        <label className="block text-sm font-semibold">
          Learner name (optional)
          <input className="input mt-1" value={childName} onChange={(e) => setChildName(e.target.value)} />
        </label>
        <div className="flex flex-wrap gap-2 text-sm">
          {STEPS.map((s, i) => (
            <span key={s} className={`chip ${step === s ? 'ring-2 ring-[var(--accent)]' : ''}`}>
              {i + 1}. {s}
            </span>
          ))}
        </div>
      </section>

      {step === 'visual' && (
        <section className="card space-y-3">
          <h2 className="section-title">{t('screeningVisual')}</h2>
          <p className="hint">Show the learner the chart below and ask them to read the smallest line they can see clearly.</p>
          <div className="surface-muted p-4 text-center">
            <p style={{ fontSize: '2.5rem', lineHeight: 1.1 }}>E F P T O Z</p>
            <p style={{ fontSize: '1.8rem', lineHeight: 1.1 }}>L P E D F C</p>
            <p style={{ fontSize: '1.2rem', lineHeight: 1.1 }}>E D F C Z P</p>
            <p style={{ fontSize: '0.9rem', lineHeight: 1.1 }}>F E L O P Z D</p>
            <p style={{ fontSize: '0.7rem', lineHeight: 1.1 }}>D E F P O T E C</p>
          </div>
          <label className="block text-sm font-semibold">
            Visual clarity score (1 = very difficult, 10 = clear)
            <input type="range" min={1} max={10} value={visualScore} onChange={(e) => setVisualScore(Number(e.target.value))} className="mt-2 w-full" />
            <span className="hint">{visualScore}</span>
          </label>
          <label className="block text-sm font-semibold">
            Contrast comfort
            <select className="select mt-1" value={visualScore < 4 ? 'low' : 'ok'} onChange={() => {}}>
              <option value="ok">Comfortable with default contrast</option>
              <option value="low">Needs high contrast</option>
            </select>
          </label>
        </section>
      )}

      {step === 'audio' && (
        <section className="card space-y-3">
          <h2 className="section-title">{t('screeningAudio')}</h2>
          <p className="hint">Play a short phrase and ask the learner to repeat it.</p>
          <div className="surface-muted p-4 text-center">
            <button type="button" className="btn btn-primary" onClick={() => { const u = new SpeechSynthesisUtterance('TACTALAB helps every learner.'); window.speechSynthesis?.speak(u); }}>
              🔊 Play phrase
            </button>
          </div>
          <label className="block text-sm font-semibold">
            Audio &amp; speech clarity score (1 = very difficult, 10 = clear)
            <input type="range" min={1} max={10} value={audioScore} onChange={(e) => setAudioScore(Number(e.target.value))} className="mt-2 w-full" />
            <span className="hint">{audioScore}</span>
          </label>
        </section>
      )}

      {step === 'reading' && (
        <section className="card space-y-3">
          <h2 className="section-title">{t('screeningReading')}</h2>
          <p className="hint">Ask the learner to read the short paragraph below and note comfort.</p>
          <div className="surface-muted p-4 text-sm">
            Water is important for life. It helps plants grow. People need clean water every day.
          </div>
          <label className="block text-sm font-semibold">
            Reading speed score (1 = very slow, 10 = fluent)
            <input type="range" min={1} max={10} value={readingSpeed} onChange={(e) => setReadingSpeed(Number(e.target.value))} className="mt-2 w-full" />
            <span className="hint">{readingSpeed}</span>
          </label>
          <label className="block text-sm font-semibold">
            Preferred chunk length
            <select className="select mt-1" value={readingChunk} onChange={(e) => setReadingChunk(e.target.value as any)}>
              <option value="short">Short chunks (easy-read)</option>
              <option value="medium">Medium paragraphs</option>
              <option value="long">Long passages</option>
            </select>
          </label>
        </section>
      )}

      {step === 'motor' && (
        <section className="card space-y-3">
          <h2 className="section-title">{t('screeningMotor')}</h2>
          <p className="hint">Ask the learner to tap the targets below; note comfort with size.</p>
          <div className="surface-muted p-4 flex flex-wrap gap-3 justify-center">
            <button type="button" className="btn btn-primary !min-h-8 !min-w-8" aria-label="small target">·</button>
            <button type="button" className="btn btn-primary !min-h-12 !min-w-12" aria-label="medium target">●</button>
            <button type="button" className="btn btn-primary !min-h-16 !min-w-16" aria-label="large target">⬤</button>
          </div>
          <label className="block text-sm font-semibold">
            Motor precision score (1 = very difficult, 10 = precise)
            <input type="range" min={1} max={10} value={motorScore} onChange={(e) => setMotorScore(Number(e.target.value))} className="mt-2 w-full" />
            <span className="hint">{motorScore}</span>
          </label>
          <label className="block text-sm font-semibold">
            Comfortable target size
            <select className="select mt-1" value={targetSize} onChange={(e) => setTargetSize(e.target.value as any)}>
              <option value="small">Small (standard)</option>
              <option value="medium">Medium</option>
              <option value="large">Large (64px+)</option>
            </select>
          </label>
        </section>
      )}

      {step === 'result' && (
        <section className="card space-y-3">
          <h2 className="section-title">{t('recommendedProfile')}</h2>
          <p className="hint">Recommended learning modes: {recommendedModes.join(', ')}</p>
          <div className="surface-muted p-3 text-sm">
            <p><strong>Font scale:</strong> {recommendedProfile.fontScale}</p>
            <p><strong>Large targets:</strong> {recommendedProfile.largeTargets ? 'yes' : 'no'}</p>
            <p><strong>Captions:</strong> {recommendedProfile.captions ? 'yes' : 'no'}</p>
            <p><strong>Easy-read:</strong> {recommendedProfile.easyRead ? 'yes' : 'no'}</p>
            <p><strong>Dwell click:</strong> {recommendedProfile.dwell ? 'yes' : 'no'}</p>
            <p><strong>Voice control:</strong> {recommendedProfile.voice ? 'yes' : 'no'}</p>
          </div>
          <button type="button" className="btn btn-primary" onClick={printReferral}>
            {t('parentReferral')}
          </button>
        </section>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-secondary" onClick={back} disabled={step === 'visual'}>
          Back
        </button>
        {step !== 'result' ? (
          <button type="button" className="btn btn-primary" onClick={next}>
            Next
          </button>
        ) : null}
      </div>
    </div>
  );
}