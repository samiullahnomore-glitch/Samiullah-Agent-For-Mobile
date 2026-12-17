import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { Ban, CheckCircle2, ShieldAlert, UserCheck } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { UserAccountProfile } from '../types/userProfile';

interface AdminPanelProps {
  currentAdminUid: string;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({ currentAdminUid }) => {
  const [users, setUsers] = useState<UserAccountProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [reasonMap, setReasonMap] = useState<Record<string, string>>({});
  const [busyUid, setBusyUid] = useState<string | null>(null);

  useEffect(() => {
    const q = query(collection(db, 'users'), limit(50));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => d.data() as UserAccountProfile);
        setUsers(list);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'users');
      }
    );
    return unsubscribe;
  }, []);

  const handleToggleBan = async (target: UserAccountProfile, shouldBan: boolean) => {
    setBusyUid(target.uid);
    const docPath = `users/${target.uid}`;
    const customReason = (reasonMap[target.uid] || '').trim().slice(0, 200);
    try {
      await updateDoc(doc(db, 'users', target.uid), {
        isBanned: shouldBan,
        banReason: shouldBan
          ? customReason || 'Your account has been banned by an administrator.'
          : '',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, docPath);
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-display text-2xl font-semibold text-slate-900">
          Admin User Ban & Notification Control
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Ban any user from here — or set{' '}
          <code className="font-mono text-xs">isBanned: true</code> in the Firebase Console{' '}
          <code className="font-mono text-xs">users</code> collection. The user immediately
          receives an <strong>Account Banned</strong> notification screen.
        </p>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Loading registered users...
        </div>
      ) : users.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          No registered users yet.
        </div>
      ) : (
        <div className="space-y-3">
          {users.map((u) => {
            const isSelf = u.uid === currentAdminUid;
            const banned = Boolean(u.isBanned);
            return (
              <div
                key={u.uid}
                className={`rounded-xl border bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${
                  banned ? 'border-rose-200 bg-rose-50/30' : 'border-slate-200'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-slate-900">
                      {u.displayName}
                    </span>
                    {isSelf && (
                      <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                        You (Admin)
                      </span>
                    )}
                    {banned ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                        <Ban size={11} /> Banned
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                        <CheckCircle2 size={11} /> Active
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-600 font-mono truncate">
                    {u.email} · {u.phoneNumber}
                  </div>
                  {banned && u.banReason && (
                    <div className="text-xs text-rose-700 flex items-center gap-1">
                      <ShieldAlert size={12} /> Reason: {u.banReason}
                    </div>
                  )}
                </div>

                {!isSelf && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!banned && (
                      <input
                        type="text"
                        maxLength={120}
                        value={reasonMap[u.uid] || ''}
                        onChange={(e) =>
                          setReasonMap((prev) => ({ ...prev, [u.uid]: e.target.value }))
                        }
                        placeholder="Ban reason (optional)"
                        className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                      />
                    )}
                    {banned ? (
                      <button
                        type="button"
                        disabled={busyUid === u.uid}
                        onClick={() => handleToggleBan(u, false)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <UserCheck size={13} />
                        Unban Account
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyUid === u.uid}
                        onClick={() => handleToggleBan(u, true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                      >
                        <Ban size={13} />
                        Ban Account
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
