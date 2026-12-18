import React from 'react';
import { ShieldAlert, Phone, LogOut, Lock, AlertOctagon } from 'lucide-react';
import { UserSession } from '../types/auth';

interface BlockedUserNoticeProps {
  user: UserSession | null;
  onLogout: () => void;
  reason?: string;
  isMasterLock?: boolean;
}

export const BlockedUserNotice: React.FC<BlockedUserNoticeProps> = ({
  user,
  onLogout,
  reason,
  isMasterLock,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 backdrop-blur-md p-4 animate-in fade-in">
      <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-8 text-center border-4 border-rose-500 overflow-hidden relative">
        {/* Glow circle */}
        <div className="w-20 h-20 bg-rose-100 rounded-full flex items-center justify-center mx-auto mb-5 border-2 border-rose-300 shadow-inner">
          {isMasterLock ? (
            <Lock className="w-10 h-10 text-rose-600 animate-pulse" />
          ) : (
            <AlertOctagon className="w-10 h-10 text-rose-600 animate-pulse" />
          )}
        </div>

        <h3 className="text-xl font-black text-slate-900 tracking-tight">
          {isMasterLock ? 'सिस्टम मेंटेनेंस / लॉक है' : 'खाता सस्पेंड / ब्लॉक है'}
        </h3>
        <p className="text-xs font-semibold text-rose-600 mt-1 uppercase tracking-wider">
          {isMasterLock ? 'SYSTEM TEMPORARILY LOCKED BY ADMIN' : 'ACCESS REVOKED BY ADMINISTRATOR'}
        </p>

        <div className="mt-4 p-4 bg-rose-50 rounded-2xl border border-rose-200 text-slate-800 text-xs leading-relaxed text-left">
          {isMasterLock ? (
            <p>
              एडमिन द्वारा पूरे सिस्टम को कुछ समय के लिए लॉक कर दिया गया है। जब तक एडमिन द्वारा लॉक
              नहीं हटाया जाता, केवल मुख्य एडमिन ही लॉगिन कर सकते हैं।
            </p>
          ) : (
            <>
              <p className="font-semibold text-rose-900 mb-1">
                प्रिय {user?.name || 'यूजर'} ({user?.mobile || ''}):
              </p>
              <p>
                आपका एक्सेस एडमिन द्वारा बंद कर दिया गया है।
                {reason ? ` कारण: ${reason}।` : ''} आप वर्तमान में कोई डिज़ाइन या क्वोटेशन नहीं बना
                सकते।
              </p>
            </>
          )}
        </div>

        {/* Contact Admin */}
        <div className="mt-5 p-4 bg-slate-50 rounded-2xl border border-slate-200 text-left">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
            एडमिन से संपर्क करें (Contact Admin):
          </div>
          <div className="text-sm font-bold text-slate-900">SHRI BALAJI TRADERS</div>
          <a
            href="tel:9212244464"
            className="mt-2 inline-flex items-center gap-2 px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-xl text-xs font-bold border border-blue-200 transition-colors"
          >
            <Phone className="w-3.5 h-3.5 text-blue-600" />
            कॉल करें: +91 9212244464
          </a>
        </div>

        {/* Logout button */}
        <div className="mt-6">
          <button
            onClick={onLogout}
            className="w-full py-3 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            लॉगआउट करें (Logout)
          </button>
        </div>
      </div>
    </div>
  );
};
