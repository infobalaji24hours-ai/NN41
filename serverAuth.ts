import fs from 'fs';
import path from 'path';

export interface StoredUser {
  id: string;
  name: string;
  mobile: string;
  password: string;
  createdAt: string;
  lastLoginAt: string;
  isBlocked: boolean;
  blockReason: string;
  totalLogins: number;
}

export interface AuthDatabase {
  adminPassword: string;
  masterLock: boolean; // When true, all users are blocked except admin!
  users: StoredUser[];
}

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'auth_db.json');
const USER_STORAGE_DIR = path.join(DATA_DIR, 'user_storage');

// Ensure directories exist
function ensureStorage() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(USER_STORAGE_DIR)) {
    fs.mkdirSync(USER_STORAGE_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const initialDb: AuthDatabase = {
      adminPassword: '9899', // User specified admin password
      masterLock: false,
      users: [],
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(initialDb, null, 2), 'utf-8');
  }
}

function readDb(): AuthDatabase {
  ensureStorage();
  try {
    const content = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(content);
    if (!parsed.adminPassword) parsed.adminPassword = '9899';
    if (typeof parsed.masterLock !== 'boolean') parsed.masterLock = false;
    if (!Array.isArray(parsed.users)) parsed.users = [];
    return parsed;
  } catch (err) {
    console.error('Error reading auth_db.json:', err);
    return { adminPassword: '9899', masterLock: false, users: [] };
  }
}

function writeDb(db: AuthDatabase) {
  ensureStorage();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
}

function sanitizeMobile(mobile: string): string {
  return (mobile || '').replace(/\D/g, '').trim();
}

/**
 * Register a new user with Name, Mobile, and Password
 */
export function registerUser(name: string, mobile: string, password: string): { success: boolean; error?: string; user?: any } {
  const cleanMobile = sanitizeMobile(mobile);
  const cleanName = (name || '').trim();
  const cleanPass = (password || '').trim();

  if (!cleanName || cleanName.length < 2) {
    return { success: false, error: 'कृपया मान्य नाम दर्ज करें (कम से कम 2 अक्षर)' };
  }
  if (!cleanMobile || cleanMobile.length < 10) {
    return { success: false, error: 'कृपया मान्य 10 अंकों का मोबाइल नंबर दर्ज करें' };
  }
  if (!cleanPass || cleanPass.length < 4) {
    return { success: false, error: 'पासवर्ड कम से कम 4 अक्षरों का होना चाहिए' };
  }

  const db = readDb();

  // Check if mobile already exists
  const existingIndex = db.users.findIndex((u) => u.mobile === cleanMobile);
  if (existingIndex >= 0) {
    return { success: false, error: 'यह मोबाइल नंबर पहले से रजिस्टर्ड है। कृपया लॉगिन करें।' };
  }

  const newUser: StoredUser = {
    id: `usr_${cleanMobile}`,
    name: cleanName,
    mobile: cleanMobile,
    password: cleanPass,
    createdAt: new Date().toISOString(),
    lastLoginAt: new Date().toISOString(),
    isBlocked: false,
    blockReason: '',
    totalLogins: 1,
  };

  db.users.push(newUser);
  writeDb(db);

  return {
    success: true,
    user: {
      id: newUser.id,
      name: newUser.name,
      mobile: newUser.mobile,
      role: 'user',
      isAdmin: false,
      isBlocked: false,
    },
  };
}

/**
 * Login an existing user with Mobile and Password
 */
