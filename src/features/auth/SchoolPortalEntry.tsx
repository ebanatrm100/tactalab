import { useState } from 'react';
import { PortalCredentialForm } from './PortalCredentialForm';
import { InitialBootstrapCard } from './InitialBootstrapCard';
import { PortalInitialSetupCard } from './PortalInitialSetupCard';

type SchoolRoleChoice = 'teacher' | 'director';

const ROLE_OPTIONS: Array<{ value: SchoolRoleChoice; label: string; description: string }> = [
  {
    value: 'teacher',
    label: 'A. TEACHER',
    description: 'Plan lessons, track learners and use classroom accessibility tools.',
  },
  {
    value: 'director',
    label: 'B. DIRECTOR',
    description: 'Oversee the school, staff and accessibility reporting.',
  },
];

export function SchoolPortalEntry() {
  const [roleChoice, setRoleChoice] = useState<SchoolRoleChoice>('teacher');

  return (
    <PortalCredentialForm
      portalId="school"
      layout="split"
      asideContent={
        <div className="space-y-3">
          <p className="text-sm font-semibold" style={{ color: '#62D5BC' }}>
            School workspace
          </p>
          <p className="text-sm" style={{ color: '#E8F6FA' }}>
            Teachers use classroom tools and lesson accessibility. Directors manage staff, classes, and school reporting.
          </p>
        </div>
      }
      codeLabel="School code or registered school identifier"
      codePlaceholder="Enter your registered school code"
      identifierLabel="Individual email or username"
      identifierPlaceholder="Enter your email or username"
      passwordLabel="Password"
      passwordPlaceholder="Enter your password"
      submitLabel="Sign in to School Portal"
      beforeFields={
        <div className="mb-6 space-y-5">
          {roleChoice === 'director' ? <InitialBootstrapCard role="director" /> : null}
          {roleChoice === 'director' ? (
            <PortalInitialSetupCard portalKey="school_director" portalLabel="School Director" />
          ) : (
            <PortalInitialSetupCard portalKey="school_teacher" portalLabel="School Teacher" />
          )}
          <fieldset>
            <legend className="text-sm font-black" style={{ color: '#142E40' }}>
              Step 1: Select your role
            </legend>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {ROLE_OPTIONS.map((option) => {
                const inputId = `school-role-${option.value}`;
                const selected = roleChoice === option.value;
                return (
                  <label
                    key={option.value}
                    htmlFor={inputId}
                    className="flex cursor-pointer items-start gap-3 rounded-xl border p-4 focus-within:ring-4 focus-within:ring-[#E9B85B]"
                    style={{
                      borderColor: selected ? '#0D8278' : '#C8D8DA',
                      background: selected ? '#DCE8EA' : '#FFFFFF',
                      color: '#173344',
                    }}
                  >
                    <input
                      id={inputId}
                      type="radio"
                      name="school-role"
                      value={option.value}
                      checked={selected}
                      onChange={() => setRoleChoice(option.value)}
                      className="mt-1 h-5 w-5"
                      style={{ accentColor: '#0D8278' }}
                    />
                    <span>
                      <span className="block text-sm font-black" style={{ color: '#142E40' }}>
                        {option.label}
                      </span>
                      <span className="mt-1 block text-sm" style={{ color: '#425B69' }}>
                        {option.description}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div>
            <h2 className="text-sm font-black" style={{ color: '#142E40' }}>
              Step 2: Enter your school details
            </h2>
            <p className="mt-1 text-sm" style={{ color: '#425B69' }}>
              Use your own account. Contact your school administrator if you do not know your school
              code.
            </p>
          </div>
        </div>
      }
    />
  );
}
