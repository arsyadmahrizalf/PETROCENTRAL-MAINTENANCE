import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';

const app = express();
const PORT = 3000;

app.use(express.json());

// Path to users store inside workspace
const USERS_FILE = path.join(process.cwd(), 'cmms_users_db.json');

// Pre-defined enterprise initial accounts
const DEFAULT_USERS = [
  {
    id: 'u-primary-arsyad',
    full_name: 'Arsyad Mahrizal',
    username: 'arsyad',
    email: 'arsyadmahrizalf08@gmail.com',
    role: 'Admin',
    department: 'Management',
    position: 'Primary Administrator',
    status: 'Active',
    password: 'password123',
    created_at: '2026-06-14T08:00:00Z',
    last_login: '2026-06-19T07:12:00Z',
    whatsapp_number: '6281234567890'
  },
  {
    id: 'u1111111-1111-1111-1111-111111111111',
    full_name: 'Agus Setiawan',
    username: 'aguss',
    email: 'agus.setiawan@petrocentral.com',
    role: 'Technician',
    department: 'Machining',
    position: 'Mechanical Technician',
    status: 'Active',
    password: 'password123',
    created_at: '2026-01-10T08:00:00Z',
    last_login: null,
    whatsapp_number: '6281234567891'
  },
  {
    id: 'u2222222-2222-2222-2222-222222222222',
    full_name: 'Budi Raharjo',
    username: 'budir',
    email: 'budi.raharjo@petrocentral.com',
    role: 'Technician',
    department: 'Assembly',
    position: 'Electrical Specialist',
    status: 'Active',
    password: 'password123',
    created_at: '2026-01-12T09:30:00Z',
    last_login: null,
    whatsapp_number: '6281234567892'
  },
  {
    id: 'u3333333-3333-3333-3333-333333333333',
    full_name: 'Citra Lestari',
    username: 'citral',
    email: 'citra.lestari@petrocentral.com',
    role: 'Supervisor',
    department: 'Quality Assurance',
    position: 'Operations Supervisor',
    status: 'Active',
    password: 'password123',
    created_at: '2025-12-01T07:15:00Z',
    last_login: null,
    whatsapp_number: '6281234567893'
  },
  {
    id: 'admin-1',
    full_name: 'Hendra Wijaya',
    username: 'hendraw',
    email: 'hendra.wijaya@petrocentral.com',
    role: 'Admin',
    department: 'Management',
    position: 'System Administrator',
    status: 'Active',
    password: 'password123',
    created_at: '2025-11-10T10:00:00Z',
    last_login: null,
    whatsapp_number: '6281234567894'
  }
];

// Load users from file or save defaults
function readUsersFromFile() {
  try {
    if (fs.existsSync(USERS_FILE)) {
      const content = fs.readFileSync(USERS_FILE, 'utf-8');
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Auto-migration backfill step to ensure every user has username & position & correct WhatsApp structure
        let dirty = false;
        const migrated = parsed.map(user => {
          let updated = { ...user };
          if (!updated.username) {
            updated.username = updated.full_name.toLowerCase().replace(/\s+/g, '');
            dirty = true;
          }
          if (!updated.position) {
            updated.position = updated.role === 'Admin' ? 'System Administrator' : updated.role === 'Supervisor' ? 'Operations Supervisor' : 'Mechanical Specialist';
            dirty = true;
          }
          if (!updated.whatsapp_number) {
            // Default arbitrary dummy Indonesian numbers for safe notifications fallback
            updated.whatsapp_number = '6281234567890';
            dirty = true;
          }
          if (!updated.notification_preferences) {
            updated.notification_preferences = {
              workOrder: true,
              stockAlert: updated.role !== 'Technician',
              pmReminder: updated.role !== 'Technician'
            };
            dirty = true;
          }
          return updated;
        });

        if (dirty) {
          fs.writeFileSync(USERS_FILE, JSON.stringify(migrated, null, 2), 'utf-8');
        }
        return migrated;
      }
    }
  } catch (error) {
    console.error('Error reading users from file:', error);
  }
  
  // Save default users
  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(DEFAULT_USERS, null, 2), 'utf-8');
  } catch (e) {
    console.error('Error writing default users:', e);
  }
  return DEFAULT_USERS;
}

