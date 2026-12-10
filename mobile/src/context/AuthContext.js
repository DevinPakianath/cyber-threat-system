import React, { createContext, useState, useEffect, useCallback } from 'react';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import API, { setAuthToken, clearAuthToken } from '../api/client';

export const AuthContext = createContext();

// Helper to decode Base64 URL for JWT without browser atob
function decodeJwt(token) {
  try {
    const base64Url = token.split('.')[1];
    if (!base64Url) return null;
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
}

// Fallback base64 decoding if global atob is not present
if (typeof atob === 'undefined') {
  global.atob = function (input) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
    let str = String(input).replace(/=+$/, '');
    if (str.length % 4 === 1) {
      throw new Error("'atob' failed: The string to be decoded is not correctly encoded.");
    }
    let output = '';
    for (
      let bc = 0, bs, buffer, idx = 0;
      (buffer = str.charAt(idx++));
      ~buffer && ((bs = bc % 4 ? bs * 64 + buffer : buffer), bc++ % 4)
        ? (output += String.fromCharCode(255 & (bs >> ((-2 * bc) & 6))))
        : 0
    ) {
      buffer = chars.indexOf(buffer);
    }
    return output;
  };
}

export function AuthProvider({ children }) {
  const [userToken, setUserToken] = useState(null);
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const logout = useCallback(async () => {
    // 1. Immediately clear in-memory token so subsequent Axios calls don't use old credentials
    clearAuthToken();

    // 2. Clear React state immediately for responsive UI transition
    setUserToken(null);
    setUser(null);

    // 3. Clear persistent storage asynchronously in the background
    try {
      await SecureStore.deleteItemAsync('userToken');
      await AsyncStorage.removeItem('userData');
    } catch (e) {
      console.warn('Error during logout clearance', e);
    }
  }, []);

  // Restore session on app launch
  const restoreSession = useCallback(async () => {
    try {
      const storedToken = await SecureStore.getItemAsync('userToken');
      const storedUserJson = await AsyncStorage.getItem('userData');

      if (storedToken) {
        const decoded = decodeJwt(storedToken);
        if (decoded && decoded.exp && decoded.exp * 1000 < Date.now()) {
          // Token has expired
          await logout();
        } else {
          setAuthToken(storedToken);
          setUserToken(storedToken);
          if (storedUserJson) {
            const parsed = JSON.parse(storedUserJson);
            parsed.role = parsed.role || decoded?.role || 'employee';
            setUser(parsed);
          } else if (decoded) {
            setUser({
              username: decoded.username || 'User',
              email: decoded.email || '',
              role: decoded.role || 'employee',
            });
          }
        }
      }
    } catch (e) {
      console.warn('Failed to restore session', e);
    } finally {
      setIsLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  const login = async (email, password) => {
    const res = await API.post('/auth/login', { email, password });
    const { token, username, email: resEmail, role = 'employee' } = res.data;

    // 1. Immediately update in-memory auth token for fast Axios dispatch
    setAuthToken(token);

    // 2. Persist credentials to disk asynchronously
    await SecureStore.setItemAsync('userToken', token);
    const userData = { username, email: resEmail, role: role || 'employee' };
    await AsyncStorage.setItem('userData', JSON.stringify(userData));

    // 3. Update React state
    setUserToken(token);
    setUser(userData);
    return res.data;
  };


  const register = async (username, email, password) => {
    const res = await API.post('/auth/register', { username, email, password });
    return res.data;
  };

  const changePassword = async (currentPassword, newPassword) => {
    const res = await API.put('/auth/password', { currentPassword, newPassword });
    return res.data;
  };

  return (
    <AuthContext.Provider
      value={{
        userToken,
        user,
        isLoading,
        login,
        register,
        logout,
        changePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
