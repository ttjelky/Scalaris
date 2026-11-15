// Чи показувати онбординг першого запуску (див. components/Onboarding)
export const ONBOARDING_KEY = 'scalaris:onboarded';

export function shouldShowOnboarding() {
  try {
    return localStorage.getItem(ONBOARDING_KEY) !== '1';
  } catch {
    return false;
  }
}
