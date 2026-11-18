'use client';

import React, { useState, useEffect } from 'react';
import { Users, Shield, UserPlus, RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';

export default function AdminUsersPage() {
  const [adminUsers, setAdminUsers] = useState<any[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [currentProfile, setCurrentProfile] = useState<any>(null);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    email: '',
    full_name: '',
    position_title: 'Senior TESD Specialist',
    role: 'focal_officer'
  });

  useEffect(() => {
    loadUserAndStaff();
  }, []);

  async function loadUserAndStaff() {
    setLoadingUsers(true);
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();

      const res = await fetch('/api/admin/users');
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setAdminUsers(json.data);
        if (user) {
          const matched = json.data.find((p: any) => p.id === user.id) || {
            id: user.id,
            email: user.email || '',
            full_name: user.user_metadata?.full_name || 'Provincial Administrator',
            position_title: user.user_metadata?.position_title || 'TESDA Davao del Sur Focal',
            role: user.user_metadata?.role || 'super_admin'
          };
          setCurrentProfile(matched);
        }
      }
    } catch (e: any) {
      toast.error('Failed to load admin personnel', { description: e.message });
    } finally {
      setLoadingUsers(false);
    }
  }

  async function fetchAdminUsers() {
    setLoadingUsers(true);
    try {
      const res = await fetch('/api/admin/users');
      const data = await res.json();
      if (data.success) {
        setAdminUsers(data.data || []);
      }
    } catch (e: any) {
      toast.error('Failed to refresh user list', { description: e.message });
    } finally {
      setLoadingUsers(false);
    }
  }

  const handleInviteUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(inviteForm),
      });
      const json = await res.json();
      if (json.success) {
        const invitedEmail = inviteForm.email;
        setIsInviteModalOpen(false);
        setInviteForm({
          email: '',
          full_name: '',
          position_title: 'Senior TESD Specialist',
          role: 'focal_officer'
        });
        toast.success('Staff Account Provisioned', {
          description: json.temporaryPassword
            ? `One-time password for ${invitedEmail}: ${json.temporaryPassword}`
            : `Updated access for ${invitedEmail}`,
          duration: 12000,
        });
        fetchAdminUsers();
      } else {
        toast.error('Failed to invite staff', { description: json.error });
      }
    } catch (e: any) {
      toast.error('Invite failed', { description: e.message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateUserRole = async (userId: string, newRole: string) => {
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: userId, role: newRole }),
      });
      const json = await res.json();
      if (json.success) {
        toast.success('Role Updated', { description: `User role changed to ${newRole}` });
        fetchAdminUsers();
      } else {
        toast.error('Update failed', { description: json.error });
      }
    } catch (e: any) {
      toast.error('Error updating role', { description: e.message });
    }
  };

  const handleToggleUserStatus = async (userId: string, currentActive: boolean) => {
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: userId, is_active: !currentActive }),
      });
      const json = await res.json();
      if (json.success) {
        toast.success(currentActive ? 'Account Deactivated' : 'Account Activated');
        fetchAdminUsers();
      } else {
        toast.error('Status change failed', { description: json.error });
      }
    } catch (e: any) {
      toast.error('Error changing status', { description: e.message });
    }
  };

  const superAdminsCount = adminUsers.filter(u => u.role === 'super_admin').length;
  const focalOfficersCount = adminUsers.filter(u => u.role === 'focal_officer').length;
  const activeCount = adminUsers.filter(u => u.is_active).length;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center space-x-2 text-xs font-bold text-tesda-blue uppercase tracking-wider mb-1">
            <Shield className="w-4 h-4 text-tesda-blue" />
            <span>Role-Based Access Control (RBAC)</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Admin Users &amp; Staff Permissions
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage authorized TESDA Davao del Sur personnel accounts, system privileges, and access statuses.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={fetchAdminUsers}
            className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors"
            title="Refresh Personnel List"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          {currentProfile?.role === 'super_admin' && (
            <button
              onClick={() => setIsInviteModalOpen(true)}
              className="px-4 py-2.5 bg-tesda-navy hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors flex items-center space-x-2 shadow-sm"
            >
              <UserPlus className="w-4 h-4" />
              <span>Invite New Staff Member</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Staff</div>
          <div className="text-2xl font-black text-slate-900 font-mono mt-1">{adminUsers.length}</div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-purple-600">Super Admins</div>
          <div className="text-2xl font-black text-purple-900 font-mono mt-1">{superAdminsCount}</div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">Focal Officers</div>
          <div className="text-2xl font-black text-blue-900 font-mono mt-1">{focalOfficersCount}</div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">Active Accounts</div>
          <div className="text-2xl font-black text-emerald-800 font-mono mt-1">{activeCount}</div>
        </div>
      </div>

      {/* Staff Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="p-4 bg-slate-50/80 border-b border-slate-200 flex justify-between items-center">
          <span className="font-bold text-xs text-slate-800 uppercase tracking-wider">
            Authorized Personnel Directory
          </span>
          <span className="text-xs font-mono text-slate-500">{adminUsers.length} Accounts Configured</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100/60 text-slate-600 uppercase font-semibold">
              <tr>
                <th className="p-3.5">Staff Name &amp; Email</th>
                <th className="p-3.5">Position Title</th>
                <th className="p-3.5">Assigned Role</th>
                <th className="p-3.5">Account Status</th>
                <th className="p-3.5">Last Login</th>
                <th className="p-3.5 text-right">Role Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loadingUsers ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">Loading authorized personnel...</td>
                </tr>
              ) : adminUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">No admin profiles configured.</td>
                </tr>
              ) : (
                adminUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50 transition-colors">
                    <td className="p-3.5">
                      <div className="font-bold text-slate-900">{u.full_name}</div>
                      <div className="text-[11px] font-mono text-slate-400">{u.email}</div>
                    </td>
                    <td className="p-3.5 font-medium">{u.position_title}</td>
                    <td className="p-3.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        u.role === 'super_admin'
                          ? 'bg-purple-100 text-purple-800 border border-purple-200'
                          : u.role === 'focal_officer'
                          ? 'bg-blue-100 text-blue-800 border border-blue-200'
                          : 'bg-slate-100 text-slate-700'
                      }`}>
                        {u.role}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span className={`inline-flex items-center space-x-1.5 text-[11px] font-semibold ${
                        u.is_active ? 'text-emerald-600' : 'text-slate-400'
                      }`}>
                        <span className={`w-2 h-2 rounded-full ${u.is_active ? 'bg-emerald-500' : 'bg-slate-300'}`}></span>
                        <span>{u.is_active ? 'Active' : 'Deactivated'}</span>
                      </span>
                    </td>
                    <td className="p-3.5 font-mono text-[11px] text-slate-500">
                      {u.last_login_at ? new Date(u.last_login_at).toLocaleDateString() : 'Never'}
                    </td>
                    <td className="p-3.5 text-right">
                      {currentProfile?.role === 'super_admin' && u.id !== currentProfile.id ? (
                        <div className="flex items-center justify-end space-x-2">
                          <select
                            value={u.role}
                            onChange={(e) => handleUpdateUserRole(u.id, e.target.value)}
                            className="text-[11px] font-semibold border rounded-lg px-2 py-1 bg-white border-slate-300"
                          >
                            <option value="focal_officer">Focal Officer</option>
                            <option value="super_admin">Super Admin</option>
                            <option value="viewer">Viewer</option>
                          </select>

                          <button
                            onClick={() => handleToggleUserStatus(u.id, u.is_active)}
                            className={`px-2.5 py-1 text-[11px] font-bold rounded-lg border transition-colors ${
                              u.is_active 
                                ? 'text-red-600 border-red-200 hover:bg-red-50' 
                                : 'text-emerald-600 border-emerald-200 hover:bg-emerald-50'
                            }`}
                          >
                            {u.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-400 italic">Protected</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Invite Staff Modal */}
      {isInviteModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Provision Staff Account</h3>
                <p className="text-xs text-slate-400">Authorize a new TESDA Davao del Sur staff member.</p>
              </div>
              <button onClick={() => setIsInviteModalOpen(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>

            <form onSubmit={handleInviteUser} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Official Email Address</label>
                <input
                  type="email"
                  required
                  value={inviteForm.email}
                  onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                  placeholder="curator@example.com"
                  className="w-full px-3 py-2 border rounded-xl focus:ring-2 focus:ring-tesda-blue border-slate-300"
                />
              </div>

              <div>
                <label className="font-semibold block mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={inviteForm.full_name}
                  onChange={(e) => setInviteForm({ ...inviteForm, full_name: e.target.value })}
                  placeholder="e.g. Maria Santos"
                  className="w-full px-3 py-2 border rounded-xl focus:ring-2 focus:ring-tesda-blue border-slate-300"
                />
              </div>

              <div>
                <label className="font-semibold block mb-1">Position Title</label>
                <input
                  type="text"
                  value={inviteForm.position_title}
                  onChange={(e) => setInviteForm({ ...inviteForm, position_title: e.target.value })}
                  placeholder="e.g. Senior TESD Specialist"
                  className="w-full px-3 py-2 border rounded-xl border-slate-300"
                />
              </div>

              <div>
                <label className="font-semibold block mb-1">System Role</label>
                <select
                  value={inviteForm.role}
                  onChange={(e) => setInviteForm({ ...inviteForm, role: e.target.value })}
                  className="w-full px-3 py-2 border rounded-xl border-slate-300"
                >
                  <option value="focal_officer">Focal Officer (Manage Registry &amp; Ingestion)</option>
                  <option value="super_admin">Super Admin (Full Provincial Clearance &amp; RBAC)</option>
                  <option value="viewer">Viewer (Read-only operations)</option>
                </select>
              </div>

              <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-100 text-[11px] text-blue-900">
                <strong>Initial Credentials:</strong> A random one-time temporary password will be generated on creation and shown once.
              </div>

              <div className="pt-3 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsInviteModalOpen(false)}
                  className="px-4 py-2 border rounded-xl font-bold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-tesda-navy hover:bg-slate-800 text-white rounded-xl font-bold disabled:opacity-50"
                >
                  {submitting ? 'Creating Account...' : 'Create Staff Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
