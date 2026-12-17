export type PreferredLanguage = 'roman_urdu' | 'english' | 'hinglish';
export type SafetyConfirmMode = 'always_ask' | 'destructive_only';
export type AppUseMode = 'mobile_agent' | 'ai_chat';

export const ADMIN_EMAIL = 'samiullah.nomore@gmail.com';

export interface UserAccountProfile {
  uid: string;
  email: string;
  phoneNumber: string;
  phoneVerified: boolean;
  displayName: string;
  preferredLanguage: PreferredLanguage;
  securityQuestion: string;
  securityAnswer: string;
  favoriteContact: string;
  safetyConfirmMode: SafetyConfirmMode;
  primaryUseGoal: string;
  appUseMode?: AppUseMode;
  onboardingCompleted: boolean;
  isBanned?: boolean;
  banReason?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const SECURITY_QUESTIONS: string[] = [
  "What is your childhood best friend's name?",
  'What was the model of your first mobile phone?',
  'What is the name of your favorite city?',
  "What is your family's special nickname for you?",
];

export const PRIMARY_USE_GOALS: string[] = [
  'WhatsApp Text & Voice Notes Automation',
  'Manage & Uninstall Apps',
  'Calls, Alarms & Phone Settings Control',
  'Complete Real Phone Voice Assistant',
];
