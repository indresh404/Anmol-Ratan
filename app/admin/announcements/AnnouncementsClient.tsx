'use client';

import { useEffect, useState } from 'react';
import { Megaphone, Plus, X, Check } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { AnnouncementItem } from '@/lib/admin/types';

export function AnnouncementsClient() {
  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [scope, setScope] = useState<'' | AnnouncementItem['scope']>('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/admin/announcements', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.announcements) setItems(data.announcements);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (!scope) return;
    const res = await fetch('/api/admin/announcements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        title: title.trim(),
        message: message.trim(),
        scope,
      }),
    });
    const data = await res.json();
    if (res.ok && data?.announcement) {
      setItems((prev) => [data.announcement, ...prev]);
      setNotice('Announcement published.');
    } else {
      setNotice(data.error || 'Failed to publish announcement.');
    }
    setShowCreate(false);
    setTitle('');
    setMessage('');
    setTimeout(() => setNotice(''), 3500);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Society Notices"
        description="Post maintenance reminders and important updates for residents (Sample Data)"
        actions={
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-medium hover:bg-blue-700 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Announcement
          </button>
        }
      />

      {notice && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
          <Check className="w-4 h-4 shrink-0" />
          {notice}
        </div>
      )}

      <div className="space-y-4">
        {items.map((item) => (
          <div
            key={item.id}
            className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-2"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center shrink-0">
                  <Megaphone className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
                  <p className="text-xs text-slate-500">
                    {item.publishedDate} · Scope: {item.scope} · By {item.author}
                  </p>
                </div>
              </div>
              <StatusBadge status={item.status} />
            </div>
            <p className="text-sm text-slate-600 pl-10">{item.message}</p>
          </div>
        ))}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <form
            onSubmit={handlePublish}
            className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Create Announcement</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Recipient Scope
                </label>
                <select
                  value={scope}
                  onChange={(e) => setScope(e.target.value as '' | AnnouncementItem['scope'])}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                  required
                >
                  <option value="">Select recipients</option>
                  <option value="All Residents">All Residents</option>
                  <option value="Wing A">Wing A</option>
                  <option value="Wing B">Wing B</option>
                  <option value="Wing C">Wing C</option>
                  <option value="Owners Only">Owners Only</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Message</label>
                <textarea
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  required
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-medium hover:bg-blue-700 cursor-pointer"
              >
                Publish
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
