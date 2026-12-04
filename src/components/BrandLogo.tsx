import { useId, useState, useEffect } from 'react';

export interface BrandingConfig {
  appNamePrefix: string;
  appNameSuffix: string;
  logoType: 'default' | 'custom';
  customLogoUrl: string;
}

export const DEFAULT_BRANDING: BrandingConfig = {
  appNamePrefix: 'Inventa',
  appNameSuffix: 'App',
  logoType: 'default',
  customLogoUrl: '',
};

export const BRANDING_STORAGE_KEY = 'inventa_branding_config_v1';

export function getBrandingConfig(): BrandingConfig {
  if (typeof window === 'undefined') return DEFAULT_BRANDING;
  try {
    const raw = localStorage.getItem(BRANDING_STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_BRANDING, ...JSON.parse(raw) };
    }
  } catch {
    // ignore
  }
  return DEFAULT_BRANDING;
}

interface BrandLogoMarkProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  tone?: 'brand' | 'navbar';
  className?: string;
}

const MARK_SIZE_CLASSES: Record<
  NonNullable<BrandLogoMarkProps['size']>,
  string
> = {
  xs: 'h-6 w-6',
  sm: 'h-7 w-7',
  md: 'h-8 w-8',
  lg: 'h-10 w-10',
};

export function BrandLogoMark({
  size = 'md',
  tone = 'brand',
  className = '',
}: BrandLogoMarkProps) {
  const gradId = useId().replace(/:/g, '_');
  const isNavbar = tone === 'navbar';
  const [branding, setBranding] = useState<BrandingConfig>(getBrandingConfig);

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === BRANDING_STORAGE_KEY && e.newValue) {
        try {
          setBranding({ ...DEFAULT_BRANDING, ...JSON.parse(e.newValue) });
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener('storage', handleStorage);
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel('inventa_workspace_sync');
        channel.onmessage = (event) => {
          if (event.data?.type === 'branding_updated' && event.data?.payload) {
            setBranding({ ...DEFAULT_BRANDING, ...event.data.payload });
          }
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      window.removeEventListener('storage', handleStorage);
      channel?.close();
    };
  }, []);

  if (branding.logoType === 'custom' && branding.customLogoUrl) {
    return (
      <img
        src={branding.customLogoUrl}
        alt="Logo"
        className={`shrink-0 rounded-md object-contain bg-slate-100 p-0.5 ${MARK_SIZE_CLASSES[size]} ${className}`}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${MARK_SIZE_CLASSES[size]} ${className}`}
    >
      <rect
        width="64"
        height="64"
        rx="14"
        fill={isNavbar ? 'rgba(255, 255, 255, 0.16)' : '#2C3E50'}
      />
      {!isNavbar && (
        <rect
          width="64"
          height="64"
          rx="14"
          fill={`url(#${gradId})`}
        />
      )}
      {isNavbar && (
        <rect
          x="1.5"
          y="1.5"
          width="61"
          height="61"
          rx="12.5"
          stroke="rgba(255, 255, 255, 0.28)"
          strokeWidth="2"
        />
      )}
      <defs>
        <linearGradient
          id={gradId}
          x1="6"
          y1="6"
          x2="58"
          y2="58"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#3C8DBC" />
          <stop offset="100%" stopColor="#222D32" />
        </linearGradient>
      </defs>

      <rect
        x="13"
        y="13"
        width="16"
        height="16"
        rx="3.5"
        stroke="#FFFFFF"
        strokeWidth="3.4"
      />
      <rect x="18" y="18" width="6" height="6" rx="1.2" fill="#1ED79C" />
      <rect
        x="35"
        y="13"
        width="16"
        height="16"
        rx="3.5"
        stroke="#FFFFFF"
        strokeWidth="3.4"
      />
      <rect
        x="13"
        y="35"
        width="16"
        height="16"
        rx="3.5"
        stroke="#FFFFFF"
        strokeWidth="3.4"
      />
      <path
        d="M35 37.5C35 36.1193 36.1193 35 37.5 35H48.5C49.8807 35 51 36.1193 51 37.5V41H35V37.5Z"
        fill="#FFFFFF"
      />
      <path
        d="M35 45H43V51H37.5C36.1193 51 35 49.8807 35 48.5V45Z"
        fill="#FFFFFF"
      />
      <rect x="45.5" y="45" width="5.5" height="6" rx="1.5" fill="#1ED79C" />
    </svg>
  );
}

interface BrandLogoProps {
  tone?: 'brand' | 'navbar';
  size?: 'sm' | 'md';
  collapsed?: boolean;
}

export function BrandLogo({
  tone = 'brand',
  size = 'md',
  collapsed = false,
}: BrandLogoProps) {
  const isNavbar = tone === 'navbar';
  const [branding, setBranding] = useState<BrandingConfig>(getBrandingConfig);

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === BRANDING_STORAGE_KEY && e.newValue) {
        try {
          setBranding({ ...DEFAULT_BRANDING, ...JSON.parse(e.newValue) });
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener('storage', handleStorage);
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel('inventa_workspace_sync');
        channel.onmessage = (event) => {
          if (event.data?.type === 'branding_updated' && event.data?.payload) {
            setBranding({ ...DEFAULT_BRANDING, ...event.data.payload });
          }
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      window.removeEventListener('storage', handleStorage);
      channel?.close();
    };
  }, []);

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <BrandLogoMark
        size={size === 'sm' ? 'sm' : 'md'}
        tone={tone}
      />
      {!collapsed && (
        <span
          className={`font-display tracking-tight ${
            size === 'sm' ? 'text-base' : 'text-lg'
          } ${isNavbar ? 'text-white' : 'text-slate-900 dark:text-white'}`}
        >
          <span className="font-bold">{branding.appNamePrefix}</span>
          <span
            className={`font-normal ${
              isNavbar ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {branding.appNameSuffix}
          </span>
        </span>
      )}
    </span>
  );
}
