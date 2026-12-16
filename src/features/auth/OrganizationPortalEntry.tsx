import { PortalCredentialForm } from './PortalCredentialForm';
import { PortalInitialSetupCard } from './PortalInitialSetupCard';

export function OrganizationPortalEntry() {
  return (
    <PortalCredentialForm
      portalId="organization"
      codeLabel="Verified organization code or identifier"
      codePlaceholder="Enter your organization code"
      identifierLabel="Member email"
      identifierType="email"
      identifierPlaceholder="Enter your member email"
      passwordLabel="Password"
      passwordPlaceholder="Enter your password"
      submitLabel="Sign in to Organization Portal"
      beforeFields={<PortalInitialSetupCard portalKey="organization" portalLabel="Organization" />}
    />
  );
}