function writeUsersToFile(users: any[]) {
  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf-8');
  } catch (error) {
    console.error('Error writing users file:', error);
  }
}

// Active Sessions Store
// Key: sessionToken -> Value: { sessionToken, userId, expiresAt }
let SESSIONS_STORE: Record<string, { sessionToken: string; userId: string; expiresAt: string }> = {};

// API Handlers
app.get('/api/users', (req, res) => {
  const users = readUsersFromFile();
  res.json(users);
});

app.post('/api/users', (req, res) => {
  const newUser = req.body;
  if (!newUser || !newUser.id || !newUser.email) {
    return res.status(400).json({ error: 'invalid_inputs', message: 'Payload data tidak lengkap.' });
  }
  
  const users = readUsersFromFile();
  const exists = users.find((u: any) => u.email.toLowerCase().trim() === newUser.email.toLowerCase().trim());
  if (exists) {
    return res.status(400).json({ error: 'email_exists', message: 'Akun dengan alamat email ini sudah terdaftar' });
  }
  
  if (!newUser.notification_preferences) {
    newUser.notification_preferences = {
      workOrder: true,
      stockAlert: newUser.role !== 'Technician',
      pmReminder: newUser.role !== 'Technician'
    };
  }
  
  users.push(newUser);
  writeUsersToFile(users);
  res.status(201).json(newUser);
});

app.put('/api/users/:id', (req, res) => {
  const userId = req.params.id;
  const updatePayload = req.body;
  const users = readUsersFromFile();
  const index = users.findIndex((u: any) => u.id === userId);
  
  if (index === -1) {
    return res.status(404).json({ error: 'not_found', message: 'User profile tidak ditemukan.' });
  }
  
  users[index] = { ...users[index], ...updatePayload };
  writeUsersToFile(users);
  res.json(users[index]);
});

app.delete('/api/users/:id', (req, res) => {
  const userId = req.params.id;
  const users = readUsersFromFile();
  const filtered = users.filter((u: any) => u.id !== userId);
  writeUsersToFile(filtered);
  res.json({ success: true });
});

// Database integrity check and repair endpoint
app.post('/api/db/integrity-check', (req, res) => {
  const users = readUsersFromFile();
  const auditLogs: string[] = [];
  let repaired = false;
  
  // 1. Detect duplicates (case-insensitive emails)
  const seenEmails = new Set<string>();
  const duplicates: any[] = [];
  const uniqueUsers: any[] = [];
  
  users.forEach((u: any) => {
    if (!u.email) return;
    const emailLower = u.email.toLowerCase().trim();
    if (seenEmails.has(emailLower)) {
      duplicates.push(u);
    } else {
      seenEmails.add(emailLower);
      uniqueUsers.push(u);
    }
  });
  
  if (duplicates.length > 0) {
    auditLogs.push(`Found and removed ${duplicates.length} duplicate account(s).`);
    repaired = true;
  }
  
  // 2. Missing profiles check & role mapping repairs
  const repairedUsers = uniqueUsers.map((u: any) => {
    let touched = false;
    
    // Ensure ID exists
    if (!u.id) {
      u.id = 'u-' + Math.random().toString(36).substr(2, 9);
      touched = true;
      auditLogs.push(`Generated missing profile ID for user: ${u.full_name || u.email}`);
    }
    
    // Missing/Invalid role profile mapping
    if (!u.role || !['Admin', 'Supervisor', 'Technician'].includes(u.role)) {
      u.role = 'Technician';
      auditLogs.push(`Repaired corrupted/missing role mapping for user: ${u.email} (Assigned Technician by default)`);
      touched = true;
    }
    
    // Missing status profile mapping (Defaulting to Active as required)
    if (!u.status || !['Active', 'Disabled', 'Suspended'].includes(u.status)) {
      u.status = 'Active';
      auditLogs.push(`Repaired missing status field for account: ${u.email} (Reset to Active)`);
      touched = true;
    }
    
    // Missing default password security
    if (!u.password) {
      u.password = 'password123';
      auditLogs.push(`Assigned default secure credentials for account: ${u.email}`);
      touched = true;
    }
    
    if (touched) repaired = true;
    return u;
  });
  
  // Ensure default primary admin user is always restored and repaired
  const defaultAdmin = repairedUsers.find((u: any) => u.email === 'arsyadmahrizalf08@gmail.com');
  if (!defaultAdmin) {
    repairedUsers.push({
      id: 'u-primary-arsyad',
      full_name: 'Arsyad Mahrizal',
      email: 'arsyadmahrizalf08@gmail.com',
      role: 'Admin',
      department: 'Management',
      status: 'Active',
      password: 'password123',
      created_at: new Date().toISOString(),
      last_login: new Date().toISOString()
    });
    auditLogs.push('Restored primary system administrator (Admin) profile.');
    repaired = true;
  }
  
  if (repaired) {
    writeUsersToFile(repairedUsers);
  }
  
  res.json({
    success: true,
    repaired,
    issuesFound: auditLogs.length > 0,
    logs: auditLogs.length > 0 ? auditLogs : ['Global database directory is verified. No inconsistencies found. Integrity intact!']
  });
});

