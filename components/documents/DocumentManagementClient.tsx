'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { ConfirmationDialog } from '@/components/super-admin/ConfirmationDialog';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import {
  DOCUMENT_CATEGORIES,
  SOCIETY_DOCUMENT_MAX_BYTES,
  formatFileSize,
  type DocumentCategory,
} from '@/lib/storage/constants';

interface DocumentRecord {
  document_id: number;
  document_name: string;
  description: string;
  category: DocumentCategory | string;
  original_filename: string;
  mime_type: string;
  file_size_bytes: number;
  uploaded_by: string;
  uploaded_by_name: string;
  uploaded_at: string;
  updated_at: string;
}

interface DocumentManagementClientProps {
  canManage: boolean;
  residentAccess?: boolean;
}

const CATEGORY_STYLES: Record<string, string> = {
  Legal: 'bg-violet-50 text-violet-700 border-violet-200',
  Financial: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Meetings: 'bg-blue-50 text-blue-700 border-blue-200',
  Notices: 'bg-amber-50 text-amber-700 border-amber-200',
  Rules: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  Other: 'bg-slate-100 text-slate-700 border-slate-200',
};

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value || '—';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

async function getResidentHeaders(residentAccess: boolean): Promise<HeadersInit> {
  if (!residentAccess) return {};
  const supabase = getSupabaseBrowserClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error('Your session has expired. Please sign in again.');
  return { Authorization: `Bearer ${session.access_token}` };
}

