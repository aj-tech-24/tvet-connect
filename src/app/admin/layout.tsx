'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Building2,
  MapPin,
  CalendarDays,
  GraduationCap,
  UserCheck,
  UploadCloud,
  Users,
  History,
  Clock,
  LogOut,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Menu,
  X,
  RefreshCw,
  Check,
  ExternalLink,
} from 'lucide-react';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AdminAuthProvider, useAdminAuth } from '@/providers/AdminAuthProvider';
import NotificationBell from '@/components/admin/NotificationBell';

function formatCuratorDisplayName(raw?: string | null): string {
  if (!raw || !raw.trim()) return 'Curator Admin';
  const trimmed = raw.trim();
  if (/^admin\.davsur(@.*)?$/i.test(trimmed)) return 'Curator Admin';
  return trimmed;
}

function formatCuratorPosition(raw?: string | null): string {
  if (!raw || !raw.trim()) return 'Directory Curator';
  const trimmed = raw.trim();
  if (/provincial director|provincial administrator/i.test(trimmed)) {
    return 'Directory Curator';
  }
  return trimmed;
}

interface NavGroup {
  groupLabel: string;
  items: {
    label: string;
    href: string;
    exact?: boolean;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[];
}

function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { profile, isLoading: authLoading, signOut } = useAdminAuth();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced'>('idle');
  const [lastSyncedLabel, setLastSyncedLabel] = useState<string>('');

  useEffect(() => {
    setMobileDrawerOpen(false);
    setProfileDropdownOpen(false);
  }, [pathname]);

  // Set initial client timestamp to avoid hydration mismatch
  useEffect(() => {
    setLastSyncedLabel(
      new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    );
  }, []);

