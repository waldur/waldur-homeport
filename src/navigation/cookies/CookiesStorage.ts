const key = 'waldur/cookies/consent';
// This tab only. A click here is this person's decision for the visit;
// localStorage may still hold an older choice from this browser.
const visitKey = 'waldur/cookies/consent-visit';

export type StoredConsent = 'essential' | 'true';

export const setConsent = (value: StoredConsent) =>
  localStorage.setItem(key, value);

export const getConsent = (): string | null => localStorage.getItem(key);

export const markVisitChoice = (value: StoredConsent) =>
  sessionStorage.setItem(visitKey, value);

export const getVisitChoice = (): StoredConsent | null => {
  const value = sessionStorage.getItem(visitKey);
  if (value === 'true' || value === 'essential') return value;
  return null;
};

export const clearVisitChoice = () => sessionStorage.removeItem(visitKey);

/** Whether this browser already has a yes or a no, including from before accounts stored one. */
export const hasStoredDecision = () => {
  const value = getConsent();
  return value === 'true' || value === 'essential';
};
