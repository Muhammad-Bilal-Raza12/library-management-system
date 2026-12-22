export function sanitizeNextPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (
    !trimmed ||
    trimmed.length > 300 ||
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /[\r\n]/.test(trimmed)
  ) {
    return null;
  }
  return trimmed;
}

export function getGoogleAuthErrorMessage(code: string | null): string | null {
  if (!code) return null;
  switch (code.toLowerCase()) {
    case 'google_cancelled':
      return 'Google sign-in was cancelled. You can try again or sign in with email and password.';
    case 'google_auth_disabled':
    case 'google_not_configured':
      return 'Google sign-in is not configured on this server yet. Please sign in with email and password.';
    case 'google_state_missing':
    case 'google_state_expired':
      return 'Your Google sign-in session expired. Please try again.';
    case 'google_state_mismatch':
    case 'google_nonce_mismatch':
      return 'We could not verify the Google sign-in response. Please try again.';
    case 'google_email_unverified':
      return 'Google did not confirm a verified email address for that account.';
    case 'google_account_mismatch':
      return 'This email address is already linked to a different Google account.';
    case 'google_staff_link_blocked':
      return 'Unverified staff accounts cannot be linked with Google automatically. Please contact an administrator.';
    default:
      return 'Google sign-in could not be completed. Please try again.';
  }
}
