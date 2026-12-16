import { PortalCredentialForm } from './PortalCredentialForm';
import { PortalInitialSetupCard } from './PortalInitialSetupCard';

export function ParentPortalEntry() {
  return (
    <PortalCredentialForm
      portalId="parent"
      identifierLabel="Email or phone number"
      identifierType="text"
      identifierAutoComplete="username"
      identifierPlaceholder="Enter your email or phone number"
      passwordLabel="Password"
      passwordPlaceholder="Enter your password"
      submitLabel="Sign in to Family Portal"
      beforeFields={<PortalInitialSetupCard portalKey="parent" portalLabel="Parent" />}
      notice={
        <p className="rounded-xl border px-4 py-3" style={{ borderColor: '#D9E3E6', background: '#F3F7F7', color: '#203746' }}>
          <strong>Privacy notice:</strong> Family access is restricted to school-verified linked
          children. You can only view progress for children linked to your account.
        </p>
      }
    />
  );
}