// Auth login endpoint
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'invalid_inputs', message: 'Work email and password fields are required.' });
  }
  
  const users = readUsersFromFile();
  const matchedUser = users.find((u: any) => u.email.toLowerCase().trim() === email.toLowerCase().trim());
  
  if (!matchedUser) {
    return res.status(404).json({ error: 'account_not_found', message: 'No registered account was found with this email.' });
  }
  
  // Custom Account Status Handling (Section 6)
  if (matchedUser.status === 'Disabled') {
    return res.status(403).json({ error: 'account_disabled', message: 'This account has been Disabled. Contact scheduling desk or Admin.' });
  }
  
  if (matchedUser.status === 'Suspended') {
    return res.status(403).json({ error: 'account_suspended', message: 'This account is currently Suspended due to a security audit.' });
  }
  
  const expectedPassword = matchedUser.password || 'password123';
  if (password !== expectedPassword) {
    return res.status(401).json({ error: 'invalid_password', message: 'Invalid password. Pls verify credentials & try again.' });
  }
  
  // Login Succeeded: Update Last Login Timestamp
  matchedUser.last_login = new Date().toISOString();
  writeUsersToFile(users);
  
  // Generate reliable session token
  const token = 'tok-' + Math.random().toString(36).substr(2, 9) + '-' + Date.now();
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString(); // 1 hour expiration
  
  SESSIONS_STORE[token] = {
    sessionToken: token,
    userId: matchedUser.id,
    expiresAt
  };
  
  res.json({
    user: matchedUser,
    session: {
      token,
      expiresAt
    }
  });
});

// Token refresh token handling (Section 4)
app.post('/api/auth/refresh', (req, res) => {
  const { token } = req.body;
  if (!token || !SESSIONS_STORE[token]) {
    return res.status(401).json({ error: 'session_invalid', message: 'Invalid token or session not found.' });
  }
  
  // Extend session duration (+1 hour)
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  SESSIONS_STORE[token].expiresAt = expiresAt;
  
  res.json({
    token,
    expiresAt
  });
});

// Session Token validation
app.post('/api/auth/validate', (req, res) => {
  const { token } = req.body;
  if (!token || !SESSIONS_STORE[token]) {
    return res.status(401).json({ error: 'session_invalid', message: 'Session expired or invalid.' });
  }
  
  const session = SESSIONS_STORE[token];
  if (new Date(session.expiresAt) < new Date()) {
    delete SESSIONS_STORE[token];
    return res.status(401).json({ error: 'session_expired', message: 'Your session has expired. Please sign in again.' });
  }
  
  const users = readUsersFromFile();
  const matchedUser = users.find((u: any) => u.id === session.userId);
  if (!matchedUser) {
    return res.status(401).json({ error: 'user_not_found', message: 'User profile linked to session was not found.' });
  }
  
  // If the user profile was disabled or suspended while they are logged in
  if (matchedUser.status === 'Disabled') {
    delete SESSIONS_STORE[token];
    return res.status(403).json({ error: 'account_disabled', message: 'Your session was terminated. Account has been Disabled.' });
  }
  
  if (matchedUser.status === 'Suspended') {
    delete SESSIONS_STORE[token];
    return res.status(403).json({ error: 'account_suspended', message: 'Your session was terminated. Account has been Suspended.' });
  }
  
  res.json({
    user: matchedUser,
    session
  });
});

