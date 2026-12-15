import React from 'react';
import { Navigate } from 'react-router';
import type { UserRole } from '../../types';
import { useAuth } from '../context/AuthContext';

export function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles?: UserRole[];
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-gray-500">
        Đang xác thực phiên đăng nhập...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const fallback = user.role === 'ADMIN' ? '/admin' : user.role === 'VENDOR' ? '/seller' : '/';
    return <Navigate to={fallback} replace />;
  }

  return <>{children}</>;
}
