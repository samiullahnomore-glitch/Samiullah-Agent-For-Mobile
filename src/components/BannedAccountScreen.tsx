import React from 'react';
import { signOut } from 'firebase/auth';
import { Ban, LogOut, ShieldAlert } from 'lucide-react';
import { auth } from '../firebase';

interface BannedAccountScreenProps {
  email: string;
  banReason?: string;
}

export const BannedAccountScreen: React.FC<BannedAccountScreenProps> = ({
  email,
  banReason,
}) => {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 sm:p-8 shadow-sm space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-rose-100 text-rose-600 shrink-0">
            <Ban size={24} />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-rose-900">
              Account Banned
            </h1>
            <p className="text-xs text-rose-700 font-medium">
              Notification: Your account has been banned
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 space-y-2 text-xs text-rose-900 leading-relaxed">
          <div className="flex items-center gap-1.5 font-semibold">
            <ShieldAlert size={15} className="text-rose-600 shrink-0" />
            <span>Your account has been banned by an administrator in Firebase.</span>
          </div>
          <p className="text-rose-800">
            Account: <span className="font-mono font-semibold">{email}</span>
          </p>
          <p className="text-rose-800">
            Reason:{' '}
            <span className="font-semibold">
              {banReason?.trim() || 'An administrator has restricted access to this account.'}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => signOut(auth)}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800 transition-colors"
        >
          <LogOut size={16} />
          Sign Out / Switch Account
        </button>
      </div>
    </div>
  );
};