app.post('/api/auth/logout', (req, res) => {
  const { token } = req.body;
  if (token && SESSIONS_STORE[token]) {
    delete SESSIONS_STORE[token];
  }
  res.json({ success: true });
});

// Supabase Server Setup
const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '';

const supabase = (supabaseUrl && supabaseAnonKey) ? createClient(supabaseUrl, supabaseAnonKey) : null;

if (supabase) {
  console.log('Supabase Server SDK initialized with Project URL:', supabaseUrl.substring(0, 25) + '...');
} else {
  console.warn('Supabase credentials missing on server. System Settings storage will run in local fallback mode if Supabase is unavailable.');
}

// Token Encryption/Decryption Utility (aes-256-cbc)
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'petrocentral_cmms_secure_32_bytes_long_key_!!!';

function encrypt(text: string): string {
  try {
    const iv = crypto.randomBytes(16);
    const key = crypto.createHash('sha256').update(ENCRYPTION_KEY).digest();
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return iv.toString('hex') + ':' + encrypted;
  } catch (error) {
    console.error('Encryption error:', error);
    return text;
  }
}

function decrypt(encryptedText: string): string {
  try {
    const parts = encryptedText.split(':');
    if (parts.length !== 2) return encryptedText;
    const iv = Buffer.from(parts[0], 'hex');
    const encrypted = parts[1];
    const key = crypto.createHash('sha256').update(ENCRYPTION_KEY).digest();
    const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (error) {
    console.error('Decryption error:', error);
    return encryptedText;
  }
}

// Robust fallback DB inside process workspace for settings and notification logs
const FALLBACK_DB_FILE = path.join(process.cwd(), 'cmms_supabase_fallback_db.json');

interface FallbackDb {
  system_settings: Record<string, {
    setting_key: string;
    setting_value: string;
    updated_by?: string;
    updated_at: string;
  }>;
  notification_logs: any[];
}

function readFallbackDb(): FallbackDb {
  try {
    if (fs.existsSync(FALLBACK_DB_FILE)) {
      const content = fs.readFileSync(FALLBACK_DB_FILE, 'utf-8');
      const parsed = JSON.parse(content);
      return {
        system_settings: parsed.system_settings || {},
        notification_logs: parsed.notification_logs || []
      };
    }
  } catch (error) {
    console.error('Error reading fallback db:', error);
  }
  return { system_settings: {}, notification_logs: [] };
}

function writeFallbackDb(db: FallbackDb) {
  try {
    fs.writeFileSync(FALLBACK_DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
  } catch (error) {
    console.error('Error writing fallback db:', error);
  }
}

// Cache for Fonnte API Token loaded from Supabase
let cachedFonnteToken = '';

async function getFonnteTokenFromSupabase(): Promise<string> {
  if (cachedFonnteToken) return cachedFonnteToken;
  
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('system_settings')
        .select('setting_value')
        .eq('setting_key', 'FONNTE_API_TOKEN')
        .maybeSingle();
      if (!error && data && data.setting_value) {
        cachedFonnteToken = decrypt(data.setting_value);
        return cachedFonnteToken;
      } else if (error) {
        console.warn('Supabase error or table missing while reading FONNTE_API_TOKEN. Trying local fallback db. Error:', error.message);
      }
    } catch (err) {
      console.error('Exception reading FONNTE_API_TOKEN from Supabase, trying fallback:', err);
    }
  }
  
  // Local fallback DB
  const db = readFallbackDb();
  const setting = db.system_settings?.FONNTE_API_TOKEN;
  if (setting && setting.setting_value) {
    cachedFonnteToken = decrypt(setting.setting_value);
    return cachedFonnteToken;
  }
  return '';
}

async function setFonnteTokenInSupabase(token: string, updatedBy: string): Promise<boolean> {
  const encrypted = encrypt(token);
  const timestamp = new Date().toISOString();
  
  // 1. Always save to local fallback DB as secure state
  const db = readFallbackDb();
  db.system_settings.FONNTE_API_TOKEN = {
    setting_key: 'FONNTE_API_TOKEN',
    setting_value: encrypted,
    updated_by: updatedBy,
    updated_at: timestamp
  };
  writeFallbackDb(db);
  cachedFonnteToken = token;

  // 2. Try saving to Supabase if available
  if (supabase) {
    try {
      const { error } = await supabase
        .from('system_settings')
        .upsert({
          setting_key: 'FONNTE_API_TOKEN',
          setting_value: encrypted,
          updated_by: updatedBy,
          updated_at: timestamp
        }, { onConflict: 'setting_key' });
      if (error) {
        console.error('Supabase error upserting FONNTE_API_TOKEN:', error.message);
      } else {
        console.log('FONNTE_API_TOKEN saved successfully to Supabase.');
      }
    } catch (err) {
      console.error('Exception upserting FONNTE_API_TOKEN to Supabase:', err);
    }
  }
  return true;
}

