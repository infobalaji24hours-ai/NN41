import { UserSession, UserProfile, AdminSystemStatus, UserCloudData } from '../types/auth';

const SESSION_KEY = 'upvc_auth_session_v1';
const ADMIN_SECRET_KEY = 'upvc_admin_secret_v1';

export const authService = {
  /**
   * Get currently logged in user session from storage
   */
  getCurrentUser(): UserSession | null {
    if (typeof window === 'undefined') return null;
    try {
      const saved = localStorage.getItem(SESSION_KEY);
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return null;
  },

  /**
   * Save session
   */
  saveSession(session: UserSession | null) {
    if (typeof window === 'undefined') return;
    if (session) {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(ADMIN_SECRET_KEY);
    }
  },

  /**
   * Register a new user
   */
  async register(name: string, mobile: string, password: string): Promise<{ success: boolean; user?: UserSession; error?: string }> {
    try {
      const resp = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, mobile, password }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.success) {
        return { success: false, error: data.error || 'रजिस्ट्रेशन विफल रहा' };
      }
      this.saveSession(data.user);
      return { success: true, user: data.user };
    } catch (err: any) {
      return { success: false, error: 'सर्वर से संपर्क नहीं हो पाया: ' + (err.message || String(err)) };
    }
  },

  /**
   * Login existing user
   */
  async login(mobile: string, password: string): Promise<{ success: boolean; user?: UserSession; error?: string; isBlocked?: boolean }> {
    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile, password }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.success) {
        return {
          success: false,
          error: data.error || 'लॉगिन विफल रहा',
          isBlocked: data.isBlocked || resp.status === 403,
        };
      }
      this.saveSession(data.user);
      return { success: true, user: data.user };
    } catch (err: any) {
      return { success: false, error: 'सर्वर से संपर्क नहीं हो पाया: ' + (err.message || String(err)) };
    }
  },

  /**
   * Admin Login with password 9899
   */
  async adminLogin(password: string): Promise<{ success: boolean; user?: UserSession; error?: string }> {
    try {
      const resp = await fetch('/api/auth/admin-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.success) {
        return { success: false, error: data.error || 'गलत एडमिन पासवर्ड! कृपया सही गोपनीय पासवर्ड दर्ज करें।' };
      }
      this.saveSession(data.user);
      localStorage.setItem(ADMIN_SECRET_KEY, password);
      return { success: true, user: data.user };
    } catch (err: any) {
      return { success: false, error: 'सर्वर से संपर्क नहीं हो पाया: ' + (err.message || String(err)) };
    }
  },

  /**
   * Logout
   */
  logout() {
    this.saveSession(null);
  },

  /**
   * Check if current user is blocked on server
   */
  async checkStatus(mobile: string): Promise<{ isBlocked: boolean; masterLock: boolean; reason?: string }> {
    try {
      const resp = await fetch(`/api/auth/status?mobile=${encodeURIComponent(mobile)}`);
      if (!resp.ok) return { isBlocked: false, masterLock: false };
      return await resp.json();
    } catch (e) {
      return { isBlocked: false, masterLock: false };
    }
  },

  /**
   * Save user's data to cloud for cross-device sync
   */
  async syncUserDataToCloud(mobile: string, payload: Partial<UserCloudData>): Promise<boolean> {
    if (!mobile) return false;
    try {
      const resp = await fetch(`/api/user-data/${encodeURIComponent(mobile)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return resp.ok;
    } catch (e) {
      console.warn('Could not sync user data to cloud:', e);
      return false;
    }
  },

  /**
   * Load user's data from cloud
   */
  async loadUserDataFromCloud(mobile: string): Promise<UserCloudData | null> {
    if (!mobile) return null;
    try {
      const resp = await fetch(`/api/user-data/${encodeURIComponent(mobile)}`);
      if (!resp.ok) return null;
      const json = await resp.json();
      return json?.data || null;
    } catch (e) {
      console.warn('Could not load user data from cloud:', e);
      return null;
    }
  },

  // ==========================================
  // ADMIN API CALLS ("jise me chahu to kisi ka na chalne du")
  // ==========================================
  getAdminSecret(): string {
    return localStorage.getItem(ADMIN_SECRET_KEY) || '9899';
  },

  async getAdminUsers(secret?: string): Promise<{ success: boolean; data?: AdminSystemStatus; error?: string }> {
    const s = secret || this.getAdminSecret();
    try {
      const resp = await fetch('/api/admin/users', {
        headers: { 'x-admin-secret': s },
      });
      const data = await resp.json();
      if (!resp.ok || !data.success) {
        return { success: false, error: data.error || 'Failed to fetch admin users' };
      }
      return { success: true, data: data.data };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error' };
    }
  },

  async toggleUserBlock(targetMobile: string, block: boolean, reason?: string, secret?: string): Promise<{ success: boolean; error?: string }> {
    const s = secret || this.getAdminSecret();
    try {
      const resp = await fetch('/api/admin/toggle-block', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-secret': s,
        },
        body: JSON.stringify({ mobile: targetMobile, block, reason }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.success) {
        return { success: false, error: data.error || 'Failed to toggle block' };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error' };
    }
  },

  async toggleMasterLock(masterLock: boolean, secret?: string): Promise<{ success: boolean; masterLock?: boolean; error?: string }> {
    const s = secret || this.getAdminSecret();
    try {
      const resp = await fetch('/api/admin/toggle-master-lock', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-secret': s,
        },
        body: JSON.stringify({ masterLock }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.success) {
        return { success: false, error: data.error || 'Failed to toggle master lock' };
      }
      return { success: true, masterLock: data.masterLock };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error' };
    }
  },

  async resetUserPassword(targetMobile: string, newPassword: string, secret?: string): Promise<{ success: boolean; error?: string }> {
    const s = secret || this.getAdminSecret();
    try {
      const resp = await fetch('/api/admin/reset-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-secret': s,
        },
        body: JSON.stringify({ mobile: targetMobile, newPassword }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.success) {
        return { success: false, error: data.error || 'Failed to reset password' };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error' };
    }
  },

  async deleteUser(targetMobile: string, secret?: string): Promise<{ success: boolean; error?: string }> {
    const s = secret || this.getAdminSecret();
    try {
      const resp = await fetch(`/api/admin/users/${encodeURIComponent(targetMobile)}`, {
        method: 'DELETE',
        headers: { 'x-admin-secret': s },
      });
      const data = await resp.json();
      if (!resp.ok || !data.success) {
        return { success: false, error: data.error || 'Failed to delete user' };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error' };
    }
  },
};
