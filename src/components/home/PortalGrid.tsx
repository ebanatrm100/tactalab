import { PortalCard, type Portal } from './PortalCard';

export const PORTALS: Portal[] = [
  {
    key: 'school',
    title: 'SCHOOL',
    description: 'Teachers and Directors',
    action: 'Enter School Portal',
    href: '/login?portal=school',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6" aria-hidden="true">
        <path d="M3 21h18" />
        <path d="M5 21V8l7-5 7 5v13" />
        <path d="M9 21v-6h6v6" />
      </svg>
    ),
    iconBg: '#E6F5F1',
    iconInk: '#0D8278',
  },
  {
    key: 'student',
    title: 'STUDENT',
    description: 'Learner workspace',
    action: 'Enter Student Portal',
    href: '/login?portal=student',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6" aria-hidden="true">
        <path d="M12 14a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </svg>
    ),
    iconBg: '#E6F5F1',
    iconInk: '#0D8278',
  },
  {
    key: 'organization',
    title: 'EDUCATION ORGANIZATIONS',
    description: 'Authorized institutions and education partners',
    action: 'Enter Organization Portal',
    href: '/login?portal=organization',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6" aria-hidden="true">
        <rect x="3" y="7" width="18" height="13" rx="2" />
        <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
        <path d="M3 12h18" />
      </svg>
    ),
    iconBg: '#E6F5F1',
    iconInk: '#0D8278',
  },
  {
    key: 'tacta',
    title: 'TACTA',
    description: 'Authorized TACTALAB developers',
    action: 'Enter Developer Portal',
    href: '/login?portal=tacta',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6" aria-hidden="true">
        <polyline points="16 18 22 12 16 6" />
        <polyline points="8 6 2 12 8 18" />
      </svg>
    ),
    iconBg: '#E6F5F1',
    iconInk: '#0D8278',
  },
  {
    key: 'parent',
    title: 'PARENTS & CAREGIVERS',
    description: "Support your child's learning journey",
    action: 'Enter Family Portal',
    href: '/login?portal=parent',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6" aria-hidden="true">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
    iconBg: '#E6F5F1',
    iconInk: '#0D8278',
    fullWidth: true,
  },
];

interface PortalGridProps {
  portals?: Portal[];
}

export function PortalGrid({ portals = PORTALS }: PortalGridProps) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {portals.map((portal) => (
        <PortalCard key={portal.key} portal={portal} />
      ))}
    </div>
  );
}