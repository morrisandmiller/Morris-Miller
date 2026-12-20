import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { AccessDeniedPage } from "../pages/AccessDeniedPage";
import type { AdminSection } from "../types";

export function RequireAuth() {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
}

export function RequireAdmin() {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (user.mustChangePassword) {
    return <Navigate to="/change-password" state={{ from: location }} replace />;
  }

  if (user.role !== "admin" && user.role !== "staff") {
    return <AccessDeniedPage />;
  }

  return <Outlet />;
}

export function RequireSection({ section }: { section: AdminSection }) {
  const { user } = useAuth();
  if (!user || (user.role !== "admin" && !user.permissions.includes(section))) {
    return <AccessDeniedPage />;
  }
  return <Outlet />;
}

export function RequireMasterAdmin() {
  const { user } = useAuth();
  if (!user || user.role !== "admin") return <AccessDeniedPage />;
  return <Outlet />;
}
