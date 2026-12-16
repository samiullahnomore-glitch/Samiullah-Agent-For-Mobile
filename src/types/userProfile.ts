export type PreferredLanguage = 'roman_urdu' | 'english' | 'hinglish';
export type SafetyConfirmMode = 'always_ask' | 'destructive_only';

export interface UserAccountProfile {
  uid: string;
  email: string;
  displayName: string;
  preferredLanguage: PreferredLanguage;
  securityQuestion: string;
  securityAnswer: string;
  favoriteContact: string;
  safetyConfirmMode: SafetyConfirmMode;
  primaryUseGoal: string;
  onboardingCompleted: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const SECURITY_QUESTIONS: string[] = [
  'Apke bachpan ke best friend ka naam kya hai?',
  'Apke pehle mobile phone ka model kya tha?',
  'Apke favorite shehar ka naam kya hai?',
  'Apki walida / ghar ka khas nickname kya hai?',
];

export const PRIMARY_USE_GOALS: string[] = [
  'WhatsApp Text & Voice Notes Automation',
  'Apps Manage & Uninstall Karna',
  'Calls, Alarms & Phone Settings Control',
  'Complete Real Phone Voice Assistant',
];
