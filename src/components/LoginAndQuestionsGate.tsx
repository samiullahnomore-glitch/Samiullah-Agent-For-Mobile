import React, { useState } from 'react';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  Lock,
  LogOut,
  ShieldCheck,
  Smartphone,
  UserCheck,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  PRIMARY_USE_GOALS,
  SECURITY_QUESTIONS,
  type PreferredLanguage,
  type SafetyConfirmMode,
  type UserAccountProfile,
} from '../types/userProfile';

interface LoginAndQuestionsGateProps {
  user: User | null;
  existingProfile: UserAccountProfile | null;
  isEditing?: boolean;
  onCompleted: (profile: UserAccountProfile) => void;
  onCancelEdit?: () => void;
}

export const LoginAndQuestionsGate: React.FC<LoginAndQuestionsGateProps> = ({
  user,
  existingProfile,
  isEditing = false,
  onCompleted,
  onCancelEdit,
}) => {
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState(
    existingProfile?.displayName || user?.displayName || ''
  );
  const [preferredLanguage, setPreferredLanguage] = useState<PreferredLanguage>(
    existingProfile?.preferredLanguage || 'roman_urdu'
  );
  const [securityQuestion, setSecurityQuestion] = useState(
    existingProfile?.securityQuestion || SECURITY_QUESTIONS[0]
  );
  const [securityAnswer, setSecurityAnswer] = useState(
    existingProfile?.securityAnswer || ''
  );
  const [showAnswer, setShowAnswer] = useState(false);
  const [favoriteContact, setFavoriteContact] = useState(
    existingProfile?.favoriteContact || 'Abdullah'
  );
  const [safetyConfirmMode, setSafetyConfirmMode] = useState<SafetyConfirmMode>(
    existingProfile?.safetyConfirmMode || 'always_ask'
  );
  const [primaryUseGoal, setPrimaryUseGoal] = useState(
    existingProfile?.primaryUseGoal || PRIMARY_USE_GOALS[0]
  );

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Google Sign-In failed. Please try again.';
      setAuthError(message);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSaveQuestions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormError(null);

    const cleanName = displayName.trim().slice(0, 80);
    const cleanQuestion = securityQuestion.trim().slice(0, 120);
    const cleanAnswer = securityAnswer.trim().slice(0, 120);
    const cleanContact = favoriteContact.trim().slice(0, 60);
    const cleanGoal = primaryUseGoal.trim().slice(0, 120);

    if (cleanName.length < 1) {
      setFormError('Apna naam zaroor likhein (Question 1).');
      return;
    }
    if (cleanAnswer.length < 1) {
      setFormError('Security sawal ka jawab zaroor likhein (Question 3).');
      return;
    }
    if (cleanContact.length < 1) {
      setFormError('Apna favorite WhatsApp/Call contact likhein (Question 4).');
      return;
    }

    const userEmail = user.email || '';
    if (!userEmail) {
      setFormError('Verified Google email required hai.');
      return;
    }

    setSaving(true);
    const docPath = `users/${user.uid}`;
    try {
      if (existingProfile) {
        const updates = {
          displayName: cleanName,
          preferredLanguage,
          securityQuestion: cleanQuestion,
          securityAnswer: cleanAnswer,
          favoriteContact: cleanContact,
          safetyConfirmMode,
          primaryUseGoal: cleanGoal,
          onboardingCompleted: true,
          updatedAt: serverTimestamp(),
        };
        await updateDoc(doc(db, 'users', user.uid), updates);
        onCompleted({
          ...existingProfile,
          ...updates,
        });
      } else {
        const newProfile: UserAccountProfile = {
          uid: user.uid,
          email: userEmail,
          displayName: cleanName,
          preferredLanguage,
          securityQuestion: cleanQuestion,
          securityAnswer: cleanAnswer,
          favoriteContact: cleanContact,
          safetyConfirmMode,
          primaryUseGoal: cleanGoal,
          onboardingCompleted: true,
        };
        await setDoc(doc(db, 'users', user.uid), {
          ...newProfile,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        onCompleted(newProfile);
      }
    } catch (err) {
      handleFirestoreError(
        err,
        existingProfile ? OperationType.UPDATE : OperationType.CREATE,
        docPath
      );
    } finally {
      setSaving(false);
    }
  };

  // STEP 1: LOGIN SCREEN
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-10">
        <div className="mx-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white shrink-0">
              <Smartphone size={20} className="text-blue-400" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900">
                Mobilis Login
              </h1>
              <p className="text-xs text-slate-500">
                Real & Virtual Mobile Automation Agent
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5 text-xs text-slate-700 leading-relaxed">
            <div className="font-semibold text-slate-900 flex items-center gap-1.5">
              <Lock size={14} className="text-blue-600" />
              Account Login & Important Sawal
            </div>
            <p>
              Pehle apne Google account se login karein. Us ke baad aapse 5{' '}
              <strong>Important Sawal</strong> pooche jayenge taake aap ka mobile agent aur
              security settings hamesha save rahein.
            </p>
            <ul className="space-y-1 text-slate-600 pt-1">
              <li className="flex items-center gap-2">
                <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
                <span>Step 1: Secure Google Sign-In</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
                <span>Step 2: 5 Important Sawal (Security & Preferences)</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
                <span>Step 3: Mobilis Control Studio & Android APK</span>
              </li>
            </ul>
          </div>

          {authError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={authLoading}
            onClick={handleGoogleLogin}
            className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors"
          >
            <UserCheck size={17} />
            {authLoading ? 'Signing in...' : 'Continue with Google (Login)'}
          </button>

          <p className="text-center text-[11px] text-slate-500">
            Apka data sirf apke apne verified account me mehfooz rehta hai.
          </p>
        </div>
      </div>
    );
  }

  // STEP 2: IMPORTANT SAWAL (SETUP & SECURITY QUESTIONS)
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-8">
      <div className="mx-auto w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 shrink-0">
              <HelpCircle size={20} />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900">
                Important Sawal (Zaroori Setup & Security)
              </h1>
              <p className="text-xs text-slate-500">
                Signed in as <span className="font-medium text-slate-700">{user.email}</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isEditing && onCancelEdit && (
              <button
                type="button"
                onClick={onCancelEdit}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Wapas Studio
              </button>
            )}
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <LogOut size={13} />
              Logout
            </button>
          </div>
        </div>

        <form onSubmit={handleSaveQuestions} className="space-y-5">
          {/* Q1 */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-900">
              1. Apka Naam / Nickname kya hai? <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g., Samiullah"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Q2 */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-900">
              2. Aap Mobilis ko kis zubaan me commands denge?
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                { id: 'roman_urdu', label: 'Roman Urdu', desc: 'e.g., Abdullah ko msg kro' },
                { id: 'hinglish', label: 'Hinglish', desc: 'Urdu + English mix' },
                { id: 'english', label: 'English', desc: 'Pure English commands' },
              ].map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => setPreferredLanguage(lang.id as PreferredLanguage)}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    preferredLanguage === lang.id
                      ? 'border-blue-600 bg-blue-50 text-blue-950'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="text-xs font-semibold">{lang.label}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{lang.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Q3 */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-950">
              <ShieldCheck size={15} className="text-amber-600" />
              3. Important Security Sawal & Jawab <span className="text-rose-500">*</span>
            </div>
            <select
              value={securityQuestion}
              onChange={(e) => setSecurityQuestion(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              {SECURITY_QUESTIONS.map((q) => (
                <option key={q} value={q}>
                  {q}
                </option>
              ))}
            </select>
            <div className="relative">
              <input
                type={showAnswer ? 'text' : 'password'}
                required
                maxLength={120}
                value={securityAnswer}
                onChange={(e) => setSecurityAnswer(e.target.value)}
                placeholder="Apna security jawab yahan likhein..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowAnswer((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label="Toggle answer visibility"
              >
                {showAnswer ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {/* Q4 */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-900">
              4. Sab se zyada WhatsApp / Call kis contact ko karte hain?{' '}
              <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={60}
              value={favoriteContact}
              onChange={(e) => setFavoriteContact(e.target.value)}
              placeholder="e.g., Abdullah, Sara, Ali"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Q5 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-900">
                5a. Safety Rule (Action se pehle ijazat)
              </label>
              <select
                value={safetyConfirmMode}
                onChange={(e) => setSafetyConfirmMode(e.target.value as SafetyConfirmMode)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              >
                <option value="always_ask">
                  Har sensitive action par poochein (Recommended)
                </option>
                <option value="destructive_only">
                  Sirf App Delete par confirm karein
                </option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-900">
                5b. Apka Main Maqsad (Primary Goal)
              </label>
              <select
                value={primaryUseGoal}
                onChange={(e) => setPrimaryUseGoal(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              >
                {PRIMARY_USE_GOALS.map((goal) => (
                  <option key={goal} value={goal}>
                    {goal}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {formError}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition-colors"
          >
            {saving
              ? 'Save ho raha hai...'
              : existingProfile
              ? 'Important Sawal Update Karein'
              : 'Save Karein aur Studio Kholein'}
          </button>
        </form>
      </div>
    </div>
  );
};
