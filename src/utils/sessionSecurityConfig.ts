export interface SessionSecurityConfig {
  autoLogoutEnabled: boolean;
  idleTimeoutMinutes: number;
  applyOnMobile: boolean;
  applyOnTablet: boolean;
  applyOnDesktop: boolean;
  showCountdownWarning: boolean;
}

export const MIN_IDLE_TIMEOUT_MINUTES = 1;
export const MAX_IDLE_TIMEOUT_MINUTES = 240;
export const DEFAULT_IDLE_TIMEOUT_MINUTES = 5;

export const DEFAULT_SESSION_SECURITY_CONFIG: SessionSecurityConfig = {
  autoLogoutEnabled: true,
  idleTimeoutMinutes: DEFAULT_IDLE_TIMEOUT_MINUTES,
  applyOnMobile: true,
  applyOnTablet: true,
  applyOnDesktop: true,
  showCountdownWarning: true,
};

export function clampIdleTimeoutMinutes(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return DEFAULT_IDLE_TIMEOUT_MINUTES;
  const rounded = Math.round(num);
  if (rounded < MIN_IDLE_TIMEOUT_MINUTES) return MIN_IDLE_TIMEOUT_MINUTES;
  if (rounded > MAX_IDLE_TIMEOUT_MINUTES) return MAX_IDLE_TIMEOUT_MINUTES;
  return rounded;
}

export function normalizeSessionSecurityConfig(
  raw: unknown,
): SessionSecurityConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SESSION_SECURITY_CONFIG };
  }
  const r = raw as Record<string, unknown>;
  return {
    autoLogoutEnabled:
      typeof r.autoLogoutEnabled === 'boolean' ? r.autoLogoutEnabled : true,
    idleTimeoutMinutes: clampIdleTimeoutMinutes(r.idleTimeoutMinutes),
    applyOnMobile:
      typeof r.applyOnMobile === 'boolean' ? r.applyOnMobile : true,
    applyOnTablet:
      typeof r.applyOnTablet === 'boolean' ? r.applyOnTablet : true,
    applyOnDesktop:
      typeof r.applyOnDesktop === 'boolean' ? r.applyOnDesktop : true,
    showCountdownWarning:
      typeof r.showCountdownWarning === 'boolean'
        ? r.showCountdownWarning
        : true,
  };
}