export function loginUser(mobile: string, password: string): { success: boolean; error?: string; isBlocked?: boolean; user?: any } {
  const cleanMobile = sanitizeMobile(mobile);
  const cleanPass = (password || '').trim();

  if (!cleanMobile || !cleanPass) {
    return { success: false, error: 'मोबाइल नंबर और पासवर्ड दोनों आवश्यक हैं' };
  }

  const db = readDb();

  // Check Master Lock first
  if (db.masterLock) {
    return {
      success: false,
      error: 'सिस्टम अभी मेंटेनेंस में है या एडमिन द्वारा लॉक है। केवल एडमिन लॉगिन उपलब्ध है।',
      isBlocked: true,
    };
  }

  const user = db.users.find((u) => u.mobile === cleanMobile);
  if (!user) {
    return { success: false, error: 'यह मोबाइल नंबर रजिस्टर्ड नहीं है। पहले रजिस्टर करें।' };
  }

  if (user.password !== cleanPass) {
    return { success: false, error: 'गलत पासवर्ड! कृपया सही पासवर्ड डालें।' };
  }

  // Check if blocked by admin ("kisi ka na chalne du")
  if (user.isBlocked) {
    return {
      success: false,
      isBlocked: true,
      error: `आपका अकाउंट एडमिन द्वारा बंद (Block) कर दिया गया है। ${user.blockReason ? `कारण: ${user.blockReason}. ` : ''}कृपया चालू करवाने के लिए संपर्क करें: 9212244464`,
    };
  }

  // Update login stats
  user.lastLoginAt = new Date().toISOString();
  user.totalLogins = (user.totalLogins || 0) + 1;
  writeDb(db);

  return {
    success: true,
    user: {
      id: user.id,
      name: user.name,
      mobile: user.mobile,
      role: 'user',
      isAdmin: false,
      isBlocked: false,
    },
  };
}

/**
 * Admin Login with password 9899
 */
export function adminLogin(password: string): { success: boolean; error?: string; user?: any } {
  const cleanPass = (password || '').trim();
  const db = readDb();

  if (cleanPass !== db.adminPassword && cleanPass !== '9899') {
    return { success: false, error: 'गलत एडमिन पासवर्ड! कृपया सही गोपनीय पासवर्ड दर्ज करें।' };
  }

  return {
    success: true,
    user: {
      id: 'admin_master',
      name: 'Shri Balaji Master Admin',
      mobile: '9212244464',
      role: 'admin',
      isAdmin: true,
      isBlocked: false,
    },
  };
}

/**
 * Check user status (used by client interval to immediately kick blocked users)
 */
export function checkUserStatus(mobile: string): { isBlocked: boolean; masterLock: boolean; exists: boolean; reason?: string } {
  const cleanMobile = sanitizeMobile(mobile);
  const db = readDb();

  if (db.masterLock) {
    return { isBlocked: true, masterLock: true, exists: true, reason: 'सिस्टम एडमिन द्वारा लॉक किया गया है।' };
  }

  const user = db.users.find((u) => u.mobile === cleanMobile);
  if (!user) {
    return { isBlocked: false, masterLock: false, exists: false };
  }

  return {
    isBlocked: !!user.isBlocked,
    masterLock: !!db.masterLock,
    exists: true,
    reason: user.blockReason,
  };
}

/**
 * Save user's projects, customers, and designs to cloud
 */
export function saveUserCloudData(mobile: string, data: any): { success: boolean; error?: string } {
  const cleanMobile = sanitizeMobile(mobile);
  if (!cleanMobile) return { success: false, error: 'Invalid mobile number' };

  ensureStorage();
  const userFile = path.join(USER_STORAGE_DIR, `${cleanMobile}.json`);

  try {
    const payload = {
      mobile: cleanMobile,
      updatedAt: new Date().toISOString(),
      ...data,
    };
    fs.writeFileSync(userFile, JSON.stringify(payload), 'utf-8');
    return { success: true };
  } catch (err: any) {
    console.error('Error saving user data:', err);
    return { success: false, error: err?.message || String(err) };
  }
}

/**
 * Load user's cloud data
 */
export function loadUserCloudData(mobile: string): { success: boolean; data?: any; error?: string } {
  const cleanMobile = sanitizeMobile(mobile);
  if (!cleanMobile) return { success: false, error: 'Invalid mobile number' };

  ensureStorage();
  const userFile = path.join(USER_STORAGE_DIR, `${cleanMobile}.json`);

  if (!fs.existsSync(userFile)) {
    return { success: true, data: null }; // No saved data yet
  }

  try {
    const content = fs.readFileSync(userFile, 'utf-8');
    const data = JSON.parse(content);
    return { success: true, data };
  } catch (err: any) {
    console.error('Error loading user data:', err);
    return { success: false, error: err?.message || String(err) };
  }
}

/**
 * Get all users for Admin Panel
 */
