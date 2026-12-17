import React, { useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  linkWithPhoneNumber,
  RecaptchaVerifier,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  Bot,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Phone,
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
  type AppUseMode,
  type PreferredLanguage,
  type SafetyConfirmMode,
  type UserAccountProfile,
} from '../types/userProfile';

interface LoginAndQuestionsGateProps {
  user: User | null;
  existingProfile: UserAccountProfile | null;
  isEditing?: boolean;
  onAuthRefresh: () => void;
  onCompleted: (profile: UserAccountProfile) => void;
  onCancelEdit?: () => void;
}

function normalizePhoneNumber(raw: string): string {
  const cleaned = raw.replace(/[\s\-()]/g, '');
  if (cleaned.startsWith('03') && cleaned.length === 11) {
    return `+92${cleaned.slice(1)}`;
  }
  if (!cleaned.startsWith('+') && cleaned.startsWith('92')) {
    return `+${cleaned}`;
  }
  return cleaned;
}

function formatAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  const message = err instanceof Error ? err.message : String(err);

  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password or Phone authentication is not enabled in Firebase Console yet. You can also click "Skip SMS OTP" below to save your number and continue.';
  }
  if (code === 'auth/billing-not-enabled') {
    return 'Firebase Phone SMS OTP requires a Blaze billing plan. Click "Skip SMS OTP (Save Number & Continue)" below to proceed without billing.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This website domain is not listed under Firebase Console -> Authentication -> Settings -> Authorized domains.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Incorrect email or password. Please check and try again.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Switch to the Email Login tab.';
  }
  if (code === 'auth/weak-password') {
    return 'Password must be at least 6 characters long.';
  }
  if (code === 'auth/invalid-phone-number') {
    return 'Please enter a valid phone number with country code (e.g., +923001234567).';
  }
  if (code === 'auth/invalid-verification-code') {
    return 'Invalid OTP code. Please enter the correct 6-digit code.';
  }
  if (code === 'auth/credential-already-in-use') {
    return 'This phone number is already linked to another account.';
  }
  if (code === 'auth/user-disabled') {
    return 'Your account has been banned or disabled by an administrator. You cannot sign in.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  return message;
}

