import { useState } from 'react';
import { useApp, useT } from '../state/AppContext';

export function UssdSimulator() {
  const { notify } = useApp();
  const t = useT();
  const [phone, setPhone] = useState('+250788000111');
  const [code, setCode] = useState('*789#');
  const [text, setText] = useState('');
  const [response, setResponse] = useState('');
  const [loading, setLoading] = useState(false);

  const send = async (nextText = text) => {
    setLoading(true);
    try {
      const res = await fetch('/api/ussd-sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, code, text: nextText }),
      });
      const data = await res.json();
      setResponse(String(data.response ?? 'No response'));
    } catch {
      notify('USSD server not reachable — local demo only.', 'error');
      setResponse('END TACTALAB demo: dial *789# to try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="surface-muted p-4 space-y-3">
      <p className="font-semibold">📱 {t('ussdSimulator') ?? 'Feature-phone / USSD simulator'}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="ussd-phone">Phone number</label>
          <input id="ussd-phone" className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="ussd-code">USSD code</label>
          <input id="ussd-code" className="input" value={code} onChange={(e) => setCode(e.target.value)} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="ussd-text">Menu choice (1-4)</label>
        <input id="ussd-text" className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="1" />
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={() => void send()} disabled={loading}>
          {loading ? t('loading') : 'Dial'}
        </button>
        {['1', '2', '3', '4'].map((choice) => (
          <button key={choice} type="button" className="btn btn-secondary !min-h-9 !px-3" onClick={() => { setText(choice); void send(choice); }}>
            {choice}
          </button>
        ))}
      </div>
      {response ? (
        <pre className="surface-muted whitespace-pre-wrap p-3 text-sm" role="status" aria-live="polite">
          {response}
        </pre>
      ) : null}
      <p className="hint">Parents or students without smartphones can dial *789# to receive lesson summaries, request an audio call, or check progress.</p>
    </div>
  );
}
