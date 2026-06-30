import React, { useState, useEffect } from 'react';
import { 
  Send, 
  Settings, 
  ToggleLeft, 
  ToggleRight, 
  Key, 
  Activity, 
  Trash2, 
  RefreshCw, 
  CheckCircle, 
  XCircle, 
  AlertCircle,
  FileText,
  Clock,
  Phone,
  Database,
  Lock,
  Unlock,
  Check,
  Server,
  AlertTriangle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { addAuditLog } from '../utils/enterpriseHelpers';
import { MockUser } from '../types';

interface WhatsappNotificationSettingsProps {
  currentUser: MockUser;
  onAddLog: (text: string, type: 'success' | 'warn' | 'info') => void;
}

interface WhatsappLog {
  id: string;
  timestamp: string;
  trigger: string;
  recipients: string;
  message: string;
  status: string;
  details: string;
}

export default function WhatsappNotificationSettings({
  currentUser,
  onAddLog
}: WhatsappNotificationSettingsProps) {
  // Configured state loaded from secure API
  const [enabled, setEnabled] = useState(false);
  const [token, setToken] = useState(''); // Masked token e.g. '**********************'
  const [hasToken, setHasToken] = useState(false);
  
  // Real Fonnte connection status states
  const [fonnteStatus, setFonnteStatus] = useState(false);
  const [fonnteDeviceStatus, setFonnteDeviceStatus] = useState('none'); // 'connect', 'disconnect', 'invalid', 'error', 'none'
  const [fonnteDeviceNumber, setFonnteDeviceNumber] = useState<string | null>(null);
  const [fonnteDeviceName, setFonnteDeviceName] = useState<string | null>(null);
  const [fonnteQuota, setFonnteQuota] = useState<string | null>(null);
  const [fonnteExpired, setFonnteExpired] = useState<string | null>(null);
  const [lastConnectionTest, setLastConnectionTest] = useState<string | null>(null);

  const [logs, setLogs] = useState<WhatsappLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  
  // Changing/Editing token states (Admin only)
  const [isEditingToken, setIsEditingToken] = useState(false);
  const [tempTokenInput, setTempTokenInput] = useState('');

  // Manual test send message form states
  const [testPhone, setTestPhone] = useState('');
  const [testSending, setTestSending] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const isAdmin = currentUser.role === 'Admin';

  // Load WhatsApp settings
  const loadSettings = async () => {
    setLoading(true);
    const sessionToken = localStorage.getItem('cmms_token');
    try {
      const res = await fetch('/api/whatsapp/settings', {
        headers: {
          'Authorization': sessionToken ? `Bearer ${sessionToken}` : ''
        }
      });
      if (res.ok) {
        const data = await res.json();
        setEnabled(data.enabled || false);
        setToken(data.token || '');
        setHasToken(data.hasToken || false);
        setFonnteStatus(data.fonnteStatus || false);
        setFonnteDeviceStatus(data.fonnteDeviceStatus || 'none');
        setFonnteDeviceNumber(data.fonnteDeviceNumber || null);
        setFonnteDeviceName(data.fonnteDeviceName || null);
        setFonnteQuota(data.fonnteQuota || null);
        setFonnteExpired(data.fonnteExpired || null);
        setLastConnectionTest(data.lastConnectionTest || null);
        setLogs(data.logs || []);
      }
    } catch (err) {
      console.error('Error fetching WhatsApp settings from Supabase:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  // Save Settings toggling enabled/disabled
  const handleSaveSettings = async () => {
    setSaving(true);
    const sessionToken = localStorage.getItem('cmms_token');
    try {
      const res = await fetch('/api/whatsapp/settings', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': sessionToken ? `Bearer ${sessionToken}` : ''
        },
        body: JSON.stringify({ enabled })
      });
      if (res.ok) {
        onAddLog('Konfigurasi WhatsApp Fonnte berhasil disimpan di server.', 'success');
        addAuditLog(
          currentUser.full_name,
          'System',
          'whatsapp-config',
          `Mengubah pengaturan WhatsApp Notification: Status=${enabled ? 'Enabled' : 'Disabled'}.`
        );
        loadSettings();
      } else {
        onAddLog('Gagal menyimpan konfigurasi WhatsApp.', 'warn');
      }
    } catch (err) {
      onAddLog('Gagal menyimpan konfigurasi: kesalahan jaringan.', 'warn');
    } finally {
      setSaving(false);
    }
  };

  // Save New Token (Admin only, securely persistent in Supabase)
  const handleSaveToken = async () => {
    if (!tempTokenInput.trim()) {
      onAddLog('Token Fonnte tidak boleh kosong.', 'warn');
      return;
    }
    setSaving(true);
    const sessionToken = localStorage.getItem('cmms_token');
    try {
      const res = await fetch('/api/whatsapp/settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': sessionToken ? `Bearer ${sessionToken}` : ''
        },
        body: JSON.stringify({ token: tempTokenInput.trim() })
      });
      if (res.ok) {
        onAddLog('Fonnte API Token berhasil diperbarui dan disimpan secara aman di Supabase.', 'success');
        setIsEditingToken(false);
        setTempTokenInput('');
        loadSettings();
      } else {
        const errData = await res.json();
        onAddLog(errData.message || 'Gagal menyimpan token ke Supabase.', 'warn');
      }
    } catch (err) {
      onAddLog('Gagal menyimpan token: kesalahan jaringan.', 'warn');
    } finally {
      setSaving(false);
    }
  };

  // Test Connection to Fonnte
  const handleTestConnection = async () => {
    setTestSending(true);
    setTestResult(null);
    const sessionToken = localStorage.getItem('cmms_token');
    try {
      const res = await fetch('/api/whatsapp/test-connection', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': sessionToken ? `Bearer ${sessionToken}` : ''
        }
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setTestResult({ success: true, message: `Sukses terhubung! Device: ${data.device} (${data.deviceStatus})` });
        onAddLog(`Uji koneksi WhatsApp Fonnte sukses untuk nomor ${data.device}.`, 'success');
        loadSettings(); // Reload to refresh Last Connection Test
      } else {
        setTestResult({ success: false, message: data.message || 'Token tidak valid atau device tidak aktif.' });
        onAddLog(`Uji koneksi WhatsApp gagal: ${data.message || 'Respons server tidak valid'}`, 'warn');
      }
    } catch (err: any) {
      setTestResult({ success: false, message: `Kesalahan Jaringan: ${err.message || err}` });
    } finally {
      setTestSending(false);
    }
  };

  // Clear Logs
  const handleClearLogs = async () => {
    if (!window.confirm('Apakah Anda yakin ingin menghapus seluruh log notifikasi WhatsApp?')) return;
    try {
      const res = await fetch('/api/whatsapp/logs/clear', { method: 'POST' });
      if (res.ok) {
        setLogs([]);
        onAddLog('Log WhatsApp berhasil dibersihkan.', 'info');
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Send Test Message
  const handleSendTestMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testPhone.trim()) {
      alert('Masukkan nomor WhatsApp tujuan tes terlebih dahulu.');
      return;
    }
    setTestSending(true);
    setTestResult(null);

    const testMsg = `🔧 PT. PETROCENTRAL CMMS\n\nTEST CONNECTION\n\nKoneksi WhatsApp Gateway via Fonnte API Berhasil Terhubung!\n\nUser: ${currentUser.full_name}\nRole: ${currentUser.role}\nDate: ${new Date().toLocaleString('id-ID')}\nStatus: ONLINE`;

    try {
      const res = await fetch('/api/whatsapp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trigger: 'Test Connection',
          message: testMsg,
          targetNumbers: testPhone.trim(),
          recipientNames: `Test Target (${testPhone.trim()})`
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setTestResult({ success: true, message: 'Pesan tes terkirim sukses! Silakan periksa WhatsApp Anda.' });
        onAddLog(`Pesan uji coba WhatsApp berhasil dikirim ke ${testPhone}`, 'success');
        loadSettings(); // refresh logs
      } else {
        const errorMsg = data.message || 'Gagal mengirim pesan uji coba.';
        setTestResult({ success: false, message: `Gagal: ${errorMsg}` });
        onAddLog(`Gagal mengirim WhatsApp tes ke ${testPhone}: ${errorMsg}`, 'warn');
        loadSettings();
      }
    } catch (err: any) {
      setTestResult({ success: false, message: `Kesalahan Jaringan: ${err.message || err}` });
    } finally {
      setTestSending(false);
    }
  };

  // Format Connection Status Label
  const getConnectionStatusInfo = () => {
    if (!hasToken) {
      return { label: 'Not Configured', color: 'text-rose-500 bg-rose-50 border-rose-100', icon: '🔴' };
    }
    switch (fonnteDeviceStatus) {
      case 'connect':
        return { label: 'Connected', color: 'text-emerald-600 bg-emerald-50 border-emerald-100', icon: '🟢' };
      case 'disconnect':
        return { label: 'Disconnected', color: 'text-amber-600 bg-amber-50 border-amber-100', icon: '🔴' };
      case 'invalid':
        return { label: 'Disconnected (Token Invalid)', color: 'text-rose-600 bg-rose-50 border-rose-100', icon: '🔴' };
      case 'error':
        return { label: 'Error Connecting', color: 'text-rose-600 bg-rose-50 border-rose-100', icon: '⚠️' };
      case 'none':
      default:
        return { label: 'Checking Connection...', color: 'text-slate-500 bg-slate-50 border-slate-100', icon: '🔄' };
    }
  };

  const statusInfo = getConnectionStatusInfo();

  return (
    <div className="space-y-6 max-w-6xl mx-auto px-4 py-2 font-sans">
      
      {/* Header Panel */}
      <div className="bg-gradient-to-r from-indigo-700 via-indigo-800 to-indigo-900 rounded-3xl p-6 text-white shadow-lg relative overflow-hidden">
        <div className="relative z-10 space-y-2">
          <span className="text-[10px] uppercase font-bold bg-indigo-500/35 border border-indigo-400/30 px-3 py-1 rounded-full tracking-wider">
            WhatsApp Gateway Integration
          </span>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight flex items-center gap-2">
            <Settings className="w-6 h-6 text-indigo-300 animate-spin-slow" />
            Pengaturan Notifikasi WhatsApp
          </h2>
          <p className="text-xs sm:text-[13px] text-indigo-100 max-w-2xl leading-relaxed font-medium">
            Konfigurasikan API Fonnte untuk mengirim notifikasi penugasan Work Order (WO), Breakdown darurat, dan peringatan stok suku cadang secara real-time ke Supervisor dan Teknisi PT. Petrocentral.
          </p>
        </div>
        <div className="absolute -right-10 -bottom-10 opacity-10">
          <Send className="w-56 h-56 transform rotate-12 text-white" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Side: Configuration & Test */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* Main Integration Card */}
          <div className="bg-white border border-slate-150 rounded-2xl p-5 shadow-xs space-y-4">
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2 border-b pb-2">
              <Database className="w-4 h-4 text-indigo-500" />
              Status Integrasi WhatsApp
            </h3>

            {loading && !saving ? (
              <div className="py-8 text-center text-xs text-slate-450 flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-indigo-500" /> Memuat data dari Supabase...
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                
                {/* Enabled Toggle - Admin Only */}
                <div className="flex items-center justify-between bg-slate-50 p-3.5 rounded-xl border border-slate-150">
                  <div>
                    <span className="font-bold text-slate-800 block">Status Integrasi</span>
                    <span className="text-[10px] text-slate-400 font-medium leading-relaxed block mt-0.5">
                      {enabled ? 'Aktif (Kirim live WhatsApp)' : 'Simulasi (Hanya simpan logs lokal)'}
                    </span>
                  </div>
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => setEnabled(!enabled)}
                      className="focus:outline-hidden transition active:scale-95 cursor-pointer"
                    >
                      {enabled ? (
                        <ToggleRight className="w-10 h-10 text-emerald-500" />
                      ) : (
                        <ToggleLeft className="w-10 h-10 text-slate-350" />
                      )}
                    </button>
                  ) : (
                    <span className={`px-2.5 py-1 rounded-full text-[9px] font-bold ${
                      enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-650'
                    }`}>
                      {enabled ? 'AKTIF' : 'SIMULASI'}
                    </span>
                  )}
                </div>

                {/* If enabled change needs to be saved */}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={handleSaveSettings}
                    disabled={saving}
                    className="w-full py-2 bg-slate-100 hover:bg-slate-200 disabled:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg font-bold text-[11px] transition active:scale-98 cursor-pointer flex items-center justify-center gap-1"
                  >
                    {saving ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                    Simpan Mode Aktif / Simulasi
                  </button>
                )}

                {/* Secure Fonnte Device Info Card */}
                <div className="bg-slate-50 border border-slate-150 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700 block">Provider:</span>
                    <span className="font-mono font-black text-indigo-700 uppercase tracking-wider bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded text-[10px]">
                      Fonnte
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700 block">Status:</span>
                    <span className={`px-2 py-0.5 rounded text-[10.5px] font-black border flex items-center gap-1 ${statusInfo.color}`}>
                      <span>{statusInfo.icon}</span>
                      <span>{statusInfo.label}</span>
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700 block">Registered Phone Number:</span>
                    <span className="font-mono font-black text-slate-800 text-[11px]">
                      {fonnteDeviceNumber ? `+${fonnteDeviceNumber}` : '—'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700 block">Last Connection Test:</span>
                    <span className="text-slate-650 font-bold font-mono">
                      {lastConnectionTest ? new Date(lastConnectionTest).toLocaleString('id-ID') : 'Belum pernah diuji'}
                    </span>
                  </div>

                  {/* Masked API Token Line */}
                  <div className="flex items-center justify-between border-t border-slate-200 pt-2.5">
                    <span className="font-bold text-slate-700 block">API Token:</span>
                    {isAdmin ? (
                      <div className="flex items-center gap-1 font-mono text-[11px] font-extrabold text-slate-450">
                        <Lock className="w-3 h-3 text-slate-400" />
                        <span>{hasToken ? '**********************' : 'Not Configured'}</span>
                      </div>
                    ) : (
                      <span className="text-slate-400 italic">Hidden for Security</span>
                    )}
                  </div>

                  {fonnteDeviceName && (
                    <div className="text-[10px] text-slate-400 font-bold border-t border-slate-200/60 pt-2 flex justify-between">
                      <span>Quota: {fonnteQuota} messages</span>
                      <span>Expiry: {fonnteExpired}</span>
                    </div>
                  )}
                </div>

                {/* If no token exists at all */}
                {!hasToken && (
                  <div className="p-3.5 bg-rose-50 border border-rose-150 text-rose-800 rounded-xl flex gap-2 items-start">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-black text-[11px] block">No Fonnte API Token configured.</span>
                      <p className="text-[10px] font-medium leading-relaxed text-rose-600 mt-0.5">
                        {isAdmin 
                          ? 'Silakan klik tombol "Ubah Token" di bawah untuk mengatur Fonnte API Token Anda pertama kali.' 
                          : 'Hubungi administrator sistem Anda untuk mengonfigurasi token API Fonnte.'}
                      </p>
                    </div>
                  </div>
                )}

                {/* Admin Management Actions */}
                {isAdmin && (
                  <div className="flex gap-2 border-t pt-3">
                    <button
                      type="button"
                      onClick={handleTestConnection}
                      disabled={testSending || !hasToken}
                      className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white border border-emerald-700/10 rounded-lg font-bold transition active:scale-98 cursor-pointer flex items-center justify-center gap-1"
                    >
                      {testSending ? <RefreshCw className="w-3 animate-spin" /> : <Server className="w-3.5 h-3.5" />}
                      Test Connection
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditingToken(true);
                        setTempTokenInput('');
                      }}
                      className="flex-1 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg font-bold transition active:scale-98 cursor-pointer flex items-center justify-center gap-1"
                    >
                      <Key className="w-3.5 h-3.5" />
                      Change Token
                    </button>
                  </div>
                )}

              </div>
            )}
          </div>

          {/* Edit Token Drawer / Overlay Popup (Admin only) */}
          <AnimatePresence>
            {isEditingToken && isAdmin && (
              <div className="bg-white border border-indigo-150 rounded-2xl p-5 shadow-md space-y-4 border-l-4 border-l-indigo-600">
                <div className="space-y-1">
                  <span className="text-[10px] uppercase font-bold text-indigo-600 tracking-wider flex items-center gap-1">
                    <Unlock className="w-3.5 h-3.5" />
                    UBAH TOKEN FONNTE (SECURE SUPABASE)
                  </span>
                  <p className="text-[10px] text-slate-400 leading-normal">
                    Token dienkripsi menggunakan standar AES-256-CBC sebelum disimpan secara permanen di database Supabase global.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 block">Fonnte API Token Baru *</label>
                  <input
                    type="password"
                    placeholder="Masukkan Token Fonnte API asli..."
                    value={tempTokenInput}
                    onChange={(e) => setTempTokenInput(e.target.value)}
                    className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:ring-1 focus:ring-indigo-500 focus:outline-hidden font-mono"
                    required
                  />
                  <span className="text-[9px] text-slate-400 block font-medium">
                    Token ini TIDAK akan disimpan di browser (localStorage/React state) melainkan langsung diunggah ke Supabase.
                  </span>
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleSaveToken}
                    disabled={saving}
                    className="flex-1 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-xs cursor-pointer flex items-center justify-center gap-1"
                  >
                    {saving && <RefreshCw className="w-3 animate-spin" />}
                    Simpan ke Supabase
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditingToken(false)}
                    className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg font-bold text-xs cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}
          </AnimatePresence>

          {/* 2. Test WhatsApp Send Message Form (Available only if token configured) */}
          {hasToken && (
            <div className="bg-white border border-slate-150 rounded-2xl p-5 shadow-xs space-y-4">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2 border-b pb-2">
                <Phone className="w-4 h-4 text-emerald-500" />
                Kirim Pesan Tes WhatsApp
              </h3>

              <form onSubmit={handleSendTestMessage} className="space-y-4 text-xs">
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 block">Nomor WhatsApp Tes *</label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-slate-400 font-bold font-mono">+</span>
                    <input
                      type="text"
                      placeholder="Contoh: 6281234567890 (Gunakan format 62)"
                      value={testPhone}
                      onChange={(e) => setTestPhone(e.target.value)}
                      className="w-full text-xs pl-6 pr-3 py-2.5 border border-slate-200 rounded-xl focus:ring-1 focus:ring-indigo-500 focus:outline-hidden font-mono"
                      required
                    />
                  </div>
                  <span className="text-[10px] text-slate-450 leading-relaxed block font-medium mt-1">
                    Masukkan nomor WhatsApp penerima tes dengan format kode negara (62 untuk Indonesia) tanpa spasi atau tanda +.
                  </span>
                </div>

                {/* Action Button */}
                <button
                  type="submit"
                  disabled={testSending || loading}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white rounded-xl font-bold text-xs shadow-xs hover:shadow-md transition active:scale-98 cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {testSending ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Mengirim Uji Coba...
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      Kirim Pesan Tes
                    </>
                  )}
                </button>

                {/* Result Notice */}
                <AnimatePresence mode="wait">
                  {testResult && (
                    <motion.div
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -5 }}
                      className={`p-3 rounded-xl border flex gap-2.5 items-start ${
                        testResult.success
                          ? 'bg-emerald-50 border-emerald-100 text-emerald-800'
                          : 'bg-red-50 border-red-100 text-red-800'
                      }`}
                    >
                      {testResult.success ? (
                        <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      )}
                      <div className="text-[10.5px]">
                        <span className="font-bold block">{testResult.success ? 'Koneksi Berhasil' : 'Koneksi Gagal'}</span>
                        <p className="mt-0.5 font-semibold text-slate-600 leading-normal">{testResult.message}</p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </form>
            </div>
          )}

        </div>

        {/* Right Side: Logs Monitoring */}
        <div className="lg:col-span-7 space-y-6">
          
          <div className="bg-white border border-slate-150 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                <Activity className="w-4 h-4 text-indigo-500 animate-pulse" />
                Riwayat Log Notifikasi ({logs.length})
              </h3>
              
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={loadSettings}
                  disabled={loading}
                  className="p-1.5 hover:bg-slate-100 text-slate-500 rounded-lg transition"
                  title="Refresh Logs"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={handleClearLogs}
                  disabled={logs.length === 0}
                  className="p-1.5 hover:bg-red-50 text-red-500 rounded-lg transition disabled:opacity-40"
                  title="Clear Logs"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Logs list */}
            <div className="max-h-[500px] overflow-y-auto pr-1 space-y-3">
              {logs.length === 0 ? (
                <div className="text-center py-12 border border-dashed border-slate-100 rounded-2xl space-y-2">
                  <Clock className="w-8 h-8 text-slate-350 mx-auto" />
                  <p className="text-[11px] text-slate-400 font-bold">Belum ada riwayat pengiriman notifikasi.</p>
                  <p className="text-[10px] text-slate-400 font-medium">Lakukan pengujian koneksi atau buat Work Order untuk memicu notifikasi.</p>
                </div>
              ) : (
                logs.map((log) => {
                  const isSuccess = log.status === 'Success';
                  const isSimulated = log.status.startsWith('Simulated');
                  const isError = log.status.startsWith('Failed') || log.status.startsWith('Error');
                  
                  return (
                    <div 
                      key={log.id} 
                      className="border border-slate-150 rounded-xl p-3.5 space-y-2 text-xs bg-slate-50/40 hover:bg-slate-50 transition"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="space-y-0.5">
                          <span className="font-extrabold text-slate-800 block text-[11px]">
                            {log.trigger}
                          </span>
                          <span className="text-[9px] text-slate-400 font-bold block font-mono">
                            {new Date(log.timestamp).toLocaleString('id-ID')}
                          </span>
                        </div>

                        {/* Status tag */}
                        <span className={`px-2 py-0.5 rounded text-[9.5px] font-black uppercase tracking-wider border ${
                          isSuccess 
                            ? 'bg-emerald-50 text-emerald-600 border-emerald-100'
                            : isSimulated
                            ? 'bg-blue-50 text-blue-600 border-blue-100'
                            : 'bg-red-50 text-red-600 border-red-100'
                        }`}>
                          {log.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-12 gap-1 text-[10.5px] border-t border-slate-150/50 pt-2 font-sans">
                        <span className="col-span-3 text-slate-400 font-bold">Penerima:</span>
                        <span className="col-span-9 text-slate-755 font-bold truncate">
                          {log.recipients}
                        </span>
                        
                        <span className="col-span-3 text-slate-400 font-bold mt-1">Isi Pesan:</span>
                        <div className="col-span-9 text-slate-650 bg-white border p-2 rounded-lg font-mono text-[9px] whitespace-pre-wrap mt-1 leading-relaxed max-h-36 overflow-y-auto">
                          {log.message}
                        </div>

                        {log.details && (
                          <>
                            <span className="col-span-3 text-slate-400 font-bold mt-1">Detail:</span>
                            <span className="col-span-9 text-[10px] font-semibold text-slate-500 mt-1 italic leading-tight block">
                              {log.details}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

          </div>

        </div>

      </div>

    </div>
  );
}
