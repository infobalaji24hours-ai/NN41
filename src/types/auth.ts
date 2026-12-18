export interface UserProfile {
  id: string;
  name: string;
  mobile: string;
  createdAt: string;
  lastLoginAt: string;
  isBlocked: boolean;
  blockReason?: string;
  totalLogins: number;
  notes?: string;
  designsCount?: number;
  customersCount?: number;
}

export interface UserSession {
  id: string;
  name: string;
  mobile: string;
  role: 'user' | 'admin';
  isAdmin: boolean;
  isBlocked?: boolean;
  token?: string;
}

export interface UserCloudData {
  mobile: string;
  customers?: any[];
  customerDesigns?: Record<string, any[]>;
  savedProjects?: any[];
  currentCADProject?: any;
  erpProjects?: any[];
  inventory?: any[];
  pricingConfig?: any;
  updatedAt: string;
}

export interface AdminSystemStatus {
  masterLock: boolean;
  totalUsers: number;
  activeUsers: number;
  blockedUsers: number;
  users: UserProfile[];
}
