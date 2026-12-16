import { Link, useNavigate } from 'react-router-dom';
import { useApp, useT } from '../state/AppContext';

export function UnauthorizedPage() {
  const { logout } = useApp();
  const t = useT();
  const navigate = useNavigate();

  const handleSignOut = () => {
    logout();
    navigate('/', { replace: true });
  };

  return (
    <section
      aria-labelledby="unauthorized-title"
      style={{
        background: '#F3F7F7',
        color: '#142E40',
        border: '1px solid #D9E3E6',
        borderRadius: '1rem',
        padding: '2rem',
        maxWidth: '40rem',
        margin: '0 auto',
      }}
    >
      <div
        style={{
          background: '#FFFFFF',
          border: '1px solid #D9E3E6',
          borderRadius: '0.875rem',
          padding: '1.5rem',
        }}
      >
        <p aria-hidden="true" style={{ fontSize: '2.5rem', lineHeight: 1 }}>
          🔒
        </p>
        <h1
          id="unauthorized-title"
          style={{ fontSize: '1.5rem', fontWeight: 900, marginTop: '0.75rem', color: '#142E40' }}
        >
          Access denied
        </h1>
        <p role="alert" style={{ marginTop: '0.75rem', color: '#203746', lineHeight: 1.6 }}>
          Your current account does not have permission to view this page. Go back to your
          workspace, or sign out to use a different account.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginTop: '1.5rem' }}>
          <Link
            to="/dashboard"
            className="btn btn-primary"
            style={{
              background: '#0D8278',
              color: '#FFFFFF',
              borderRadius: '0.625rem',
              padding: '0.65rem 1rem',
              fontWeight: 700,
              textDecoration: 'none',
            }}
          >
            {t('goHome')}
          </Link>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleSignOut}
            style={{
              background: '#FFFFFF',
              color: '#142E40',
              border: '1px solid #203746',
              borderRadius: '0.625rem',
              padding: '0.65rem 1rem',
              fontWeight: 700,
            }}
          >
            {t('signOut')}
          </button>
        </div>
      </div>
    </section>
  );
}
