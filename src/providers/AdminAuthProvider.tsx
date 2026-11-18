'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export interface AdminProfile {
  id: string;
  email: string;
  full_name: string;
  position_title: string;
  role: 'super_admin' | 'focal_officer' | 'viewer';
}

interface AdminAuthContextType {
  profile: AdminProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  signOut: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextType>({
  profile: null,
  isAuthenticated: false,
  isLoading: true,
  signOut: async () => {},
});

export function useAdminAuth() {
  return useContext(AdminAuthContext);
}

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [profile, setProfile] = useState<AdminProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const hasCheckedRef = useRef(false);

  // Run auth check ONCE on mount — never re-trigger on route changes
  useEffect(() => {
    if (hasCheckedRef.current) return;
    hasCheckedRef.current = true;

    async function validateSession() {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) {
          router.push('/login?returnUrl=' + encodeURIComponent(pathname));
          return;
        }

        // Fetch admin profile
        try {
          const res = await fetch('/api/admin/users');
          const json = await res.json();
          if (json.success && Array.isArray(json.data)) {
            const matched = json.data.find((p: any) => p.id === user.id) || {
              id: user.id,
              email: user.email || '',
              full_name: user.user_metadata?.full_name || 'Curator Admin',
              position_title: user.user_metadata?.position_title || 'Directory Curator',
              role: (user.user_metadata?.role as AdminProfile['role']) || 'super_admin'
            };
            setProfile(matched);
          }
        } catch (e) {
          // Fallback: set basic profile from Supabase user
          setProfile({
            id: user.id,
            email: user.email || '',
            full_name: user.user_metadata?.full_name || 'Curator Admin',
            position_title: user.user_metadata?.position_title || 'Directory Curator',
            role: 'super_admin'
          });
        }
      } catch (err) {
        console.error('Auth validation error:', err);
        router.push('/login');
      } finally {
        setIsLoading(false);
      }
    }

    validateSession();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const signOut = useCallback(async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    setProfile(null);
    router.push('/login');
    router.refresh();
  }, [router]);

  return (
    <AdminAuthContext.Provider
      value={{
        profile,
        isAuthenticated: !!profile,
        isLoading,
        signOut,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
}
