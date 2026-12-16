import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useApp } from '../../state/AppContext';
import { canRoleAccessRoute } from '../../lib/portals';
import { UnauthorizedPage } from '../../pages/UnauthorizedPage';

export function PortalRouteGuard({ children }: { children: ReactNode }) {
  const { sessionUser } = useApp();
  const location = useLocation();

  if (!sessionUser) {
    return <Navigate to="/" replace />;
  }

  if (!canRoleAccessRoute(sessionUser.role, location.pathname)) {
    return <UnauthorizedPage />;
  }

  return <>{children}</>;
}
