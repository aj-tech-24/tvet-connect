'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { MOTION_EASE } from '@/components/common/MotionPrimitives';
import {
  MapPin,
  Phone,
  User,
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  UploadCloud,
  ExternalLink,
} from 'lucide-react';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { invalidateTvetQueries } from '@/lib/hooks/useTvetData';

interface AdminCbtvetCenter {
  id: string;
  name: string;
  category: string;
  municipality: string | null;
  address: string;
  contact_number: string | null;
  focal_person: string | null;
  maps_url: string | null;
  latitude?: number | null;
  longitude?: number | null;
  updated_at: string;
}

const EMPTY_FORM = {
  id: '',
  name: '',
  category: 'Municipality',
  municipality: '',
  address: '',
  contact_number: '',
  focal_person: '',
  maps_url: '',
  latitude: '',
  longitude: '',
};

export default function AdminCbtvetCentersPage() {
  const queryClient = useQueryClient();
  const shouldReduceMotion = useReducedMotion();
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const { data: centers = [], isLoading } = useQuery<AdminCbtvetCenter[]>({
    queryKey: ['admin-cbtvet-centers'],
    queryFn: async () => {
      const res = await fetch('/api/admin/cbtvet-centers');
      const json = await res.json();
      if (!json.success) {
        throw new Error(json.error || 'Failed to load CBTVET centers');
      }
      return json.data || [];
    },
    staleTime: 2 * 60 * 1000,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return centers;
    return centers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q) ||
        (c.focal_person || '').toLowerCase().includes(q) ||
        (c.municipality || '').toLowerCase().includes(q) ||
        (c.category || '').toLowerCase().includes(q)
    );
  }, [centers, search]);

  const openCreateModal = () => {
    setForm(EMPTY_FORM);
    setIsModalOpen(true);
  };

  const openEditModal = (center: AdminCbtvetCenter) => {
    setForm({
      id: center.id,
      name: center.name,
      category: center.category || 'Municipality',
      municipality: center.municipality || '',
      address: center.address,
      contact_number: center.contact_number || '',
      focal_person: center.focal_person || '',
      maps_url: center.maps_url || '',
      latitude: center.latitude != null ? String(center.latitude) : '',
      longitude: center.longitude != null ? String(center.longitude) : '',
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.address.trim()) {
      toast.error('Center name and address are required.');
      return;
    }
    setSaving(true);
    try {
      const isEdit = Boolean(form.id);
      const res = await fetch('/api/admin/cbtvet-centers', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!json.success) {
        throw new Error(json.error || 'Failed to save CBTVET center');
      }
      toast.success(isEdit ? 'CBTVET center updated' : 'CBTVET center added');
      setIsModalOpen(false);
      invalidateTvetQueries(queryClient);
    } catch (err: any) {
      toast.error(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (center: AdminCbtvetCenter) => {
    if (!window.confirm(`Delete "${center.name}" from the CBTVET Centers Registry?`)) {
      return;
    }
    setDeletingId(center.id);
    try {
      const res = await fetch(
        `/api/admin/cbtvet-centers?id=${encodeURIComponent(center.id)}`,
        { method: 'DELETE' }
      );
      const json = await res.json();
      if (!json.success) {
        throw new Error(json.error || 'Failed to delete CBTVET center');
      }
      toast.success('CBTVET center removed');
      invalidateTvetQueries(queryClient);
    } catch (err: any) {
      toast.error(err.message || 'Delete failed');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-xs font-bold text-tesda-blue uppercase tracking-wider mb-1">
            <MapPin className="w-4 h-4" />
            <span>Community-Based TVET</span>
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight">
            CBTVET Centers Registry
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage Community-Based TVET Centers across Davao del Sur municipalities or bulk import updates from Excel.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/admin/import"
            className="px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
          >
            <UploadCloud className="w-4 h-4 text-tesda-blue" />
            <span>Import Excel</span>
          </Link>
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2.5 rounded-xl bg-tesda-blue hover:bg-tesda-darkblue text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add CBTVET Center</span>
          </button>
        </div>
      </div>

      {/* Search & Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search center, municipality, focal person..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 outline-none focus:border-tesda-blue"
            />
          </div>
          <div className="text-xs font-semibold text-slate-500">
            Showing <span className="font-mono text-slate-900">{filtered.length}</span> of{' '}
            <span className="font-mono text-slate-900">{centers.length}</span> centers
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">CBTVET Center</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Address</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Focal Person</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                Array.from({ length: 3 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={6} className="px-5 py-4">
                      <div className="h-4 bg-slate-100 rounded w-2/3 animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                    No CBTVET centers found. Add one manually or upload an Excel file via TMIS Importer.
                  </td>
                </tr>
              ) : (
                filtered.map((center) => (
                  <tr key={center.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-5 py-3.5 align-top">
                      <div className="font-bold text-slate-900">{center.name}</div>
                      {center.municipality && (
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          LGU: {center.municipality}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-top whitespace-nowrap">
                      <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-tesda-blue border border-blue-200">
                        {center.category}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 align-top text-slate-600 max-w-xs">
                      <div>{center.address}</div>
                      {center.maps_url && (
                        <a
                          href={center.maps_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-tesda-blue hover:underline mt-1"
                        >
                          <span>Maps link</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-top font-mono text-slate-700 whitespace-nowrap">
                      {center.contact_number ? (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3 h-3 text-slate-400" />
                          <span>{center.contact_number}</span>
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-top text-slate-700 whitespace-nowrap">
                      {center.focal_person ? (
                        <span className="inline-flex items-center gap-1">
                          <User className="w-3 h-3 text-slate-400" />
                          <span>{center.focal_person}</span>
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(center)}
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-blue-50 hover:border-blue-200 text-slate-600 hover:text-tesda-blue transition-colors cursor-pointer"
                          title="Edit CBTVET center"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === center.id}
                          onClick={() => handleDelete(center)}
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-red-50 hover:border-red-200 text-slate-600 hover:text-red-600 transition-colors cursor-pointer disabled:opacity-50"
                          title="Delete CBTVET center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0.01 : 0.18 }}
            className="fixed inset-0 z-50 bg-[#0F172A]/55 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
              transition={{ duration: shouldReduceMotion ? 0.01 : 0.2, ease: MOTION_EASE }}
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <h2 className="font-display text-sm font-bold text-[#0F172A]">
                  {form.id ? 'Edit CBTVET Center' : 'Add CBTVET Center'}
                </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  CBTVET Center Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. CBTVET Center - LGU Matanao"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 outline-none focus:border-tesda-blue"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Category</label>
                  <input
                    type="text"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    placeholder="Municipality"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 outline-none focus:border-tesda-blue"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Municipality / City
                  </label>
                  <input
                    type="text"
                    value={form.municipality}
                    onChange={(e) => setForm({ ...form, municipality: e.target.value })}
                    placeholder="e.g. Matanao"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 outline-none focus:border-tesda-blue"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Address *</label>
                <input
                  type="text"
                  required
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Full address"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 outline-none focus:border-tesda-blue"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Contact Number
                  </label>
                  <input
                    type="text"
                    value={form.contact_number}
                    onChange={(e) => setForm({ ...form, contact_number: e.target.value })}
                    placeholder="e.g. 09392862111"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 outline-none focus:border-tesda-blue"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Focal Person
                  </label>
                  <input
                    type="text"
                    value={form.focal_person}
                    onChange={(e) => setForm({ ...form, focal_person: e.target.value })}
                    placeholder="Focal person name"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 outline-none focus:border-tesda-blue"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Google Maps Link (optional)
                </label>
                <input
                  type="url"
                  value={form.maps_url}
                  onChange={(e) => setForm({ ...form, maps_url: e.target.value })}
                  placeholder="https://maps.app.goo.gl/..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 outline-none focus:border-tesda-blue"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Latitude (auto from Plus Code)
                  </label>
                  <input
                    type="text"
                    value={form.latitude}
                    onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                    placeholder="e.g. 6.709562"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono outline-none focus:border-tesda-blue"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Longitude (auto from Plus Code)
                  </label>
                  <input
                    type="text"
                    value={form.longitude}
                    onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                    placeholder="e.g. 125.217687"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono outline-none focus:border-tesda-blue"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-tesda-blue hover:bg-tesda-darkblue text-white font-bold shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : form.id ? 'Save Changes' : 'Create Center'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
