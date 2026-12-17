import { Link } from 'react-router-dom';
import { PortalCredentialForm } from './PortalCredentialForm';

export function TactaPortalEntry() {
  const asideContent = (
    <>
      <span
        className="mt-3 inline-flex items-center rounded-full px-3 py-1 text-xs font-black tracking-[0.14em]"
        style={{ background: '#62D5BC', color: '#142E40' }}
      >
        TACTA DEVELOPER WORKSPACE
      </span>
      <p className="mt-4 text-sm sm:text-base" style={{ color: '#E8F6FA' }}>
        TACTA maintains TACTALAB&apos;s offline-first classroom engine, accessibility systems, and
        multi-school infrastructure. Sign in with your individual developer credentials.
      </p>
      <svg
        aria-hidden="true"
        viewBox="0 0 200 120"
        className="mt-6 h-24 w-full"
        fill="none"
        stroke="#62D5BC"
        strokeWidth="1.5"
      >
        {[20, 40, 60, 80, 100, 120, 140, 160, 180].map((x) =>
          [30, 60, 90].map((y) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="2.5" fill="#62D5BC" stroke="none" />
          )),
        )}
        <path d="M20 30 L60 60 L100 30 L140 90 L180 60" strokeOpacity="0.6" />
        <path d="M40 90 L80 60 L120 90 L160 30" strokeOpacity="0.4" />
      </svg>
      <p
        className="mt-6 rounded-xl border px-4 py-3 text-sm"
        style={{ borderColor: '#2A5A6E', background: '#0F3F52', color: '#E8F6FA' }}
      >
        Authorized TACTALAB developers only. Individual credentials are required and server-audited.
      </p>
    </>
  );

  return (
    <PortalCredentialForm
      portalId="tacta"
      layout="split"
      maxWidth="6xl"
      asideContent={asideContent}
      identifierLabel="Email or registered developer identifier"
      identifierType="text"
      identifierAutoComplete="username"
      identifierPlaceholder="Enter your email or developer identifier"
      passwordLabel="Password"
      passwordPlaceholder="Enter your password"
      submitLabel="Sign in to TACTA"
      afterFields={
        <div className="text-sm">
          <Link
            to="/portal/tacta/activate"
            className="font-bold underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0D8278]"
            style={{ color: '#0D8278' }}
          >
            First-time developer activation →
          </Link>
        </div>
      }
      notice={
        <p className="rounded-xl border px-4 py-3" style={{ borderColor: '#C8D8DA', background: '#DCE8EA', color: '#173344' }}>
          Authorized TACTALAB developers only. Never share your developer credentials.
        </p>
      }
    />
  );
}
