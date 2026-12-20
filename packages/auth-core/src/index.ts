export { configureAuthCore } from './config';
export type {
  AuthCoreConfig,
  ReauthenticationChallenge,
  StorageAdapter,
} from './config';

export {
  getAuthHeader,
  getErrorBody,
  getFieldErrorMessages,
  getHeaders,
  initApiClient,
  attachAuthHeader,
  resetAuthSessionTracking,
  handleUnauthorizedResponse,
  handleDemoResetResponse,
  get,
  post,
} from './client';

export {
  exchangeToken,
  loginUser,
  isAuthenticated,
  signin,
  signinByToken,
  clearAuthTokens,
} from './authService';
export type { SigninResult } from './authService';

export {
  forgetOtherUsersSessionData,
  forgetUserSessionData,
  USER_SESSION_PREFIX,
} from './userSessionData';
