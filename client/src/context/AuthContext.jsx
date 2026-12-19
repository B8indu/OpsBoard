import { createContext, useCallback, useEffect, useState } from 'react';
import { TOKEN_STORAGE_KEY, setUnauthorizedHandler } from '../services/api';
import { fetchCurrentUser, loginUser, registerUser } from '../services/authService';

export const AuthContext = createContext(null);

// Provides authentication state (user, token, loading) and auth actions to the app.
export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)));

  // Clears the saved JWT and resets authenticated user state.
  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }, []);

  // Registers the logout callback with Axios so 401 responses clear expired sessions.
  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  // Verifies any existing token on initial app load to restore the user's session.
  useEffect(() => {
    let isActive = true;

    const loadSession = async () => {
      const savedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
      if (!savedToken) {
        if (isActive) {
          setLoading(false);
        }
        return;
      }

      try {
        const currentUser = await fetchCurrentUser();
        if (isActive) {
          setUser(currentUser);
          setToken(savedToken);
        }
      } catch {
        if (isActive) {
          localStorage.removeItem(TOKEN_STORAGE_KEY);
          setToken(null);
          setUser(null);
        }
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    };

    loadSession();

    return () => {
      isActive = false;
    };
  }, []);

  // Persists the JWT and updates user state after login or registration.
  const saveSession = useCallback((authData) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, authData.token);
    setToken(authData.token);
    setUser(authData.user);
  }, []);

  // Logs in a user and saves their session.
  const login = useCallback(
    async (credentials) => {
      const authData = await loginUser(credentials);
      saveSession(authData);
      return authData.user;
    },
    [saveSession]
  );

  // Registers a new user and saves their session.
  const register = useCallback(
    async (details) => {
      const authData = await registerUser(details);
      saveSession(authData);
      return authData.user;
    },
    [saveSession]
  );

  const value = {
    user,
    token,
    loading,
    isAuthenticated: Boolean(token && user),
    login,
    register,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
