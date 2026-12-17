import { PortalCredentialForm } from './PortalCredentialForm';
import { PortalInitialSetupCard } from './PortalInitialSetupCard';

export function ParentPortalEntry() {
  return (
    <PortalCredentialForm
      portalId="parent"
      layout="split"
      asideContent={
        <div className="space-y-3">
          <p className="text-sm font-semibold" style={{ color: '#E9B85B' }}>
            Family access
          </p>
          <p className="text-sm" style={{ color: '#E8F6FA' }}>
            Follow your verified child's learning journey and home accessibility tools.
          </p>
        </div>
      }
      identifierLabel="Email or phone number"
      identifierType="text"
      identifierAutoComplete="username"
      identifierPlaceholder="Enter your email or phone number"
      passwordLabel="Password"
      passwordPlaceholder="Enter your password"
      submitLabel="Sign in to Family Portal"
      beforeFields={<PortalInitialSetupCard portalKey="parent" portalLabel="Parent" />}
      notice={
        <p className="rounded-xl border px-4 py-3" style={{ borderColor: '#C8D8DA', background: '#DCE8EA', color: '#173344' }}>
          <strong>Privacy notice:</strong> Family access is restricted to school-verified linked
          children. You can only view progress for children linked to your account.
        </p>
      }
    />
  );
}
