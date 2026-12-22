import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { authService } from '../services/authService';
import { isTokenExpired } from '../utils/jwtUtils';
import { isPublicPage } from '../utils/publicPaths';
import { User } from '../types';

interface AuthContextType {
  user: User | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  /** Actualiza el usuario en memoria y, si viene token, lo reemplaza (por ejemplo al cambiar el email). */
  updateCurrentUser: (partial: Partial<User>, token?: string | null) => void;
  isLoading: boolean;
  hasPermission: (permission: string) => boolean;
  /** true para el rol ADMIN (superadmin, ve y administra todos los clubes) */
  isSuperAdmin: boolean;
  /** false para el rol USER: puede crear/editar players, torneos, torneos administrativos, campo, tees y hoyos, pero no eliminarlos */
  canDelete: boolean;
  /** true para superadmin y ADMIN_CLUB: pueden ver Cuentas y editar los links de planillas */
  canManageAccounts: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const token = localStorage.getItem('token');
    const currentUser = authService.getCurrentUser();

    // Si no hay token o está expirado, limpiar sesión
    // Solo redirigir al login si NO es una página pública
    if (!token || isTokenExpired(token)) {
      authService.logout();
      setIsLoading(false);
      if (!isPublicPage() && window.location.pathname !== '/login') {
        navigate('/login');
      }
      return;
    }

    if (currentUser) {
      if (!currentUser.permissions) {
        authService.logout();
        setIsLoading(false);
        navigate('/login');
        return;
      }
      setUser(currentUser);
      if (window.location.pathname === '/login') {
        navigate('/dashboard');
      }
    }
    setIsLoading(false);
  }, [navigate]);

  const login = async (username: string, password: string) => {
    try {
      const response = await authService.login(username, password);
      const userData: User = {
        email: response.email,
        role: response.role,
        permissions: response.permissions,
        courseId: response.courseId,
        courseName: response.courseName,
      };
      
      localStorage.setItem('token', response.token);
      localStorage.setItem('user', JSON.stringify(userData));
      
      setUser(userData);
      navigate('/dashboard');
    } catch (error) {
      throw error;
    }
  };

  const logout = () => {
    authService.logout();
    setUser(null);
    navigate('/login');
  };

  const updateCurrentUser = (partial: Partial<User>, token?: string | null) => {
    const base = user ?? authService.getCurrentUser();
    if (!base) return;
    const next = { ...base, ...partial };
    localStorage.setItem('user', JSON.stringify(next));
    if (token) {
      localStorage.setItem('token', token);
    }
    setUser(next);
  };

  const hasPermission = (permission: string): boolean => {
    if (!user || !user.permissions) return false;
    return user.permissions.includes('TOTAL') || user.permissions.includes(permission);
  };

  const isSuperAdmin = user?.role === 'ADMIN';
  const canDelete = user?.role !== 'USER';
  const canManageAccounts = user?.role === 'ADMIN' || user?.role === 'ADMIN_CLUB';

  return (
    <AuthContext.Provider value={{ user, login, logout, updateCurrentUser, isLoading, hasPermission, isSuperAdmin, canDelete, canManageAccounts }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
