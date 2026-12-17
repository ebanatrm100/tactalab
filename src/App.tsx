import type { ReactNode } from 'react';
import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Shell } from './components/Shell';
import { Dashboard } from './pages/Dashboard';
import { Login } from './pages/Login';
import { AccountActivationPage } from './pages/AccountActivationPage';
import { TactaActivationPage } from './pages/TactaActivationPage';
import { AccountRecoveryPage } from './pages/AccountRecoveryPage';
import { ProgressPage } from './pages/Progress';
import { Settings } from './pages/Settings';
import HomePage from './pages/HomePage';
import { UnauthorizedPage } from './pages/UnauthorizedPage';
import { PortalRouteGuard } from './features/auth/PortalRouteGuard';
import { SchoolAdministrationPage } from './features/portals/school/SchoolAdministrationPage';
import { TeacherClassWorkspace } from './features/portals/school/TeacherClassWorkspace';
import { StudentWorkspaceSection } from './features/portals/student/StudentWorkspaceSection';
import { ParentWorkspacePage } from './features/portals/parent/ParentWorkspacePage';
import { OrganizationWorkspacePage } from './features/portals/organizations/OrganizationWorkspacePage';
import { TactaWorkspacePage } from './features/portals/tacta/TactaWorkspacePage';
import { SchoolPortalEntry } from './features/auth/SchoolPortalEntry';
import { StudentPortalEntry } from './features/auth/StudentPortalEntry';
import { OrganizationPortalEntry } from './features/auth/OrganizationPortalEntry';
import { TactaPortalEntry } from './features/auth/TactaPortalEntry';
import { ParentPortalEntry } from './features/auth/ParentPortalEntry';
import { useApp } from './state/AppContext';

const Studio = lazy(() => import('./pages/Studio').then((m) => ({ default: m.Studio })));
const LessonReader = lazy(() => import('./pages/LessonReader').then((m) => ({ default: m.LessonReader })));
const Lessons = lazy(() => import('./pages/Lessons').then((m) => ({ default: m.Lessons })));
const Students = lazy(() => import('./pages/Students').then((m) => ({ default: m.Students })));
const Exams = lazy(() => import('./pages/Exams').then((m) => ({ default: m.Exams })));
const LanguagePacks = lazy(() => import('./pages/LanguagePacks').then((m) => ({ default: m.LanguagePacks })));
const Licensing = lazy(() => import('./pages/Licensing').then((m) => ({ default: m.Licensing })));
const Screening = lazy(() => import('./pages/Screening').then((m) => ({ default: m.Screening })));
const Cpd = lazy(() => import('./pages/Cpd').then((m) => ({ default: m.Cpd })));
const Audit = lazy(() => import('./pages/Audit').then((m) => ({ default: m.Audit })));
const Toolkit = lazy(() => import('./pages/Toolkit').then((m) => ({ default: m.Toolkit })));
const Devices = lazy(() => import('./pages/Devices').then((m) => ({ default: m.Devices })));
const Impact = lazy(() => import('./pages/Impact').then((m) => ({ default: m.Impact })));

function Booting() {
  return (
    <div className="grid min-h-screen place-items-center px-4">
      <div className="card max-w-md text-center">
        <p className="text-2xl font-black">TACTALAB</p>
        <p className="mt-2" role="status">
          Loading your offline classroom…
        </p>
        <div
          className="mx-auto mt-4 h-2 w-40 overflow-hidden rounded-full"
          style={{ background: 'var(--bg-soft)' }}
          aria-hidden="true"
        >
          <div
            className="h-full w-1/2 animate-pulse rounded-full"
            style={{ background: 'var(--accent)' }}
          />
        </div>
      </div>
    </div>
  );
}

function BootProblem({ message }: { message: string }) {
  return (
    <div className="grid min-h-screen place-items-center px-4">
      <div className="card max-w-xl">
        <h1 className="text-xl font-black">TACTALAB needs a secure connection</h1>
        <p className="mt-3" role="alert">
          {message}
        </p>
        <p className="hint mt-3">
          Student disability profiles are encrypted with the Web Crypto API, which browsers only allow on
          HTTPS or localhost. Run <code>npm run dev</code> and open <code>http://localhost:5173</code>, or
          deploy the built app over HTTPS.
        </p>
      </div>
    </div>
  );
}

