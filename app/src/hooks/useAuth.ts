import { useVerifiedUser } from './useVerifiedUser';
import { useAuthStore } from '../store';

export const useAuth = () => {
  const {
    user,
    isAuthenticated,
    isLoading,
    error,
    login,
    register,
    logout,
    fetchUser,
    updateProfile,
    changePassword,
    clearError
  } = useAuthStore();

  const identity = useVerifiedUser();
  const verified = !identity.isLoading && identity.userId === user?.id;


  return {
    user: verified ? user : null,
    isAuthenticated: verified && isAuthenticated,
    isLoading: identity.isLoading || isLoading,
    verificationError: identity.error,
    retryVerification: identity.retry,
    error,
    login,
    register,
    logout,
    fetchUser,
    updateProfile,
    changePassword,
    clearError,
    isAdmin: verified && isAuthenticated && user?.role === 'admin'
  };
};
