import { PortalCredentialForm } from './PortalCredentialForm';
import { PortalInitialSetupCard } from './PortalInitialSetupCard';

export function OrganizationPortalEntry() {
  return (
    <PortalCredentialForm
      portalId="organization"
      layout="split"
      asideContent={
        <div className="space-y-3">
          <p className="text-sm font-semibold" style={{ color: '#62D5BC' }}>
            Institutional access
          </p>
          <p className="text-sm" style={{ color: '#E8F6FA' }}>
            Review approved programmes and de-identified inclusion reports for linked schools.
          </p>
        </div>
      }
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