  // Shared source of truth for Renewal Action Queue across Sidebar, Topbar Bell, Overview KPI #4, and /admin/renewals
  const { data: expiryData } = useQuery({
    queryKey: ['admin-expiry-alerts'],
    queryFn: async () => {
      const res = await fetch('/api/admin/expiry-alerts');
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed to load expiry alerts');
      return json;
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const expiryCount: number = expiryData?.summary?.totalExpiringOrExpired ?? 0;

  const handleGlobalSync = useCallback(async () => {
    if (syncStatus === 'syncing') return;
    setSyncStatus('syncing');
    try {
      await Promise.all([
        fetch('/api/admin/stats?fresh=true'),
        fetch('/api/admin/beneficiaries?fresh=true'),
        fetch('/api/admin/expiry-alerts?fresh=true'),
      ]);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-stats'] }),
        queryClient.invalidateQueries({ queryKey: ['pub-beneficiaries'] }),
        queryClient.invalidateQueries({ queryKey: ['pub-cbtvet-centers'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-cbtvet-centers'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-expiry-alerts'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] }),
      ]);
      setLastSyncedLabel(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      );
      setSyncStatus('synced');
      toast.success('Registry synchronized', {
        description: 'Latest database telemetry loaded.',
      });
      setTimeout(() => setSyncStatus('idle'), 2200);
    } catch {
      setSyncStatus('idle');
      toast.error('Failed to synchronize data');
    }
  }, [syncStatus, queryClient]);

  const navGroups: NavGroup[] = [
    {
      groupLabel: 'Overview',
      items: [
        { label: 'Overview', href: '/admin', exact: true, icon: LayoutDashboard },
        {
          label: 'Renewal Queue',
          href: '/admin/renewals',
          icon: Clock,
          badge: expiryCount > 0 ? expiryCount : undefined,
        },
      ],
    },
    {
      groupLabel: 'Registry Data',
      items: [
        { label: 'Assessment Centers', href: '/admin/centers', icon: Building2 },
        { label: 'CBTVET Centers', href: '/admin/cbtvet-centers', icon: MapPin },
        { label: 'Assessment Scheduling', href: '/admin/scheduling', icon: CalendarDays },
        { label: 'Training Centers', href: '/admin/programs', icon: GraduationCap },
        { label: 'Assessors & Trainers', href: '/admin/practitioners', icon: UserCheck },
        { label: 'TMIS Importer', href: '/admin/import', icon: UploadCloud },
      ],
    },
    {
      groupLabel: 'System',
      items: [
        { label: 'Admin Users', href: '/admin/users', icon: Users },
        { label: 'Audit Logs', href: '/admin/audit', icon: History },
      ],
    },
  ];

  const getBreadcrumb = () => {
    if (pathname === '/admin') return 'Overview';
    if (pathname.startsWith('/admin/renewals')) return 'Renewal Queue';
    if (pathname.startsWith('/admin/centers')) return 'Assessment Centers';
    if (pathname.startsWith('/admin/cbtvet-centers')) return 'CBTVET Centers';
    if (pathname.startsWith('/admin/scheduling')) return 'Assessment Scheduling';
    if (pathname.startsWith('/admin/programs')) return 'Training Centers';
    if (pathname.startsWith('/admin/practitioners')) return 'Assessors & Trainers';
    if (pathname.startsWith('/admin/import')) return 'TMIS Importer';
    if (pathname.startsWith('/admin/users')) return 'Admin Users';
    if (pathname.startsWith('/admin/audit')) return 'Audit Logs';
    return 'Overview';
  };

  const displayName = formatCuratorDisplayName(profile?.full_name);
  const displayEmail = profile?.email || 'curator@tvet-connect.org';
  const displayPosition = formatCuratorPosition(profile?.position_title);
  const displayRole =
    profile?.role === 'super_admin'
      ? 'Super Admin'
      : profile?.role === 'viewer'
        ? 'Viewer'
        : 'Curator';

  const SidebarContent = ({ collapsed }: { collapsed: boolean }) => (
    <>
      <div className="p-2.5 space-y-4">
        {navGroups.map((group, groupIdx) => (
          <div key={group.groupLabel} className="space-y-0.5">
            {!collapsed && (
              <div className="flex items-center justify-between px-3 pt-1 pb-1">
                <span className="text-xs font-medium text-slate-400">
                  {group.groupLabel}
                </span>
                {groupIdx === 0 && (
                  <button
                    type="button"
                    onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                    className="hidden lg:inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors"
                    title="Collapse sidebar"
                    aria-label="Collapse sidebar"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {collapsed && groupIdx === 0 && (
              <div className="flex justify-center pb-1">
                <button
                  type="button"
                  onClick={() => setSidebarCollapsed(false)}
                  className="hidden lg:inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors"
                  title="Expand sidebar"
                  aria-label="Expand sidebar"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <nav className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = item.exact
                  ? pathname === item.href
                  : pathname === item.href || pathname.startsWith(item.href + '/');

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={true}
                    title={collapsed ? item.label : undefined}
                    className={`relative h-9 px-3 rounded-md text-sm flex items-center ${
                      collapsed ? 'justify-center' : 'justify-between'
                    } outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors group ${
                      isActive
                        ? 'bg-slate-100 text-slate-900 font-semibold before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-0.5 before:bg-slate-900 before:rounded-r'
                        : 'text-slate-600 font-medium hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive
                            ? 'text-slate-900'
                            : 'text-slate-400 group-hover:text-slate-700'
                        }`}
                      />
                      {!collapsed && <span className="truncate text-[13px]">{item.label}</span>}
                    </div>

                    {!collapsed && typeof item.badge === 'number' && item.badge > 0 && (
                      <span className="bg-amber-100 text-amber-800 font-mono text-xs px-1.5 py-0.5 rounded tabular-nums shrink-0">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>
        ))}
      </div>

      {/* Sidebar Footer */}
      <div className="p-3 border-t border-slate-200 bg-white">
        {!collapsed ? (
          <div className="px-1 space-y-0.5">
            <div className="text-xs font-medium text-slate-700">
              Region XI &middot; Davao del Sur Dataset
            </div>
            <div className="text-[11px] text-slate-500">
              Independent TVET Registry
            </div>
          </div>
        ) : (
          <div className="text-center text-[10px] font-mono font-semibold text-slate-500">
            RXI
          </div>
        )}
      </div>
    </>
  );

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#F8FAFC]">
      {/* ───────── STREAMLINED TOPBAR (h-14) ───────── */}
      <header className="sticky top-0 z-40 h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex-shrink-0">
        <div className="w-full h-full flex items-center justify-between gap-4">
          {/* Left: Hamburger + Typographic Brand Wordmark + Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden h-8 w-8 -ml-1 rounded-md flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <Link
              href="/admin"
              prefetch={true}
              className="inline-flex items-center gap-2.5 shrink-0 outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-sm"
            >
              <Image
                src="/logo.png"
                alt="TVET-Connect DavSur logo"
                width={28}
                height={28}
                className="w-7 h-7 object-contain shrink-0"
                priority
              />
              <div className="hidden sm:block leading-tight">
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold text-sm text-slate-900 tracking-tight">
                    TVET-Connect
                  </span>
                  <span className="font-bold text-xs text-[#1D4ED8] tracking-tight">
                    DavSur
                  </span>
                  <span className="bg-slate-800 text-white text-[10px] font-mono px-1.5 py-0.5 rounded">
                    CONSOLE
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Directory Curator Workspace
                </p>
              </div>
            </Link>

            {/* Clean Breadcrumb */}
            <div className="hidden md:flex items-center gap-2 text-xs pl-3 border-l border-slate-200 min-w-0">
              <span className="text-slate-500">Console</span>
              <span className="text-slate-300">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {getBreadcrumb()}
              </span>
            </div>
          </div>

          {/* Right: Last Synced + Sync Data + Public Directory + Bell + Profile */}
          <div className="flex items-center gap-2 shrink-0">
            {lastSyncedLabel && (
              <span className="hidden xl:inline text-xs text-slate-500 tabular-nums mr-1">
                Last synced: {lastSyncedLabel}
              </span>
            )}

            <button
              type="button"
              onClick={handleGlobalSync}
              disabled={syncStatus === 'syncing'}
              className={`h-8 px-3 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 transition-colors outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                syncStatus === 'synced'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {syncStatus === 'syncing' ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-slate-600" />
                  <span>Syncing...</span>
                </>
              ) : syncStatus === 'synced' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Synced</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                  <span>Sync Data</span>
                </>
              )}
            </button>

            <Link
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden md:inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <span>Public Directory</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            </Link>

            {/* Interactive Notification Center Bell */}
            <NotificationBell
              expiryData={expiryData}
              onOpenChange={(open) => {
                if (open) setProfileDropdownOpen(false);
              }}
            />

            {/* Curator Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                className="h-8 px-2.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 flex items-center gap-2 transition-colors outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <div className="w-5 h-5 rounded bg-slate-800 text-white flex items-center justify-center text-[10px] font-semibold shrink-0">
                  {authLoading ? (
                    <span className="w-2.5 h-2.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    displayName.charAt(0).toUpperCase()
                  )}
                </div>
                <span className="hidden lg:inline text-xs font-medium text-slate-800 max-w-[140px] truncate">
                  {authLoading ? 'Loading...' : displayName}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {profileDropdownOpen && (
                <div
                  className="absolute right-0 mt-1.5 w-60 bg-white rounded-lg shadow-lg border border-slate-200 py-1.5 z-50"
                  onMouseLeave={() => setProfileDropdownOpen(false)}
                >
                  <div className="px-3.5 py-2.5 border-b border-slate-100 space-y-0.5">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {displayName}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">{displayEmail}</p>
                    <div className="pt-1 flex items-center gap-1.5">
                      <span className="bg-slate-100 text-slate-700 text-[10px] font-mono px-1.5 py-0.5 rounded">
                        {displayRole}
                      </span>
                      <span className="text-[11px] text-slate-500 truncate">
                        {displayPosition}
                      </span>
                    </div>
                  </div>

                  <div className="p-1 space-y-0.5">
                    <Link
                      href="/admin/users"
                      prefetch={true}
                      onClick={() => setProfileDropdownOpen(false)}
                      className="w-full flex items-center gap-2 px-3 py-1.5 rounded text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <Users className="w-3.5 h-3.5 text-slate-500" />
                      <span>Admin Users &amp; Roles</span>
                    </Link>

                    <button
                      type="button"
                      onClick={signOut}
                      className="w-full flex items-center gap-2 px-3 py-1.5 rounded text-xs font-medium text-red-700 hover:bg-red-50 transition-colors outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                    >
                      <LogOut className="w-3.5 h-3.5 text-red-600" />
                      <span>Sign out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* ───────── BODY: Sidebar (w-60) + Main Content ───────── */}
      <div className="flex-1 flex min-h-0 w-full">
        <aside
          className={`hidden lg:flex flex-col justify-between flex-shrink-0 bg-white border-r border-slate-200 transition-[width] duration-200 ease-out overflow-y-auto overflow-x-hidden ${
            sidebarCollapsed ? 'w-16' : 'w-60'
          }`}
        >
          <SidebarContent collapsed={sidebarCollapsed} />
        </aside>

        {/* Mobile Sidebar Drawer */}
        {mobileDrawerOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div
              className="absolute inset-0 bg-slate-900/50 transition-opacity"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <div className="relative w-64 max-w-[85vw] bg-white border-r border-slate-200 shadow-xl flex flex-col">
              <div className="h-14 flex items-center justify-between px-4 border-b border-slate-200 flex-shrink-0">
                <div className="flex items-center gap-2">
                  <Image
                    src="/logo.png"
                    alt="TVET-Connect DavSur logo"
                    width={24}
                    height={24}
                    className="w-6 h-6 object-contain"
                  />
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-extrabold text-slate-900">
                        TVET-Connect
                      </span>
                      <span className="bg-slate-800 text-white text-[9px] font-mono px-1.5 py-0.5 rounded">
                        CONSOLE
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Directory Curator Workspace
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="h-7 w-7 rounded-md flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  aria-label="Close navigation"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto flex flex-col justify-between">
                <SidebarContent collapsed={false} />
              </div>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 overflow-y-auto p-5 sm:p-6">
          <div className="max-w-[1440px] mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminAuthProvider>
      <AdminShell>{children}</AdminShell>
    </AdminAuthProvider>
  );
}