async function loadFonnteTokenFromSupabase() {
  const token = await getFonnteTokenFromSupabase();
  if (token) {
    console.log('Fonnte API Token loaded successfully on startup.');
  } else {
    console.log('No Fonnte API Token found in storage at startup.');
  }
}

// Session verification helper for API endpoints
function getSessionUser(req: express.Request) {
  let token = req.headers.authorization;
  if (token && token.startsWith('Bearer ')) {
    token = token.slice(7);
  }
  if (!token) {
    token = (req.body?.token || req.query?.token) as string;
  }
  if (!token || !SESSIONS_STORE[token]) return null;
  const session = SESSIONS_STORE[token];
  if (new Date(session.expiresAt) < new Date()) {
    delete SESSIONS_STORE[token];
    return null;
  }
  const users = readUsersFromFile();
  return users.find((u: any) => u.id === session.userId) || null;
}

// Helper to normalize backend phone numbers for Fonnte
function normalizeBackendPhoneNumbers(phonesStr: string): string {
  if (!phonesStr) return '';
  return phonesStr
    .split(',')
    .map(p => {
      const sanitized = p.trim().replace(/[\s\-\(\)\+]/g, '');
      if (sanitized.startsWith('0')) {
        return '62' + sanitized.substring(1);
      }
      return sanitized;
    })
    .filter(Boolean)
    .join(',');
}

// Helper functions for notification logs management (Supabase + local fallback)
async function getNotificationLogs(): Promise<any[]> {
  let rawLogs: any[] = [];
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('notification_logs')
        .select('*')
        .order('timestamp', { ascending: false })
        .limit(200);
      if (!error && data) {
        rawLogs = data;
      } else if (error) {
        console.warn('Supabase error reading notification_logs, trying local fallback. Error:', error.message);
        const db = readFallbackDb();
        rawLogs = db.notification_logs || [];
      }
    } catch (err) {
      console.error('Exception reading notification_logs from Supabase, trying local fallback:', err);
      const db = readFallbackDb();
      rawLogs = db.notification_logs || [];
    }
  } else {
    const db = readFallbackDb();
    rawLogs = db.notification_logs || [];
  }

  // Format and unpack details if they are JSON
  return rawLogs.map(log => {
    let unpacked = { ...log };
    if (log.details && typeof log.details === 'string') {
      try {
        if (log.details.startsWith('{')) {
          const parsed = JSON.parse(log.details);
          unpacked = { ...unpacked, ...parsed };
        }
      } catch (e) {}
    }
    return unpacked;
  });
}

