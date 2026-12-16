import type { ReactNode } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Shell } from './components/Shell';
import { Dashboard } from './pages/Dashboard';
import { Exams } from './pages/Exams';
import { Licensing } from './pages/Licensing';
import { Screening } from './pages/Screening';
import { Cpd } from './pages/Cpd';
import { Audit } from './pages/Audit';
import { Toolkit } from './pages/Toolkit';
import { Devices } from './pages/Devices';
import { Impact } from './pages/Impact';
import { LanguagePacks } from './pages/LanguagePacks';
import { LessonReader } from './pages/LessonReader';
import { Lessons } from './pages/Lessons';
import { Login } from './pages/Login';
import { ProgressPage } from './pages/Progress';
import { Settings } from './pages/Settings';
import { Students } from './pages/Students';
import { Studio } from './pages/Studio';
import HomePage from './pages/HomePage';
import { useApp } from './state/AppContext';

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

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<PublicRoute><HomePage /></PublicRoute>} />
      <Route path="/login" element={<Login />} />
      <Route
        element={
          <Protected>
            <Shell />
          </Protected>
        }
      >
        <Route path="/" element={<Dashboard />} />
        <Route path="/lessons" element={<Lessons />} />
        <Route path="/lesson/:lessonId" element={<LessonReader />} />
        <Route path="/studio" element={<Studio />} />
        <Route path="/students" element={<Students />} />
        <Route path="/progress" element={<ProgressPage />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/exams" element={<Exams />} />
        <Route path="/language-packs" element={<LanguagePacks />} />
        <Route path="/licensing" element={<Licensing />} />
        <Route path="/screening" element={<Screening />} />
        <Route path="/cpd" element={<Cpd />} />
        <Route path="/audit" element={<Audit />} />
        <Route path="/toolkit" element={<Toolkit />} />
        <Route path="/devices" element={<Devices />} />
        <Route path="/impact" element={<Impact />} />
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