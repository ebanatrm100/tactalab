import { useMemo, useState } from 'react';
import { useApp, useT } from '../state/AppContext';

type Tier = 'community' | 'school-pro' | 'ngo-cohort' | 'ministry';

const TIER_LABELS: Record<Tier, string> = {
  community: 'tierCommunity',
  'school-pro': 'tierSchoolPro',
  'ngo-cohort': 'tierNgo',
  ministry: 'tierMinistry',
};

const PRICES: Record<Tier, { rwf: number; usd: number; seats: string }> = {
  community: { rwf: 0, usd: 0, seats: '1 teacher / home learner' },
  'school-pro': { rwf: 1200000, usd: 900, seats: '1 school (up to 40 teachers)' },
  'ngo-cohort': { rwf: 4500000, usd: 3400, seats: '5 rural public schools' },
  ministry: { rwf: 25000000, usd: 18500, seats: 'Unlimited district / national' },
};

const LICENSE_SECRET = 'tactalab-offline-license-secret-2026';

async function hmacSign(payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(LICENSE_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hmacVerify(payload: string, signature: string): Promise<boolean> {
  const expected = await hmacSign(payload);
  if (expected.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}

interface LicenseKey {
  org: string;
  tier: Tier;
  seats: string;
  issuedAt: number;
  expiresAt: number;
  signature: string;
}

export function Licensing() {
  const t = useT();
  const { notify } = useApp();
  const [org, setOrg] = useState('Mukamira Secondary School');
  const [tier, setTier] = useState<Tier>('school-pro');
  const [licenseInput, setLicenseInput] = useState('');
  const [licenseStatus, setLicenseStatus] = useState('');
  const [generated, setGenerated] = useState('');
  const [currency, setCurrency] = useState<'RWF' | 'USD'>('RWF');
  const [payment, setPayment] = useState<'mobile-money' | 'bank-transfer'>('mobile-money');
  const [seats, setSeats] = useState(1);

  const price = useMemo(() => {
    const base = PRICES[tier];
    const multiplier = tier === 'ngo-cohort' ? Math.ceil(seats / 5) : seats;
    return {
      rwf: base.rwf * multiplier,
      usd: base.usd * multiplier,
    };
  }, [tier, seats]);

  const generateLicense = async () => {
    const issuedAt = Date.now();
    const expiresAt = issuedAt + 365 * 24 * 60 * 60 * 1000;
    const body = JSON.stringify({ org, tier, seats: PRICES[tier].seats, issuedAt, expiresAt });
    const signature = await hmacSign(body);
    const key: LicenseKey = { org, tier, seats: PRICES[tier].seats, issuedAt, expiresAt, signature };
    const encoded = btoa(JSON.stringify(key));
    setGenerated(encoded);
    setLicenseStatus(t('licenseValid'));
    notify('License key generated.', 'success');
  };

  const activateLicense = async () => {
    try {
      const parsed = JSON.parse(atob(licenseInput.trim())) as LicenseKey;
      const body = JSON.stringify({
        org: parsed.org,
        tier: parsed.tier,
        seats: parsed.seats,
        issuedAt: parsed.issuedAt,
        expiresAt: parsed.expiresAt,
      });
      const ok = await hmacVerify(body, parsed.signature);
      if (!ok || Date.now() > parsed.expiresAt) {
        setLicenseStatus(t('licenseInvalid'));
        notify('Invalid or expired license key.', 'error');
        return;
      }
      setLicenseStatus(`${t('licenseValid')} — ${parsed.org} (${parsed.tier})`);
      notify('License activated successfully.', 'success');
    } catch {
      setLicenseStatus(t('licenseInvalid'));
      notify('Invalid license key.', 'error');
    }
  };

  const downloadLicense = () => {
    if (!generated) return;
    const blob = new Blob([generated], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${org.replace(/\s+/g, '-')}.tactalicense`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const printInvoice = () => {
    const win = window.open('', '_blank');
    if (!win) {
      notify('Allow pop-ups to print the invoice.', 'error');
      return;
    }
    const amount = currency === 'RWF' ? price.rwf : price.usd;
    const symbol = currency === 'RWF' ? 'RWF' : 'USD';
    win.document.write(`<!doctype html><html><head><title>Procurement Invoice — TACTALAB</title>
      <style>
        body { font-family: Arial, sans-serif; margin: 2cm; color: #000; }
        h1 { font-size: 20pt; }
        table { width: 100%; border-collapse: collapse; margin-top: 1rem; }
        th, td { border: 1px solid #000; padding: 8px; }
        .meta { margin: 0.5rem 0 1rem; }
        .total { font-weight: bold; font-size: 14pt; }
      </style></head><body>
      <h1>TACTALAB — Procurement Invoice</h1>
      <p class="meta">Date: ${new Date().toLocaleDateString()} · Invoice #: INV-${Date.now().toString(36).toUpperCase()}</p>
      <p><strong>Organisation:</strong> ${org}</p>
      <p><strong>Tier:</strong> ${tier}</p>
      <p><strong>Seats / scope:</strong> ${PRICES[tier].seats} × ${seats}</p>
      <table>
        <thead><tr><th>Item</th><th>Currency</th><th>Amount</th></tr></thead>
        <tbody>
          <tr><td>${tier} annual license</td><td>${symbol}</td><td>${amount.toLocaleString()}</td></tr>
        </tbody>
      </table>
      <p class="total">Total due: ${symbol} ${amount.toLocaleString()}</p>
      <h2>Payment details</h2>
      <p><strong>Method:</strong> ${payment === 'mobile-money' ? 'Mobile Money (MTN MoMo / Airtel Money)' : 'Bank transfer'}</p>
      ${
        payment === 'mobile-money'
          ? '<p>Pay to: +250 788 000 000 (TACTALAB Ltd) · Reference: invoice number above.</p>'
          : '<p>Bank: Bank of Kigali · Account: 000123456789 · SWIFT: BKIGRWRW · Reference: invoice number above.</p>'
      }
      <p class="meta">This invoice is valid for 30 days. License activates on payment confirmation.</p>
      </body></html>`);
    win.document.close();
    win.focus();
    win.print();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-black">{t('licensing')}</h1>

      <section className="card space-y-3">
        <h2 className="section-title">Organisation &amp; tier</h2>
        <label className="block text-sm font-semibold">
          Organisation name
          <input className="input mt-1" value={org} onChange={(e) => setOrg(e.target.value)} />
        </label>
        <label className="block text-sm font-semibold">
          License tier
          <select className="select mt-1" value={tier} onChange={(e) => setTier(e.target.value as Tier)}>
            {(Object.keys(PRICES) as Tier[]).map((key) => (
              <option key={key} value={key}>
                {t(TIER_LABELS[key])} — {PRICES[key].seats}
              </option>
            ))}
          </select>
        </label>
        <div className="grid gap-2 sm:grid-cols-4 text-sm">
          {(Object.keys(PRICES) as Tier[]).map((key) => (
            <div key={key} className={`surface-muted p-3 ${tier === key ? 'ring-2 ring-[var(--accent)]' : ''}`}>
              <p className="font-bold">{t(TIER_LABELS[key])}</p>
              <p className="hint">{PRICES[key].seats}</p>
              <p className="mt-1 font-semibold">
                {PRICES[key].rwf === 0 ? 'Free' : `RWF ${PRICES[key].rwf.toLocaleString()}`}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="section-title">{t('generateLicense')}</h2>
        <p className="hint">Generates an HMAC-SHA256 signed .tactalicense key for offline activation.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={() => void generateLicense()}>
            {t('generateLicense')}
          </button>
          <button type="button" className="btn btn-secondary" onClick={downloadLicense} disabled={!generated}>
            Download .tactalicense
          </button>
        </div>
        {generated ? (
          <textarea className="input min-h-[6rem] w-full font-mono text-xs" readOnly value={generated} />
        ) : null}
        {licenseStatus ? <p className="hint" role="status">{licenseStatus}</p> : null}
      </section>

      <section className="card space-y-3">
        <h2 className="section-title">{t('activateLicense')}</h2>
        <textarea
          className="input min-h-[6rem] w-full font-mono text-xs"
          placeholder="Paste .tactalicense key here…"
          value={licenseInput}
          onChange={(e) => setLicenseInput(e.target.value)}
        />
        <button type="button" className="btn btn-primary" onClick={() => void activateLicense()}>
          {t('activateLicense')}
        </button>
        {licenseStatus ? <p className="hint" role="status">{licenseStatus}</p> : null}
      </section>

      <section className="card space-y-3">
        <h2 className="section-title">{t('procurementQuote')}</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm font-semibold">
            {t('currency')}
            <select className="select mt-1" value={currency} onChange={(e) => setCurrency(e.target.value as 'RWF' | 'USD')}>
              <option value="RWF">RWF</option>
              <option value="USD">USD</option>
            </select>
          </label>
          <label className="text-sm font-semibold">
            {t('paymentMethod')}
            <select className="select mt-1" value={payment} onChange={(e) => setPayment(e.target.value as any)}>
              <option value="mobile-money">{t('mobileMoney')}</option>
              <option value="bank-transfer">{t('bankTransfer')}</option>
            </select>
          </label>
          <label className="text-sm font-semibold">
            Seats / cohorts
            <input type="number" min={1} className="input mt-1" value={seats} onChange={(e) => setSeats(Math.max(1, Number(e.target.value) || 1))} />
          </label>
        </div>
        <p className="text-lg font-black">
          Total: {currency} {(currency === 'RWF' ? price.rwf : price.usd).toLocaleString()}
        </p>
        <button type="button" className="btn btn-primary" onClick={printInvoice}>
          {t('printInvoice')}
        </button>
      </section>
    </div>
  );
}