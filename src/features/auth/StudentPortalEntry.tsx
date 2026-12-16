import { PortalCredentialForm } from './PortalCredentialForm';
import { PortalInitialSetupCard } from './PortalInitialSetupCard';

export function StudentPortalEntry() {
  return (
    <PortalCredentialForm
      portalId="student"
      codeLabel="School code or registered school identifier"
      codePlaceholder="Enter your school code"
      identifierLabel="Student account ID or email"
      identifierType="text"
      identifierPlaceholder="Enter your student ID or email"
      passwordLabel="Personal password or PIN"
      passwordPlaceholder="Enter your password or PIN"
      submitLabel="Sign in to Student Portal"
      beforeFields={<PortalInitialSetupCard portalKey="student" portalLabel="Student" />}
    />
  );
}