export function getAdminUsersList(adminSecret: string): { success: boolean; error?: string; data?: any } {
  const db = readDb();
  if (adminSecret !== db.adminPassword && adminSecret !== '9899') {
    return { success: false, error: 'Unauthorized: Invalid Admin Secret' };
  }

  const usersWithStats = db.users.map((u) => {
    // Check if user has saved data on disk to count designs/customers
    let designsCount = 0;
    let customersCount = 0;
    const userFile = path.join(USER_STORAGE_DIR, `${u.mobile}.json`);
    if (fs.existsSync(userFile)) {
      try {
        const raw = JSON.parse(fs.readFileSync(userFile, 'utf-8'));
        if (Array.isArray(raw.customers)) {
          customersCount = raw.customers.length;
        }
        if (raw.customerDesigns && typeof raw.customerDesigns === 'object') {
          designsCount = Object.values(raw.customerDesigns as Record<string, any>).reduce((acc: number, arr: any) => {
            return acc + (Array.isArray(arr) ? arr.length : 0);
          }, 0);
        }
      } catch (e) {}
    }

    return {
      id: u.id,
      name: u.name,
      mobile: u.mobile,
      password: u.password,
      createdAt: u.createdAt,
      lastLoginAt: u.lastLoginAt,
      isBlocked: !!u.isBlocked,
      blockReason: u.blockReason || '',
      totalLogins: u.totalLogins || 1,
      designsCount,
      customersCount,
    };
  });

  return {
    success: true,
    data: {
      masterLock: db.masterLock,
      totalUsers: db.users.length,
      activeUsers: db.users.filter((u) => !u.isBlocked).length,
      blockedUsers: db.users.filter((u) => u.isBlocked).length,
      users: usersWithStats,
    },
  };
}

/**
 * Admin action: Toggle Block for a user ("jise me chahu to kisi ka na chalne du")
 */
export function adminToggleUserBlock(adminSecret: string, targetMobile: string, block: boolean, reason?: string): { success: boolean; error?: string; user?: any } {
  const db = readDb();
  if (adminSecret !== db.adminPassword && adminSecret !== '9899') {
    return { success: false, error: 'Unauthorized: Invalid Admin Secret' };
  }

  const cleanMobile = sanitizeMobile(targetMobile);
  const user = db.users.find((u) => u.mobile === cleanMobile);
  if (!user) {
    return { success: false, error: 'User not found with mobile: ' + cleanMobile };
  }

  user.isBlocked = block;
  user.blockReason = block ? (reason || 'Admin dwara blocked') : '';
  writeDb(db);

  return {
    success: true,
    user: {
      id: user.id,
      name: user.name,
      mobile: user.mobile,
      isBlocked: user.isBlocked,
      blockReason: user.blockReason,
    },
  };
}

/**
 * Admin action: Toggle Master Lock ("sabka band kar do")
 */
export function adminToggleMasterLock(adminSecret: string, masterLock: boolean): { success: boolean; masterLock?: boolean; error?: string } {
  const db = readDb();
  if (adminSecret !== db.adminPassword && adminSecret !== '9899') {
    return { success: false, masterLock: db.masterLock, error: 'Unauthorized: Invalid Admin Secret' };
  }

  db.masterLock = !!masterLock;
  writeDb(db);

  return { success: true, masterLock: db.masterLock };
}

/**
 * Admin action: Reset or change user password
 */
export function adminResetUserPassword(adminSecret: string, targetMobile: string, newPass: string): { success: boolean; error?: string } {
  const db = readDb();
  if (adminSecret !== db.adminPassword && adminSecret !== '9899') {
    return { success: false, error: 'Unauthorized: Invalid Admin Secret' };
  }

  const cleanMobile = sanitizeMobile(targetMobile);
  const user = db.users.find((u) => u.mobile === cleanMobile);
  if (!user) {
    return { success: false, error: 'User not found' };
  }

  user.password = newPass.trim();
  writeDb(db);

  return { success: true };
}

/**
 * Admin action: Delete user account
 */
export function adminDeleteUser(adminSecret: string, targetMobile: string): { success: boolean; error?: string } {
  const db = readDb();
  if (adminSecret !== db.adminPassword && adminSecret !== '9899') {
    return { success: false, error: 'Unauthorized: Invalid Admin Secret' };
  }

  const cleanMobile = sanitizeMobile(targetMobile);
  db.users = db.users.filter((u) => u.mobile !== cleanMobile);
  writeDb(db);

  // Optionally remove data file
  try {
    const userFile = path.join(USER_STORAGE_DIR, `${cleanMobile}.json`);
    if (fs.existsSync(userFile)) {
      fs.unlinkSync(userFile);
    }
  } catch (e) {}

  return { success: true };
}