function PublicRoute({ children }: { children: ReactNode }) {
  const { ready, bootError } = useApp();
  if (!ready) return <Booting />;
  if (bootError) return <BootProblem message={bootError} />;
  return <>{children}</>;
}

function Protected({ children }: { children: ReactNode }) {
  const { ready, bootError, sessionUser } = useApp();
  if (!ready) return <Booting />;
  if (bootError) return <BootProblem message={bootError} />;
  if (!sessionUser) return <Login />;
  return <>{children}</>;
}

function Guarded({ children }: { children: ReactNode }) {
  return (
    <PortalRouteGuard>
      <Suspense fallback={<div role="status" className="p-6 text-center">Loading workspace…</div>}>
        {children}
      </Suspense>
    </PortalRouteGuard>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<PublicRoute><HomePage /></PublicRoute>} />
      <Route path="/login" element={<Login />} />
      <Route path="/activate" element={<AccountActivationPage />} />
      <Route path="/recovery" element={<AccountRecoveryPage />} />
      <Route path="/portal/school" element={<PublicRoute><SchoolPortalEntry /></PublicRoute>} />
      <Route path="/portal/student" element={<PublicRoute><StudentPortalEntry /></PublicRoute>} />
      <Route path="/portal/organization" element={<PublicRoute><OrganizationPortalEntry /></PublicRoute>} />
      <Route path="/portal/tacta" element={<PublicRoute><TactaPortalEntry /></PublicRoute>} />
      <Route path="/portal/tacta/activate" element={<PublicRoute><TactaActivationPage /></PublicRoute>} />
      <Route path="/portal/parent" element={<PublicRoute><ParentPortalEntry /></PublicRoute>} />
      <Route path="/portal/:portalId" element={<PublicRoute><Login /></PublicRoute>} />
      <Route
        element={
          <Protected>
            <Shell />
          </Protected>
        }
      >
        <Route path="/" element={<Guarded><Dashboard /></Guarded>} />
        <Route path="/dashboard" element={<Guarded><Dashboard /></Guarded>} />
        <Route path="/lessons" element={<Guarded><Lessons /></Guarded>} />
        <Route path="/lesson/:lessonId" element={<Guarded><LessonReader /></Guarded>} />
        <Route path="/studio" element={<Guarded><Studio /></Guarded>} />
        <Route path="/students" element={<Guarded><Students /></Guarded>} />
        <Route path="/progress" element={<Guarded><ProgressPage /></Guarded>} />
        <Route path="/settings" element={<Guarded><Settings /></Guarded>} />
        <Route path="/exams" element={<Guarded><Exams /></Guarded>} />
        <Route path="/language-packs" element={<Guarded><LanguagePacks /></Guarded>} />
        <Route path="/licensing" element={<Guarded><Licensing /></Guarded>} />
        <Route path="/screening" element={<Guarded><Screening /></Guarded>} />
        <Route path="/cpd" element={<Guarded><Cpd /></Guarded>} />
        <Route path="/audit" element={<Guarded><Audit /></Guarded>} />
        <Route path="/toolkit" element={<Guarded><Toolkit /></Guarded>} />
        <Route path="/devices" element={<Guarded><Devices /></Guarded>} />
        <Route path="/impact" element={<Guarded><Impact /></Guarded>} />
        <Route path="/unauthorized" element={<Guarded><UnauthorizedPage /></Guarded>} />
        <Route path="/portal/school/admin" element={<Guarded><SchoolAdministrationPage /></Guarded>} />
        <Route path="/portal/school/classes" element={<Guarded><TeacherClassWorkspace /></Guarded>} />
        <Route path="/portal/student/workspace" element={<Guarded><StudentWorkspaceSection /></Guarded>} />
        <Route path="/portal/parent/workspace" element={<Guarded><ParentWorkspacePage /></Guarded>} />
        <Route path="/portal/organization/workspace" element={<Guarded><OrganizationWorkspacePage /></Guarded>} />
        <Route path="/portal/tacta/workspace" element={<Guarded><TactaWorkspacePage /></Guarded>} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

function NotFound() {
  return (
    <div className="card mx-auto max-w-lg text-center">
      <p className="text-5xl" aria-hidden="true">
        🧭
      </p>
      <h1 className="mt-3 text-2xl font-black">Page not found</h1>
      <p className="hint mt-2">The page you asked for does not exist on this device.</p>
      <a className="btn btn-primary mt-4" href="/">
        Go to dashboard
      </a>
    </div>
  );
}
