import { PortalCredentialForm } from './PortalCredentialForm';
import { InitialBootstrapCard } from './InitialBootstrapCard';
import { PortalInitialSetupCard } from './PortalInitialSetupCard';

export function TactaPortalEntry() {
  return (
    <PortalCredentialForm
      portalId="tacta"
      identifierLabel="Developer email or username"
      identifierType="text"
      identifierAutoComplete="username"
      identifierPlaceholder="Enter your developer email or username"
      passwordLabel="Password"
      passwordPlaceholder="Enter your password"
      submitLabel="Sign in to TACTA"
      beforeFields={
        <>
          <InitialBootstrapCard role="developer" />
          <PortalInitialSetupCard portalKey="tacta" portalLabel="TACTA" />
        </>
      }
      notice={
        <p className="rounded-xl border px-4 py-3" style={{ borderColor: '#D9E3E6', background: '#F3F7F7', color: '#203746' }}>
          Authorized TACTALAB developers only. Never share your developer credentials.
        </p>
      }
    />
  );
}
