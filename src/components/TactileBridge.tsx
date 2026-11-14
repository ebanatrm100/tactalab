import { useMemo } from 'react';
import { brailleCells } from '../lib/braille';
import { sendTextToSerial, serialSupported } from '../lib/serial';
import { useApp } from '../state/AppContext';

export function TactileBridge({ text }: { text: string }) {
  const { notify } = useApp();
  const cells = useMemo(
    () => brailleCells(text).filter((cell) => cell.char !== '\n').slice(0, 24),
    [text],
  );

  const connect = () => {
    void sendTextToSerial(text)
      .then(() => notify('Connected and sent text to tactile device.', 'success'))
      .catch((error) =>
        notify(error instanceof Error ? error.message : 'Tactile device connection failed.', 'error'),
      );
  };

  return (
    <div className="surface-muted p-3 space-y-3">
      <p className="font-semibold">🔌 Connect Tactile / Arduino Hardware</p>
      <p className="hint">
        {serialSupported()
          ? 'Web Serial is available. Click to pair a Braille embosser or Arduino tactile display.'
          : 'Web Serial is not supported in this browser. The live 6-dot simulator below mirrors the output.'}
      </p>
      <div className="flex flex-wrap gap-2">
        {serialSupported() ? (
          <button type="button" className="btn btn-primary" onClick={connect}>
            Connect Tactile / Arduino Hardware
          </button>
        ) : null}
      </div>
      <div
        className="grid gap-3 sm:grid-cols-4 md:grid-cols-6"
        role="img"
        aria-label="Live 6-dot tactile simulator"
      >
        {cells.map((cell, index) => (
          <div key={index} className="grid grid-cols-2 gap-1 rounded border p-1" style={{ borderColor: 'var(--border)' }}>
            <div className="flex flex-col gap-1">
              {[1, 2, 3].map((dot) => (
                <span
                  key={dot}
                  className="h-3 w-3 rounded-full"
                  style={{
                    background: cell.dots.includes(dot) ? 'var(--text)' : 'var(--bg-soft)',
                  }}
                  aria-hidden="true"
                />
              ))}
            </div>
            <div className="flex flex-col gap-1">
              {[4, 5, 6].map((dot) => (
                <span
                  key={dot}
                  className="h-3 w-3 rounded-full"
                  style={{
                    background: cell.dots.includes(dot) ? 'var(--text)' : 'var(--bg-soft)',
                  }}
                  aria-hidden="true"
                />
              ))}
            </div>
          </div>
        ))}
        {cells.length === 0 ? <p className="hint">No Braille cells to simulate.</p> : null}
      </div>
    </div>
  );
}