export function DocumentManagementClient({
  canManage,
  residentAccess = false,
}: DocumentManagementClientProps) {
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | DocumentCategory>('All');

  const [previewDoc, setPreviewDoc] = useState<DocumentRecord | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<DocumentRecord | null>(null);
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formCategory, setFormCategory] = useState<DocumentCategory>('Legal');
  const [formFile, setFormFile] = useState<File | null>(null);
  const [formError, setFormError] = useState('');
  const [formSubmitting, setFormSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<DocumentRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/documents', {
        cache: 'no-store',
        headers: await getResidentHeaders(residentAccess),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Failed to load documents.');
      setDocuments((json.documents ?? []) as DocumentRecord[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load documents.');
    } finally {
      setLoading(false);
    }
  }, [residentAccess]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!previewDoc) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPreviewDoc(null);
        setPreviewUrl('');
        setPreviewError('');
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [previewDoc]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((doc) => {
      if (categoryFilter !== 'All' && doc.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        doc.document_name.toLowerCase().includes(q) ||
        doc.description.toLowerCase().includes(q) ||
        doc.original_filename.toLowerCase().includes(q) ||
        String(doc.category).toLowerCase().includes(q)
      );
    });
  }, [documents, search, categoryFilter]);

  function openUpload() {
    setEditingDoc(null);
    setFormName('');
    setFormDescription('');
    setFormCategory('Legal');
    setFormFile(null);
    setFormError('');
    setFormOpen(true);
  }

  function openEdit(doc: DocumentRecord) {
    setEditingDoc(doc);
    setFormName(doc.document_name);
    setFormDescription(doc.description || '');
    setFormCategory(
      (DOCUMENT_CATEGORIES as readonly string[]).includes(doc.category)
        ? (doc.category as DocumentCategory)
        : 'Other'
    );
    setFormFile(null);
    setFormError('');
    setFormOpen(true);
  }

  function handleFormFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setFormFile(null);
      return;
    }
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setFormError('Only PDF files are allowed.');
      e.target.value = '';
      setFormFile(null);
      return;
    }
    if (file.size > SOCIETY_DOCUMENT_MAX_BYTES) {
      setFormError('PDF file must be 20 MB or smaller.');
      e.target.value = '';
      setFormFile(null);
      return;
    }
    setFormError('');
    setFormFile(file);
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (formSubmitting) return;
    setFormError('');

    const name = formName.trim();
    const description = formDescription.trim();
    if (name.length < 2 || name.length > 160) {
      setFormError('Document name must be between 2 and 160 characters.');
      return;
    }
    if (description.length > 1000) {
      setFormError('Description must be 1000 characters or fewer.');
      return;
    }
    if (!editingDoc && !formFile) {
      setFormError('Select a PDF file to upload.');
      return;
    }
    if (formFile) {
      if (!formFile.name.toLowerCase().endsWith('.pdf')) {
        setFormError('Only PDF files are allowed.');
        return;
      }
      if (formFile.size > SOCIETY_DOCUMENT_MAX_BYTES) {
        setFormError('PDF file must be 20 MB or smaller.');
        return;
      }
    }

    setFormSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('name', name);
      formData.append('description', description);
      formData.append('category', formCategory);
      if (formFile) formData.append('file', formFile, formFile.name);

      const url = editingDoc
        ? `/api/super-admin/documents/${editingDoc.document_id}`
        : '/api/super-admin/documents';
      const res = await fetch(url, {
        method: editingDoc ? 'PATCH' : 'POST',
        body: formData,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not save the document.');

      setFormOpen(false);
      setNotice(
        json?.warning ||
          (editingDoc
            ? formFile
              ? 'Document PDF replaced successfully.'
              : 'Document details updated successfully.'
            : 'PDF document uploaded successfully.')
      );
      await load();
      setTimeout(() => setNotice(''), 5000);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save the document.');
    } finally {
      setFormSubmitting(false);
    }
  }

  async function openPreview(doc: DocumentRecord) {
    setPreviewDoc(doc);
    setPreviewUrl('');
    setPreviewError('');
    setPreviewLoading(true);
    try {
      const res = await fetch(`/api/documents/${doc.document_id}/url?mode=preview`, {
        cache: 'no-store',
        headers: await getResidentHeaders(residentAccess),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not open the PDF preview.');
      setPreviewUrl(String(json.url || ''));
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Could not open the PDF preview.');
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handleDownload(doc: DocumentRecord) {
    setError('');
    try {
      const res = await fetch(`/api/documents/${doc.document_id}/url?mode=download`, {
        cache: 'no-store',
        headers: await getResidentHeaders(residentAccess),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not download the document.');
      const url = String(json.url || '');
      if (!url) throw new Error('Download link could not be generated.');
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = doc.original_filename || `${doc.document_name}.pdf`;
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not download the document.');
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setError('');
    try {
      const res = await fetch(`/api/super-admin/documents/${deleteTarget.document_id}`, {
        method: 'DELETE',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not delete the document.');
      setDeleteTarget(null);
      setNotice('Document deleted successfully.');
      await load();
      setTimeout(() => setNotice(''), 5000);
    } catch (err) {
      setDeleteTarget(null);
      setError(err instanceof Error ? err.message : 'Could not delete the document.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Society Documents"
        description={
          canManage
            ? 'Upload, replace, preview and manage important society PDF documents.'
            : 'Search, preview and download society PDF documents.'
        }
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
            {canManage && (
              <button
                type="button"
                onClick={openUpload}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                <Upload className="h-4 w-4" /> Upload PDF
              </button>
            )}
          </div>
        }
      />

      {notice && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {notice}
          </span>
          <button type="button" onClick={() => setNotice('')} aria-label="Dismiss message">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {error && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </span>
          <button type="button" onClick={() => setError('')} aria-label="Dismiss error">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 md:flex-row md:items-center md:justify-between">
          <div className="relative w-full md:max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search documents by name or description"
              aria-label="Search documents"
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="document-category-filter" className="text-xs font-medium text-slate-500">
              Category
            </label>
            <select
              id="document-category-filter"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'All' | DocumentCategory)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
            >
              <option value="All">All Categories</option>
              {DOCUMENT_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
            <span className="ml-1 whitespace-nowrap text-xs text-slate-400">
              {filtered.length} of {documents.length}
            </span>
          </div>
        </div>

        {loading && documents.length === 0 ? (
          <div className="flex items-center justify-center gap-2 p-12 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading society documents...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <FileText className="h-6 w-6" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">
              {documents.length === 0 ? 'No society documents uploaded yet' : 'No documents match your filters'}
            </h3>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
              {documents.length === 0 && canManage
                ? 'Upload a society PDF to make it available for residents to preview and download.'
                : documents.length === 0
                  ? 'Documents shared by your society administrator will appear here.'
                  : 'Try a different search term or category.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 text-left font-medium">Document</th>
                  <th className="px-4 py-3 text-left font-medium">Category</th>
                  <th className="px-4 py-3 text-left font-medium">Uploaded</th>
                  <th className="px-4 py-3 text-left font-medium">Size</th>
                  <th className="px-5 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((doc) => (
                  <tr key={doc.document_id} className="align-top hover:bg-slate-50/60">
                    <td className="px-5 py-4">
                      <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-red-100 bg-red-50 text-red-600">
                          <FileText className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 max-w-xl">
                          <p className="font-semibold text-slate-900">{doc.document_name}</p>
                          {doc.description && (
                            <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                              {doc.description}
                            </p>
                          )}
                          <p className="mt-1 truncate text-[11px] text-slate-400">
                            {doc.original_filename}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          CATEGORY_STYLES[String(doc.category)] || CATEGORY_STYLES.Other
                        }`}
                      >
                        {doc.category}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-600">
                      <p>{formatDateTime(doc.uploaded_at)}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        By {doc.uploaded_by_name || 'Administrator'}
                      </p>
                    </td>
                    <td className="px-4 py-4 text-xs font-medium text-slate-600">
                      {formatFileSize(doc.file_size_bytes)}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => void openPreview(doc)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" /> Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownload(doc)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Download className="h-3.5 w-3.5" /> Download
                        </button>
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(doc)}
                              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
                            >
                              <RefreshCw className="h-3.5 w-3.5" /> Replace
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(doc)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Delete
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {editingDoc ? 'Replace Document' : 'Upload PDF Document'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  PDF only · Maximum size 20 MB
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                disabled={formSubmitting}
                className="text-slate-400 hover:text-slate-700 disabled:opacity-50"
                aria-label="Close document form"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleFormSubmit} className="space-y-4 p-5">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {formError}
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Document name <span className="text-red-500">*</span>
                </label>
                <input
                  required
                  maxLength={160}
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Society Bye-laws 2026"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Category <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as DocumentCategory)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                >
                  {DOCUMENT_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Description</label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Short description of this document..."
                  className="w-full resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  PDF file {!editingDoc && <span className="text-red-500">*</span>}
                </label>
                {editingDoc && (
                  <p className="mb-2 truncate text-[11px] text-slate-500">
                    Current file: {editingDoc.original_filename}
                  </p>
                )}
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={handleFormFileChange}
                  disabled={formSubmitting}
                  className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs file:mr-3 file:rounded-md file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-blue-700 hover:file:bg-blue-100"
                />
                {formFile && (
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    Selected: {formFile.name} · {formatFileSize(formFile.size)}
                  </p>
                )}
                {editingDoc && !formFile && (
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    Leave empty to update only name, category or description.
                  </p>
                )}
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  disabled={formSubmitting}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {formSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {formSubmitting
                    ? editingDoc
                      ? 'Saving...'
                      : 'Uploading...'
                    : editingDoc
                      ? 'Save Changes'
                      : 'Upload Document'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewDoc &&
        typeof document !== 'undefined' &&
        createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-0 sm:p-4">
          <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-white shadow-xl sm:h-[90dvh] sm:max-w-5xl sm:rounded-2xl sm:border sm:border-slate-200">
            <div className="flex flex-col gap-3 border-b border-slate-100 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-4">
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-base font-semibold text-slate-900">
                  {previewDoc.document_name}
                </h2>
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {previewDoc.category} · {previewDoc.original_filename}
                </p>
              </div>
              <div className="flex w-full shrink-0 items-center justify-end gap-1.5 sm:w-auto">
                <button
                  type="button"
                  onClick={() => void openPreview(previewDoc)}
                  disabled={previewLoading}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${previewLoading ? 'animate-spin' : ''}`} />
                  Reload
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownload(previewDoc)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                >
                  <Download className="h-3.5 w-3.5" /> Download
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewDoc(null);
                    setPreviewUrl('');
                    setPreviewError('');
                  }}
                  aria-label="Close preview"
                  className="ml-1 p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="relative min-h-0 flex-1 bg-slate-100">
              {previewLoading ? (
                <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" /> Generating secure preview link...
                </div>
              ) : previewError ? (
                <div className="flex h-full items-center justify-center p-6">
                  <div className="max-w-md rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-center text-sm text-red-700">
                    {previewError}
                  </div>
                </div>
              ) : previewUrl ? (
                <iframe
                  key={previewUrl}
                  src={previewUrl}
                  title={`PDF preview: ${previewDoc.document_name}`}
                  className="h-full w-full border-0 bg-white"
                />
              ) : null}
            </div>
          </div>
        </div>,
        document.body
      )}

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        title="Delete Document"
        message={
          deleteTarget
            ? `Delete "${deleteTarget.document_name}"? The PDF file and its metadata will be permanently removed.`
            : ''
        }
        confirmLabel={deleting ? 'Deleting...' : 'Delete Document'}
        variant="danger"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
}
