import { PortalCredentialForm } from './PortalCredentialForm';
import { PortalInitialSetupCard } from './PortalInitialSetupCard';

export function StudentPortalEntry() {
  return (
    <PortalCredentialForm
      portalId="student"
      layout="split"
      asideContent={
        <div className="space-y-3">
          <p className="text-sm font-semibold" style={{ color: '#62D5BC' }}>
            Student workspace
          </p>
          <p className="text-sm" style={{ color: '#E8F6FA' }}>
            Open your lessons, quizzes, progress, and accessibility tools in one place.
          </p>
        </div>
      }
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
