import React, { useState, useEffect } from 'react';
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserX,
  UserCheck,
  RefreshCw,
  Search,
  KeyRound,
  Trash2,
  Lock,
  Unlock,
  AlertTriangle,
  Users,
  CheckCircle2,
  Clock,
  Phone,
  Calendar,
  X,
  Database,
  FileSpreadsheet,
} from 'lucide-react';
import { authService } from '../utils/authService';
import { UserProfile, AdminSystemStatus } from '../types/auth';

interface AdminPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  adminSecret: string;
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  isOpen,
  onClose,
  adminSecret,
}) => {
  const [loading, setLoading] = useState(false);
  const [systemStatus, setSystemStatus] = useState<AdminSystemStatus | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'blocked'>('all');
  const [actionMsg, setActionMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Password edit modal state
  const [editingPasswordUser, setEditingPasswordUser] = useState<UserProfile | null>(null);
  const [newPasswordVal, setNewPasswordVal] = useState('');

  const loadData = async () => {
    setLoading(true);
    setActionMsg(null);
    const result = await authService.getAdminUsers(adminSecret);
    setLoading(false);
    if (result.success && result.data) {
      setSystemStatus(result.data);
    } else {
      setActionMsg({ text: result.error || 'डेटा लोड करने में विफल', type: 'error' });
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Toggle user block
  const handleToggleBlock = async (user: UserProfile) => {
    const willBlock = !user.isBlocked;
    const confirmText = willBlock
      ? `क्या आप सचमुच ${user.name} (${user.mobile}) का एक्सेस बंद (BLOCK) करना चाहते हैं? इसके बाद वह ऐप का उपयोग नहीं कर पाएंगे।`
      : `क्या आप ${user.name} (${user.mobile}) का एक्सेस पुनः चालू (UNBLOCK) करना चाहते हैं?`;

    if (!window.confirm(confirmText)) return;

    setLoading(true);
    const result = await authService.toggleUserBlock(
      user.mobile,
      willBlock,
      willBlock ? 'Admin द्वारा ब्लॉक किया गया' : '',
      adminSecret
    );
    setLoading(false);

    if (result.success) {
      setActionMsg({
        text: willBlock
          ? `${user.name} (${user.mobile}) का एक्सेस सफलतापूर्वक बंद कर दिया गया है।`
          : `${user.name} (${user.mobile}) का एक्सेस पुनः चालू कर दिया गया है।`,
        type: 'success',
      });
      loadData();
    } else {
      setActionMsg({ text: result.error || 'कार्रवाई विफल', type: 'error' });
    }
  };

  // Toggle Emergency Master Lock
  const handleToggleMasterLock = async () => {
    if (!systemStatus) return;
    const nextState = !systemStatus.masterLock;
    const confirmText = nextState
      ? '⚠️ चेतावनी: क्या आप पूरे सिस्टम को लॉक करना चाहते हैं? कोई भी सामान्य यूजर लॉगिन या काम नहीं कर पाएगा (सिर्फ आप एडमिन के रूप में एक्सेस कर पाएंगे)।'
      : 'क्या आप मास्टर लॉक हटाकर सभी सामान्य यूजर्स के लिए सिस्टम सामान्य रूप से चालू करना चाहते हैं?';

    if (!window.confirm(confirmText)) return;

    setLoading(true);
    const result = await authService.toggleMasterLock(nextState, adminSecret);
    setLoading(false);

    if (result.success) {
      setActionMsg({
        text: nextState
          ? 'मास्टर लॉक चालू: अब कोई भी यूजर ऐप नहीं चला सकता!'
          : 'मास्टर लॉक बंद: सभी यूजर्स सामान्य रूप से ऐप चला सकते हैं।',
        type: 'success',
      });
      loadData();
    } else {
      setActionMsg({ text: result.error || 'मास्टर लॉक बदलने में विफल', type: 'error' });
    }
  };

  // Reset user password
  const handleSavePassword = async () => {
    if (!editingPasswordUser || !newPasswordVal.trim()) return;
    setLoading(true);
    const result = await authService.resetUserPassword(
      editingPasswordUser.mobile,
      newPasswordVal.trim(),
      adminSecret
    );
    setLoading(false);
    if (result.success) {
      setActionMsg({
        text: `${editingPasswordUser.name} का पासवर्ड बदलकर "${newPasswordVal}" कर दिया गया है।`,
        type: 'success',
      });
      setEditingPasswordUser(null);
      setNewPasswordVal('');
      loadData();
    } else {
      setActionMsg({ text: result.error || 'पासवर्ड बदलने में विफल', type: 'error' });
    }
  };

  // Delete user
  const handleDeleteUser = async (user: UserProfile) => {
    if (
      !window.confirm(
        `⚠️ क्या आप सचमुच ${user.name} (${user.mobile}) का अकाउंट और डेटा पूरी तरह डिलीट करना चाहते हैं? यह वापस नहीं लाया जा सकता!`
      )
    )
      return;

    setLoading(true);
    const result = await authService.deleteUser(user.mobile, adminSecret);
    setLoading(false);

    if (result.success) {
      setActionMsg({ text: `${user.name} को सफलतापूर्वक डिलीट कर दिया गया है।`, type: 'success' });
      loadData();
    } else {
      setActionMsg({ text: result.error || 'डिलीट करने में विफल', type: 'error' });
    }
  };

  const usersList = systemStatus?.users || [];
  const filteredUsers = usersList.filter((u) => {
    const matchesSearch =
      u.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.mobile.includes(searchTerm);
    if (!matchesSearch) return false;
    if (statusFilter === 'active') return !u.isBlocked;
    if (statusFilter === 'blocked') return u.isBlocked;
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-3 md:p-6 animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl h-[92vh] max-h-[850px] overflow-hidden border border-slate-300 flex flex-col">
        {/* Top Header */}
        <div className="bg-gradient-to-r from-amber-700 via-slate-900 to-indigo-950 text-white px-6 py-4 flex items-center justify-between shrink-0 shadow-md">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold tracking-tight">MASTER ADMIN CONTROL PANEL</h2>
                <span className="bg-amber-400 text-slate-950 text-[10px] font-black uppercase px-2 py-0.5 rounded-sm">
                  Super Admin
                </span>
              </div>
              <p className="text-slate-300 text-xs font-medium">
                यूजर प्रबंधन व एक्सेस कंट्रोल • "जिसे चाहूं उसका एक्सेस चालू या बंद करूं"
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={loadData}
              disabled={loading}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
              title="डेटा रीफ्रेश करें"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">रीफ्रेश</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg bg-white/10 hover:bg-rose-600 text-white transition-colors"
              title="बंद करें"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Action message banner */}
        {actionMsg && (
          <div
            className={`px-6 py-2.5 text-xs font-semibold flex items-center justify-between ${
              actionMsg.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-b border-emerald-200'
                : 'bg-rose-50 text-rose-800 border-b border-rose-200'
            }`}
          >
            <span>{actionMsg.text}</span>
            <button
              onClick={() => setActionMsg(null)}
              className="text-slate-400 hover:text-slate-600 font-bold"
            >
              ✕
            </button>
          </div>
        )}

        {/* Master Lock Banner & Stats Cards */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 grid grid-cols-1 md:grid-cols-4 gap-3 shrink-0">
          {/* Master Lock Box */}
          <div
            className={`p-3.5 rounded-xl border flex flex-col justify-between ${
              systemStatus?.masterLock
                ? 'bg-rose-50 border-rose-300 text-rose-900 shadow-xs'
                : 'bg-white border-slate-200 shadow-xs'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                इमरजेंसी मास्टर लॉक
              </span>
              {systemStatus?.masterLock ? (
                <Lock className="w-4 h-4 text-rose-600" />
              ) : (
                <Unlock className="w-4 h-4 text-emerald-600" />
              )}
            </div>
            <div className="flex items-center justify-between">
              <div>
                <div
                  className={`text-sm font-black ${
                    systemStatus?.masterLock ? 'text-rose-700' : 'text-emerald-700'
                  }`}
                >
                  {systemStatus?.masterLock ? '🔒 सभी यूजर्स बंद हैं' : '🔓 सामान्य चालू'}
                </div>
                <div className="text-[10px] text-slate-500">
                  {systemStatus?.masterLock
                    ? 'सिर्फ आप एडमिन एक्सेस कर सकते हैं'
                    : 'सभी रजिस्टर्ड यूजर्स चालू हैं'}
                </div>
              </div>
              <button
                onClick={handleToggleMasterLock}
                disabled={loading}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all shadow-xs ${
                  systemStatus?.masterLock
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'bg-rose-600 hover:bg-rose-700 text-white'
                }`}
              >
                {systemStatus?.masterLock ? 'सबको खोलें' : 'सबका बंद करें'}
              </button>
            </div>
          </div>

          {/* Stat 1: Total Users */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                कुल रजिस्टर्ड यूजर्स
              </p>
              <h3 className="text-2xl font-black text-slate-800 mt-0.5">
                {systemStatus?.totalUsers || 0}
              </h3>
              <p className="text-[10px] text-slate-400 mt-0.5">सभी लिंक से जुड़े खाते</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
          </div>

          {/* Stat 2: Active Users */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                सक्रिय (Active) यूजर्स
              </p>
              <h3 className="text-2xl font-black text-emerald-600 mt-0.5">
                {systemStatus?.activeUsers || 0}
              </h3>
              <p className="text-[10px] text-emerald-600 font-medium mt-0.5">काम करने की अनुमति प्राप्त</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <UserCheck className="w-5 h-5" />
            </div>
          </div>

          {/* Stat 3: Blocked Users */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                ब्लॉक (Blocked) यूजर्स
              </p>
              <h3 className="text-2xl font-black text-rose-600 mt-0.5">
                {systemStatus?.blockedUsers || 0}
              </h3>
              <p className="text-[10px] text-rose-600 font-medium mt-0.5">जिनका एक्सेस रोका गया है</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <UserX className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="px-6 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="नाम या मोबाइल नंबर से खोजें..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500 font-medium">फ़िल्टर:</span>
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-2.5 py-1 rounded-md font-bold ${
                statusFilter === 'all'
                  ? 'bg-slate-800 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              सभी ({usersList.length})
            </button>
            <button
              onClick={() => setStatusFilter('active')}
              className={`px-2.5 py-1 rounded-md font-bold ${
                statusFilter === 'active'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              सक्रिय ({systemStatus?.activeUsers || 0})
            </button>
            <button
              onClick={() => setStatusFilter('blocked')}
              className={`px-2.5 py-1 rounded-md font-bold ${
                statusFilter === 'blocked'
                  ? 'bg-rose-600 text-white'
                  : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
              }`}
            >
              ब्लॉक्ड ({systemStatus?.blockedUsers || 0})
            </button>
          </div>
        </div>

        {/* Users Table */}
        <div className="flex-1 overflow-auto p-4 md:p-6 bg-slate-100">
          {filteredUsers.length === 0 ? (
            <div className="bg-white rounded-xl p-12 text-center border border-slate-200 shadow-xs">
              <Users className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <h4 className="text-sm font-bold text-slate-700">कोई यूजर नहीं मिला</h4>
              <p className="text-xs text-slate-400 mt-1">
                {searchTerm
                  ? 'सर्च क्वेरी से मेल खाने वाला कोई अकाउंट नहीं है।'
                  : 'अभी तक किसी यूजर ने रजिस्टर नहीं किया है।'}
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                    <th className="py-3 px-4">यूजर का नाम व मोबाइल</th>
                    <th className="py-3 px-4">पासवर्ड</th>
                    <th className="py-3 px-4">क्लाउड डेटा</th>
                    <th className="py-3 px-4">रजिस्ट्रेशन तिथि</th>
                    <th className="py-3 px-4">स्थिति (Status)</th>
                    <th className="py-3 px-4 text-right">एडमिन एक्शन (कंट्रोल)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => {
                    return (
                      <tr
                        key={u.id}
                        className={`hover:bg-slate-50/80 transition-colors ${
                          u.isBlocked ? 'bg-rose-50/40' : ''
                        }`}
                      >
                        {/* Name & Mobile */}
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900 text-sm">{u.name}</div>
                          <div className="flex items-center gap-1.5 text-slate-500 font-mono text-[11px] mt-0.5">
                            <Phone className="w-3 h-3 text-slate-400" />
                            {u.mobile}
                          </div>
                        </td>

                        {/* Password */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-mono bg-slate-100 px-2 py-0.5 rounded-sm border border-slate-200 text-slate-700 font-semibold">
                              {u.password || '—'}
                            </span>
                            <button
                              onClick={() => {
                                setEditingPasswordUser(u);
                                setNewPasswordVal(u.password || '');
                              }}
                              className="text-blue-600 hover:text-blue-800 text-[11px] font-bold underline"
                              title="पासवर्ड बदलें"
                            >
                              बदलें
                            </button>
                          </div>
                        </td>

                        {/* Cloud Data / Projects Count */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2 text-slate-600">
                            <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-700 px-2 py-0.5 rounded-sm font-semibold text-[11px]">
                              <Database className="w-3 h-3" />
                              {u.customersCount || 0} ग्राहक
                            </span>
                            <span className="inline-flex items-center gap-1 bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-sm font-semibold text-[11px]">
                              <FileSpreadsheet className="w-3 h-3" />
                              {u.designsCount || 0} डिजाइन्स
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            लॉगिन गणना: {u.totalLogins || 1} बार
                          </div>
                        </td>

                        {/* Reg Date */}
                        <td className="py-3.5 px-4 text-slate-500 text-[11px]">
                          <div>{new Date(u.createdAt).toLocaleDateString('hi-IN')}</div>
                          <div className="text-[10px] text-slate-400">
                            {new Date(u.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </td>

                        {/* Status Badge */}
                        <td className="py-3.5 px-4">
                          {u.isBlocked ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                              <UserX className="w-3 h-3 text-rose-600" />
                              BLOCKED (बंद)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                              <UserCheck className="w-3 h-3 text-emerald-600" />
                              ACTIVE (चालू)
                            </span>
                          )}
                        </td>

                        {/* Action buttons */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {u.isBlocked ? (
                              <button
                                onClick={() => handleToggleBlock(u)}
                                disabled={loading}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs shadow-xs transition-colors flex items-center gap-1"
                                title="यूजर का एक्सेस पुनः चालू करें"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                चालू करें (Unblock)
                              </button>
                            ) : (
                              <button
                                onClick={() => handleToggleBlock(u)}
                                disabled={loading}
                                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-xs shadow-xs transition-colors flex items-center gap-1"
                                title="यूजर का एक्सेस तुरंत बंद करें"
                              >
                                <UserX className="w-3.5 h-3.5" />
                                बंद करें (Block)
                              </button>
                            )}

                            <button
                              onClick={() => handleDeleteUser(u)}
                              disabled={loading}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                              title="यूजर अकाउंट डिलीट करें"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Bottom Help / Admin Info Footer */}
        <div className="px-6 py-3 bg-white border-t border-slate-200 text-xs text-slate-600 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-slate-500">
            <ShieldCheck className="w-4 h-4 text-amber-600" />
            <span>
              जब आप किसी यूजर को <strong>Block</strong> करेंगे, तो वह तुरंत ऐप में आगे कुछ नहीं कर
              पाएगा और उसकी स्क्रीन पर ब्लॉक सूचना दिखेगी।
            </span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-lg text-xs"
          >
            बंद करें (Close)
          </button>
        </div>
      </div>

      {/* Password Edit Mini Modal */}
      {editingPasswordUser && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="bg-white rounded-xl shadow-xl p-5 max-w-sm w-full border border-slate-200 animate-in zoom-in-95">
            <h4 className="text-sm font-bold text-slate-800 mb-1">
              {editingPasswordUser.name} का पासवर्ड बदलें
            </h4>
            <p className="text-xs text-slate-500 mb-3">मोबाइल: {editingPasswordUser.mobile}</p>
            <input
              type="text"
              value={newPasswordVal}
              onChange={(e) => setNewPasswordVal(e.target.value)}
              placeholder="नया पासवर्ड दर्ज करें"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm mb-4 font-mono font-bold"
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setEditingPasswordUser(null)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg font-medium"
              >
                रद्द करें
              </button>
              <button
                onClick={handleSavePassword}
                disabled={loading || !newPasswordVal.trim()}
                className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg disabled:opacity-50"
              >
                सेव करें
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