async function insertNotificationLog(log: {
  trigger: string;
  recipients: string;
  message: string;
  status: string;
  details: string;
}) {
  const timestamp = new Date().toISOString();
  const logEntry = {
    id: `wlog-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
    timestamp,
    ...log
  };

  // 1. Always save to fallback DB
  const db = readFallbackDb();
  db.notification_logs.unshift(logEntry);
  if (db.notification_logs.length > 200) {
    db.notification_logs = db.notification_logs.slice(0, 200);
  }
  writeFallbackDb(db);

  // 2. Try inserting to Supabase if client is ready
  if (supabase) {
    try {
      const { error } = await supabase
        .from('notification_logs')
        .insert({
          trigger: log.trigger,
          recipients: log.recipients,
          message: log.message,
          status: log.status,
          details: log.details,
          timestamp: timestamp
        });
      if (error) {
        console.error('Supabase error inserting notification_log:', error.message);
      } else {
        console.log('Notification log inserted successfully into Supabase.');
      }
    } catch (err) {
      console.error('Exception inserting notification_log into Supabase:', err);
    }
  }
}

// WhatsApp Notification Store and Endpoints
const WHATSAPP_FILE = path.join(process.cwd(), 'cmms_whatsapp_db.json');

function readWhatsappSettings() {
  try {
    if (fs.existsSync(WHATSAPP_FILE)) {
      const content = fs.readFileSync(WHATSAPP_FILE, 'utf-8');
      return JSON.parse(content);
    }
  } catch (error) {
    console.error('Error reading whatsapp config:', error);
  }
  const defaultSettings = {
    enabled: false,
    logs: [],
    lastConnectionTest: null
  };
  try {
    fs.writeFileSync(WHATSAPP_FILE, JSON.stringify(defaultSettings, null, 2), 'utf-8');
  } catch (e) {}
  return defaultSettings;
}

function writeWhatsappSettings(settings: any) {
  try {
    fs.writeFileSync(WHATSAPP_FILE, JSON.stringify(settings, null, 2), 'utf-8');
  } catch (error) {
    console.error('Error writing whatsapp config:', error);
  }
}

app.get('/api/whatsapp/settings', async (req, res) => {
  const user = getSessionUser(req);
  const settings = readWhatsappSettings();
  const fonnteToken = await getFonnteTokenFromSupabase();
  const logs = await getNotificationLogs();

  const responseData: any = {
    enabled: settings.enabled || false,
    logs: logs,
    hasToken: !!fonnteToken,
    lastConnectionTest: settings.lastConnectionTest || null,
    fonnteStatus: false,
    fonnteDeviceStatus: 'none',
    fonnteDeviceNumber: null,
    fonnteDeviceName: null,
    fonnteQuota: null,
    fonnteExpired: null,
    token: null
  };

  if (fonnteToken) {
    try {
      const fonnteRes = await fetch('https://api.fonnte.com/device', {
        method: 'POST',
        headers: {
          'Authorization': fonnteToken
        }
      });
      if (fonnteRes.ok) {
        const fonnteData = await fonnteRes.json();
        responseData.fonnteStatus = fonnteData.status;
        responseData.fonnteDeviceStatus = fonnteData.device_status || (fonnteData.status ? 'connect' : 'disconnect');
        responseData.fonnteDeviceNumber = fonnteData.device || null;
        responseData.fonnteDeviceName = fonnteData.name || null;
        responseData.fonnteQuota = fonnteData.quota || null;
        responseData.fonnteExpired = fonnteData.expired || null;
      } else {
        responseData.fonnteStatus = false;
        responseData.fonnteDeviceStatus = 'invalid';
      }
    } catch (err) {
      responseData.fonnteStatus = false;
      responseData.fonnteDeviceStatus = 'error';
    }
  }

  // Only Admin is allowed to view the masked token
  if (user && user.role === 'Admin') {
    responseData.token = fonnteToken ? '**********************' : '';
  }

  res.json(responseData);
});

app.post('/api/whatsapp/settings', async (req, res) => {
  const user = getSessionUser(req);
  if (!user) {
    return res.status(401).json({ error: 'unauthorized', message: 'Silakan login kembali.' });
  }
  if (user.role !== 'Admin') {
    return res.status(403).json({ error: 'forbidden', message: 'Hanya Admin yang dapat mengubah pengaturan WhatsApp.' });
  }

  const { enabled, token } = req.body;
  const settings = readWhatsappSettings();

  if (typeof enabled === 'boolean') {
    settings.enabled = enabled;
  }

  writeWhatsappSettings(settings);

  if (typeof token === 'string' && token.trim() !== '' && token !== '**********************') {
    const success = await setFonnteTokenInSupabase(token.trim(), user.full_name);
    if (!success) {
      return res.status(500).json({ error: 'db_error', message: 'Gagal menyimpan Token Fonnte API ke Supabase.' });
    }
  }

  res.json({ success: true, message: 'Pengaturan berhasil disimpan.' });
});

app.post('/api/whatsapp/test-connection', async (req, res) => {
  const user = getSessionUser(req);
  if (!user) {
    return res.status(401).json({ error: 'unauthorized', message: 'Silakan login kembali.' });
  }
  if (user.role !== 'Admin') {
    return res.status(403).json({ error: 'forbidden', message: 'Hanya Admin yang dapat melakukan uji koneksi.' });
  }

  const fonnteToken = await getFonnteTokenFromSupabase();
  if (!fonnteToken) {
    return res.status(400).json({ error: 'missing_token', message: 'No Fonnte API Token configured.' });
  }

  const timestamp = new Date().toISOString();
  const settings = readWhatsappSettings();
  settings.lastConnectionTest = timestamp;
  writeWhatsappSettings(settings);

  try {
    const fonnteRes = await fetch('https://api.fonnte.com/device', {
      method: 'POST',
      headers: {
        'Authorization': fonnteToken
      }
    });

    if (fonnteRes.ok) {
      const fonnteData = await fonnteRes.json();
      if (fonnteData.status === true) {
        return res.json({
          success: true,
          message: 'Koneksi Fonnte berhasil terhubung!',
          device: fonnteData.device,
          deviceStatus: fonnteData.device_status || 'connect',
          timestamp
        });
      } else {
        return res.json({
          success: false,
          message: fonnteData.reason || 'Token tidak valid.',
          timestamp
        });
      }
    } else {
      let errorMsg = 'Fonnte Server mengembalikan respons error.';
      try {
        const errJson = await fonnteRes.json();
        errorMsg = errJson.reason || JSON.stringify(errJson);
      } catch (e) {
        try {
          const errText = await fonnteRes.text();
          errorMsg = errText || errorMsg;
        } catch (e2) {}
      }
      return res.json({
        success: false,
        message: `HTTP Error ${fonnteRes.status}: ${errorMsg}`,
        timestamp
      });
    }
  } catch (err: any) {
    return res.json({
      success: false,
      message: `Kesalahan Jaringan: ${err.message || err}`,
      timestamp
    });
  }
});

app.post('/api/whatsapp/logs/clear', async (req, res) => {
  // Clear fallback logs
  const db = readFallbackDb();
  db.notification_logs = [];
  writeFallbackDb(db);

  // Clear legacy configurations logs just in case
  const settings = readWhatsappSettings();
  settings.logs = [];
  writeWhatsappSettings(settings);

  // Clear Supabase notification_logs if available
  if (supabase) {
    try {
      const { error } = await supabase
        .from('notification_logs')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000');
      if (error) {
        console.error('Supabase error clearing notification logs:', error.message);
      } else {
        console.log('Notification logs cleared from Supabase.');
      }
    } catch (err) {
      console.error('Exception clearing notification logs in Supabase:', err);
    }
  }

  res.json({ success: true, logs: [] });
});

app.get('/api/whatsapp/logs', async (req, res) => {
  try {
    const logs = await getNotificationLogs();
    res.json(logs);
  } catch (error: any) {
    res.status(500).json({ error: 'failed_to_get_logs', message: error.message || error });
  }
});

app.post('/api/whatsapp/send', async (req, res) => {
  const { trigger, message, targetNumbers, recipientNames } = req.body;
  if (!trigger || !message || !targetNumbers) {
    return res.status(400).json({ error: 'missing_fields', message: 'Trigger, message, and targets are required.' });
  }

  const settings = readWhatsappSettings();
  const fonnteToken = await getFonnteTokenFromSupabase();
  const users = readUsersFromFile();

  // Split comma-separated targets
  const targets = targetNumbers.split(',').map((t: string) => t.trim()).filter(Boolean);
  const results: any[] = [];

  for (const rawTarget of targets) {
    const normalizedTarget = normalizeBackendPhoneNumbers(rawTarget);
    if (!normalizedTarget) continue;

    // Determine notification type
    let notification_type: 'workOrder' | 'stockAlert' | 'pmReminder' = 'workOrder';
    const triggerLower = trigger.toLowerCase();
    if (triggerLower.includes('stock') || triggerLower.includes('spare part') || triggerLower.includes('low stock')) {
      notification_type = 'stockAlert';
    } else if (triggerLower.includes('pm') || triggerLower.includes('preventive') || triggerLower.includes('overdue') || triggerLower.includes('reminder')) {
      notification_type = 'pmReminder';
    }

    // Lookup user
    const matchedUser = users.find((u: any) => {
      if (!u.whatsapp_number) return false;
      return normalizeBackendPhoneNumbers(u.whatsapp_number) === normalizedTarget;
    });

    const recipient_name = matchedUser ? matchedUser.full_name : (recipientNames || rawTarget);
    const recipient_role = matchedUser ? matchedUser.role : 'External';
    const recipient_phone = normalizedTarget;

    // Check preferences
    let isAllowed = true;
    let skipReason = '';
    if (matchedUser) {
      const prefs = matchedUser.notification_preferences || {
        workOrder: true,
        stockAlert: matchedUser.role !== 'Technician',
        pmReminder: matchedUser.role !== 'Technician'
      };
      
      const val = prefs[notification_type];
      if (val === false) {
        isAllowed = false;
        skipReason = `Preference for ${notification_type} is disabled by recipient.`;
      }
    }

    // Related Reference extraction
    let related_reference = '';
    const woMatch = message.match(/WO Number:\s*([^\n\*]+)/i);
    if (woMatch) {
      related_reference = woMatch[1].trim().replace(/\*/g, '');
    } else {
      const pmMatch = message.match(/PM Task:\s*([^\n\*]+)/i);
      if (pmMatch) {
        related_reference = pmMatch[1].trim().replace(/\*/g, '');
      } else {
        const partMatch = message.match(/Part Name:\s*([^\n\*]+)/i);
        if (partMatch) {
          related_reference = partMatch[1].trim().replace(/\*/g, '');
        }
      }
    }

    const logMetadata: any = {
      recipient_name,
      recipient_role,
      recipient_phone,
      notification_type,
      related_reference,
      retry_count: 0,
      fonnte_response: '',
      failure_reason: ''
    };

    const logEntry = {
      trigger,
      recipients: `${recipient_name} (${recipient_role}) - ${recipient_phone}`,
      message,
      status: 'Pending',
      details: ''
    };

    if (!isAllowed) {
      logEntry.status = 'Skipped';
      logMetadata.failure_reason = skipReason;
      logEntry.details = JSON.stringify(logMetadata);
      await insertNotificationLog(logEntry);
      results.push({ success: true, skipped: true, target: rawTarget });
      continue;
    }

    if (!settings.enabled) {
      logEntry.status = 'Simulated';
      logMetadata.failure_reason = 'WhatsApp is in Simulated mode (disabled in settings).';
      logEntry.details = JSON.stringify(logMetadata);
      await insertNotificationLog(logEntry);
      results.push({ success: true, simulated: true, target: rawTarget });
      continue;
    }

    if (!fonnteToken) {
      logEntry.status = 'Failed';
      logMetadata.failure_reason = 'Fonnte API Token has not been configured.';
      logEntry.details = JSON.stringify(logMetadata);
      await insertNotificationLog(logEntry);
      results.push({ success: false, error: 'missing_token', target: rawTarget });
      continue;
    }

    // Try sending with retries
    let success = false;
    let attempts = 0;
    const maxAttempts = 3;
    let lastError = '';
    let responseData: any = null;

    while (attempts < maxAttempts && !success) {
      attempts++;
      logMetadata.retry_count = attempts - 1;
      try {
        const fonnteRes = await fetch('https://api.fonnte.com/send', {
          method: 'POST',
          headers: {
            'Authorization': fonnteToken
          },
          body: new URLSearchParams({
            target: normalizedTarget,
            message: message
          })
        });

        if (fonnteRes.ok) {
          responseData = await fonnteRes.json();
          logMetadata.fonnte_response = JSON.stringify(responseData);
          if (responseData && responseData.status === true) {
            success = true;
          } else {
            lastError = responseData?.reason || JSON.stringify(responseData) || 'Fonnte rejected the request.';
          }
        } else {
          lastError = `HTTP error! status: ${fonnteRes.status}`;
        }
      } catch (err: any) {
        lastError = err.message || err;
      }

      if (!success && attempts < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, 500)); // sleep 500ms before retry
      }
    }

    if (success) {
      logEntry.status = 'Success';
    } else {
      logEntry.status = 'Failed';
      logMetadata.failure_reason = lastError;
    }

    logEntry.details = JSON.stringify(logMetadata);
    await insertNotificationLog(logEntry);
    results.push({ success, target: rawTarget });
  }

  const overallSuccess = results.some(r => r.success);
  res.json({ success: overallSuccess, results });
});

// Serve assets
async function startServer() {
  // Load token from Supabase on application startup
  await loadFonnteTokenFromSupabase();

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`PT. PETROCENTRAL CMMS Server running on port ${PORT}`);
  });
}

startServer();