export const LoginAndQuestionsGate: React.FC<LoginAndQuestionsGateProps> = ({
  user,
  existingProfile,
  isEditing = false,
  onAuthRefresh,
  onCompleted,
  onCancelEdit,
}) => {
  // Email / Google Login state
  const [emailMode, setEmailMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Phone OTP state
  const [phoneInput, setPhoneInput] = useState(existingProfile?.phoneNumber || '+1');
  const [savedUnverifiedPhone, setSavedUnverifiedPhone] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);

  // Important Questions state
  const [displayName, setDisplayName] = useState(
    existingProfile?.displayName || user?.displayName || ''
  );
  const [preferredLanguage, setPreferredLanguage] = useState<PreferredLanguage>(
    existingProfile?.preferredLanguage || 'english'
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
  const [appUseMode, setAppUseMode] = useState<AppUseMode | ''>(
    existingProfile?.appUseMode || ''
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const needsPhoneOtp = Boolean(
    user &&
      !user.phoneNumber &&
      !savedUnverifiedPhone &&
      !existingProfile?.phoneNumber
  );

  useEffect(() => {
    if (!needsPhoneOtp || confirmationResult || !recaptchaContainerRef.current) return;
    if (recaptchaVerifierRef.current) return;

    try {
      const verifier = new RecaptchaVerifier(auth, recaptchaContainerRef.current, {
        size: 'normal',
      });
      recaptchaVerifierRef.current = verifier;
      void verifier.render();
    } catch (err) {
      setOtpError(formatAuthError(err));
    }

    return () => {
      if (recaptchaVerifierRef.current) {
        try {
          recaptchaVerifierRef.current.clear();
        } catch {
          // ignore cleanup
        }
        recaptchaVerifierRef.current = null;
      }
    };
  }, [needsPhoneOtp, confirmationResult]);

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setAuthError('Please enter both your email and password.');
      return;
    }

    setAuthLoading(true);
    try {
      if (emailMode === 'signup') {
        await createUserWithEmailAndPassword(auth, cleanEmail, password);
      } else {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
      }
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setAuthError(null);
    setAuthNotice(null);
    if (!email.trim()) {
      setAuthError('Please enter your email address first to reset your password.');
      return;
    }
    setAuthLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setAuthNotice('A password reset link has been sent to your email.');
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSendPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setOtpError(null);
    setOtpNotice(null);

    const formatted = normalizePhoneNumber(phoneInput);
    if (!/^\+[0-9]{7,18}$/.test(formatted)) {
      setOtpError('Please enter a valid mobile number with country code (e.g., +923001234567).');
      return;
    }

    if (!recaptchaVerifierRef.current) {
      setOtpError('reCAPTCHA is not ready. Please refresh the page and try again.');
      return;
    }

    setOtpLoading(true);
    try {
      const result = await linkWithPhoneNumber(user, formatted, recaptchaVerifierRef.current);
      setConfirmationResult(result);
      setOtpNotice(`A 6-digit SMS OTP code has been sent to ${formatted}.`);
    } catch (err) {
      setOtpError(formatAuthError(err));
      if (recaptchaVerifierRef.current) {
        try {
          recaptchaVerifierRef.current.clear();
        } catch {
          // ignore
        }
        recaptchaVerifierRef.current = null;
      }
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmationResult) return;
    setOtpError(null);

    const cleanCode = otpCode.trim();
    if (cleanCode.length < 4) {
      setOtpError('Please enter the 6-digit OTP code from your SMS.');
      return;
    }

    setOtpLoading(true);
    try {
      await confirmationResult.confirm(cleanCode);
      await auth.currentUser?.reload();
      await auth.currentUser?.getIdToken(true);
      onAuthRefresh();
    } catch (err) {
      setOtpError(formatAuthError(err));
    } finally {
      setOtpLoading(false);
    }
  };

  const handleSaveQuestions = async (e: React.FormEvent) => {
    e.preventDefault();
    const activeUser = auth.currentUser || user;
    if (!activeUser) return;
    setFormError(null);

    const cleanName = displayName.trim().slice(0, 80);
    const cleanQuestion = securityQuestion.trim().slice(0, 120);
    const cleanAnswer = securityAnswer.trim().slice(0, 120);
    const cleanContact = favoriteContact.trim().slice(0, 60);
    const cleanGoal = primaryUseGoal.trim().slice(0, 120);

    if (!appUseMode) {
      setFormError('Please choose whether you want to use this app for Mobile Agent Control or Talk & Chat with AI.');
      return;
    }
    if (cleanName.length < 1) {
      setFormError('Please enter your display name (Question 2).');
      return;
    }
    if (cleanAnswer.length < 1) {
      setFormError('Please answer your security question (Question 4).');
      return;
    }
    if (cleanContact.length < 1) {
      setFormError('Please enter your favorite WhatsApp/Call contact (Question 5).');
      return;
    }

    const userEmail = activeUser.email || '';
    const otpPhone = activeUser.phoneNumber || '';
    const activePhone = otpPhone || savedUnverifiedPhone || existingProfile?.phoneNumber || '';
    const isPhoneOtpVerified =
      Boolean(otpPhone) ||
      Boolean(existingProfile?.phoneVerified && activePhone === existingProfile.phoneNumber);

    if (!userEmail || !activePhone) {
      setFormError('Both a signed-in email and a mobile number are required.');
      return;
    }

    setSaving(true);
    const docPath = `users/${activeUser.uid}`;
    try {
      await activeUser.getIdToken(true);
      if (existingProfile) {
        const updates = {
          phoneNumber: activePhone,
          phoneVerified: isPhoneOtpVerified,
          displayName: cleanName,
          preferredLanguage,
          securityQuestion: cleanQuestion,
          securityAnswer: cleanAnswer,
          favoriteContact: cleanContact,
          safetyConfirmMode,
          primaryUseGoal: cleanGoal,
          appUseMode,
          onboardingCompleted: true,
          updatedAt: serverTimestamp(),
        };
        await updateDoc(doc(db, 'users', activeUser.uid), updates);
        onCompleted({
          ...existingProfile,
          ...updates,
        });
      } else {
        const newProfile: UserAccountProfile = {
          uid: activeUser.uid,
          email: userEmail,
          phoneNumber: activePhone,
          phoneVerified: isPhoneOtpVerified,
          displayName: cleanName,
          preferredLanguage,
          securityQuestion: cleanQuestion,
          securityAnswer: cleanAnswer,
          favoriteContact: cleanContact,
          safetyConfirmMode,
          primaryUseGoal: cleanGoal,
          appUseMode,
          onboardingCompleted: true,
          isBanned: false,
          banReason: '',
        };
        await setDoc(doc(db, 'users', activeUser.uid), {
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

  // STEP 1: EMAIL + GOOGLE LOGIN SCREEN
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
                Mobilis Account Login
              </h1>
              <p className="text-xs text-slate-500">
                Email Login → Phone OTP → 5 Important Questions
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setEmailMode('login');
                setAuthError(null);
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                emailMode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Email Login
            </button>
            <button
              type="button"
              onClick={() => {
                setEmailMode('signup');
                setAuthError(null);
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                emailMode === 'signup' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleEmailAuth} className="space-y-3.5">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Email Address</label>
              <div className="relative">
                <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@gmail.com"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-slate-700">Password</label>
                {emailMode === 'login' && (
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    className="text-[11px] font-medium text-blue-600 hover:underline"
                  >
                    Forgot Password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-10 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {authError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 leading-relaxed">
                {authError}
              </div>
            )}
            {authNotice && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 leading-relaxed">
                {authNotice}
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors"
            >
              {authLoading
                ? 'Please wait...'
                : emailMode === 'signup'
                ? 'Create Email Account'
                : 'Sign In with Email'}
            </button>
          </form>

          <div className="relative flex items-center justify-center">
            <div className="border-t border-slate-200 w-full" />
            <span className="bg-white px-3 text-[11px] font-medium text-slate-400 uppercase">Or</span>
            <div className="border-t border-slate-200 w-full" />
          </div>

          <button
            type="button"
            disabled={authLoading}
            onClick={handleGoogleLogin}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 transition-colors"
          >
            <UserCheck size={16} className="text-blue-600" />
            Continue with Google
          </button>
        </div>
      </div>
    );
  }

  // STEP 2: PHONE NUMBER OTP VERIFICATION
  if (needsPhoneOtp) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-10">
        <div className="mx-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 shrink-0">
                <Phone size={20} />
              </div>
              <div>
                <h1 className="font-display text-lg font-bold text-slate-900">
                  Step 2: Phone Number OTP
                </h1>
                <p className="text-xs text-slate-500">
                  Signed-in Email: <span className="font-medium text-slate-700">{user.email}</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
            >
              <LogOut size={13} />
              Sign Out
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700 leading-relaxed">
            Verify your mobile number. Enter your number with country code (for example{' '}
            <code className="font-mono">+923001234567</code>), complete the captcha, and enter the
            SMS OTP to proceed to the <strong>Important Questions</strong> step.
          </div>

          {!confirmationResult ? (
            <form onSubmit={handleSendPhoneOtp} className="space-y-4">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-900">
                  Mobile Number (with country code)
                </label>
                <div className="relative">
                  <Phone size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="tel"
                    required
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="+923001234567"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-center">
                <div ref={recaptchaContainerRef} />
              </div>

              {otpError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 leading-relaxed">
                  {otpError}
                </div>
              )}

              <button
                type="submit"
                disabled={otpLoading}
                className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors"
              >
                {otpLoading ? 'Sending OTP...' : 'Send Phone OTP'}
              </button>

              <button
                type="button"
                onClick={() => {
                  const formatted = normalizePhoneNumber(phoneInput);
                  if (!/^\+[0-9]{7,18}$/.test(formatted)) {
                    setOtpError('Please enter a valid mobile number first (e.g., +923001234567).');
                    return;
                  }
                  setOtpError(null);
                  setSavedUnverifiedPhone(formatted);
                }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
              >
                Skip SMS OTP (Save Number & Continue)
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyPhoneOtp} className="space-y-4">
              {otpNotice && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
                  {otpNotice}
                </div>
              )}

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-900">
                  6-Digit SMS OTP Code
                </label>
                <div className="relative">
                  <KeyRound size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    maxLength={8}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="123456"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3.5 py-2.5 text-sm tracking-widest text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {otpError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                  {otpError}
                </div>
              )}

              <button
                type="submit"
                disabled={otpLoading}
                className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors"
              >
                {otpLoading ? 'Verifying OTP...' : 'Verify OTP & Continue'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setConfirmationResult(null);
                  setOtpCode('');
                  setOtpError(null);
                }}
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Change Number / Resend OTP
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // STEP 3: IMPORTANT QUESTIONS (SETUP & SECURITY QUESTIONS)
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
                Step 3: Important Questions (Setup & Security)
              </h1>
              <p className="text-xs text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                  <CheckCircle2 size={12} /> {user.email}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                  <CheckCircle2 size={12} />{' '}
                  {user.phoneNumber || savedUnverifiedPhone || existingProfile?.phoneNumber}
                </span>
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
                Back to Studio
              </button>
            )}
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <LogOut size={13} />
              Sign Out
            </button>
          </div>
        </div>

        <form onSubmit={handleSaveQuestions} className="space-y-5">
          {/* MANDATORY MODE QUESTION */}
          <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-2.5">
            <label className="block text-xs font-semibold text-slate-900">
              1. How do you want to use this app? (Required Choice){' '}
              <span className="text-rose-500">*</span>
            </label>
            <p className="text-[11px] text-slate-600">
              Choose whether to open the Mobile Control Agent or talk &amp; chat directly with AI like Gemini / ChatGPT.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setAppUseMode('mobile_agent');
                  setFormError(null);
                }}
                className={`rounded-xl border p-3.5 text-left transition-all flex items-start gap-3 ${
                  appUseMode === 'mobile_agent'
                    ? 'border-blue-600 bg-white ring-2 ring-blue-600/20 text-slate-900'
                    : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                }`}
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
                  <Smartphone size={17} />
                </div>
                <div>
                  <div className="text-xs font-semibold">Mobile Agent Control</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Control Virtual iPhone / Android or Real Phone over ADB, WhatsApp, and apps.
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAppUseMode('ai_chat');
                  setFormError(null);
                }}
                className={`rounded-xl border p-3.5 text-left transition-all flex items-start gap-3 ${
                  appUseMode === 'ai_chat'
                    ? 'border-blue-600 bg-white ring-2 ring-blue-600/20 text-slate-900'
                    : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                }`}
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
                  <Bot size={17} />
                </div>
                <div>
                  <div className="text-xs font-semibold flex items-center gap-1.5">
                    Talk &amp; Chat with AI
                    <MessageSquare size={12} className="text-blue-600" />
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Voice Assistant &amp; Chat interface just like Gemini and ChatGPT.
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Q2 */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-900">
              2. What is your name or nickname? <span className="text-rose-500">*</span>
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

          {/* Q3 */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-900">
              3. Preferred conversation &amp; command language:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                { id: 'english', label: 'English', desc: 'Pure English' },
                { id: 'roman_urdu', label: 'Roman Urdu', desc: 'Roman Urdu' },
                { id: 'hinglish', label: 'Hinglish', desc: 'Mixed Urdu & English' },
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

          {/* Q4 */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-950">
              <ShieldCheck size={15} className="text-amber-600" />
              4. Important Security Question &amp; Answer <span className="text-rose-500">*</span>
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
                placeholder="Enter your security answer..."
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

          {/* Q5 */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-900">
              5. Who is your most frequent WhatsApp / Call contact?{' '}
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

          {/* Q6 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-900">
                6a. Safety Rule (Confirmation before actions)
              </label>
              <select
                value={safetyConfirmMode}
                onChange={(e) => setSafetyConfirmMode(e.target.value as SafetyConfirmMode)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              >
                <option value="always_ask">
                  Ask before sensitive actions (Recommended)
                </option>
                <option value="destructive_only">
                  Ask only before uninstalling apps
                </option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-900">
                6b. Primary Automation Goal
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
              ? 'Saving...'
              : existingProfile
              ? 'Update Important Questions'
              : appUseMode === 'ai_chat'
              ? 'Save & Open AI Chat & Voice'
              : 'Save & Open Studio'}
          </button>
        </form>
      </div>
    </div>
  );
};
