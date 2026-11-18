'use client';

import React, { useState, useEffect } from 'react';
import { History, RefreshCw, Shield, PieChart, Users, FileText } from 'lucide-react';
import { toast } from 'sonner';

interface AuditLog {
  id: string;
  created_at: string;
  actor_user_id: string;
  action: string;
  target_table: string;
  record_id?: string;
  metadata?: any;
}

export default function AdminAuditPage() {
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(true);
  const [gadData, setGadData] = useState<any>(null);
  const [loadingGad, setLoadingGad] = useState(true);
  const [filterAction, setFilterAction] = useState('ALL');

  useEffect(() => {
    fetchAuditLogs();
    fetchGadReports();
  }, []);

  async function fetchAuditLogs() {
    setLoadingAudit(true);
    try {
      const res = await fetch('/api/admin/audit-logs');
      const data = await res.json();
      if (data.success) {
        setAuditLogs(data.data || []);
      }
    } catch (e: any) {
      toast.error('Failed to load audit logs', { description: e.message });
    } finally {
      setLoadingAudit(false);
    }
  }

  async function fetchGadReports() {
    setLoadingGad(true);
    try {
      const res = await fetch('/api/admin/gad-reports');
      const data = await res.json();
      if (data.success) {
        setGadData(data.data);
      }
    } catch (e: any) {
      toast.error('Failed to load GAD data', { description: e.message });
    } finally {
      setLoadingGad(false);
    }
  }

  const filteredLogs = auditLogs.filter(log => {
    if (filterAction === 'ALL') return true;
    return log.action.toUpperCase().includes(filterAction);
  });

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center space-x-2 text-xs font-bold text-tesda-blue uppercase tracking-wider mb-1">
            <History className="w-4 h-4 text-tesda-blue" />
            <span>Republic Act No. 10173 Compliance</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Immutable Audit Trail &amp; GAD Analytics
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Tamper-evident system logs tracking all PII access and administrative mutations, plus Gender and Development (GAD) sex-disaggregated reporting.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => {
              fetchAuditLogs();
              fetchGadReports();
            }}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors flex items-center space-x-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh All Data</span>
          </button>
        </div>
      </div>

      {/* GAD (Gender and Development) Executive Analytics */}
      <div>
        <div className="flex items-center space-x-2 text-xs font-bold text-slate-700 uppercase tracking-wider mb-3">
          <PieChart className="w-4 h-4 text-tesda-navy" />
          <span>Gender and Development (GAD) Disaggregated Statistics</span>
        </div>

        {loadingGad ? (
          <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center text-xs text-slate-400">
            Calculating GAD demographic metrics...
          </div>
        ) : gadData ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
                Practitioner Sex Disaggregation
              </h3>
              <div className="grid grid-cols-2 gap-3">
                {gadData.sexBreakdown?.map((s: any) => (
                  <div key={s.sex} className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-center">
                    <div className="text-2xl font-black font-mono text-slate-900">{s.count}</div>
                    <div className="text-[11px] font-bold text-slate-500 mt-1">{s.sex}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm md:col-span-2">
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
                Practitioner Role Representation by Sex
              </h3>
              <div className="space-y-2">
                {gadData.roleBySex?.map((r: any) => (
                  <div key={r.role_type} className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex justify-between items-center text-xs">
                    <span className="font-bold text-slate-800">{r.role_type}</span>
                    <div className="flex items-center space-x-3 font-mono text-[11px]">
                      <span className="text-blue-600 font-semibold">{r.male} Male</span>
                      <span className="text-slate-300">&bull;</span>
                      <span className="text-pink-600 font-semibold">{r.female} Female</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Immutable Audit Logs Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="p-4 bg-slate-50/80 border-b border-slate-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div className="flex items-center space-x-2">
            <Shield className="w-4 h-4 text-emerald-600" />
            <span className="font-bold text-xs text-slate-800 uppercase tracking-wider">
              Immutable RA 10173 Audit Trail ({auditLogs.length} events logged)
            </span>
          </div>

          <div className="flex items-center space-x-2">
            <span className="text-[11px] text-slate-400 font-semibold">Filter:</span>
            <select
              value={filterAction}
              onChange={(e) => setFilterAction(e.target.value)}
              className="text-xs border rounded-lg px-2.5 py-1 bg-white border-slate-300 text-slate-700"
            >
              <option value="ALL">All Actions</option>
              <option value="IMPORT">Imports (ETL)</option>
              <option value="CREATE">Create</option>
              <option value="UPDATE">Update</option>
              <option value="DELETE">Delete</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-slate-100/60 text-slate-600 uppercase font-semibold">
              <tr>
                <th className="p-3.5">Timestamp</th>
                <th className="p-3.5">Actor</th>
                <th className="p-3.5">Action</th>
                <th className="p-3.5">Target Table</th>
                <th className="p-3.5">Metadata Payload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loadingAudit ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-400 font-sans">Loading audit trail...</td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-400 font-sans">No audit logs matching selection.</td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                    <td className="p-3.5 text-slate-500 whitespace-nowrap">{new Date(log.created_at).toLocaleString()}</td>
                    <td className="p-3.5 font-bold text-slate-800">{log.actor_user_id || 'system'}</td>
                    <td className="p-3.5">
                      <span className="bg-blue-50 text-tesda-blue px-2 py-0.5 rounded font-bold border border-blue-200">
                        {log.action}
                      </span>
                    </td>
                    <td className="p-3.5 text-slate-600">{log.target_table}</td>
                    <td className="p-3.5 text-slate-500 max-w-sm truncate">
                      {log.metadata ? (
                        <span title={JSON.stringify(log.metadata, null, 2)}>
                          {JSON.stringify(log.metadata)}
                        </span>
                      ) : (
                        '-'
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
