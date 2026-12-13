'use client';

import { useEffect, useState } from 'react';
import { ShieldCheck, Upload, CheckCircle2, XCircle, AlertCircle } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { PaymentConfiguration } from '@/lib/super-admin/types';

export function PaymentConfigClient() {
  const [configs, setConfigs] = useState<PaymentConfiguration[]>([]);
  const [upiId, setUpiId] = useState('');
  const [qrCodeUrl, setQrCodeUrl] = useState<string | null>(null);
  const [beneficiaryName, setBeneficiaryName] = useState('Anmol Ratan CHS Ltd');
  const [paymentInstructions, setPaymentInstructions] = useState('');
  const [accountHolder, setAccountHolder] = useState('Anmol Ratan Co-operative Housing Society Ltd');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [branchName, setBranchName] = useState('');
  const [effectiveDate, setEffectiveDate] = useState('2027-01-01');
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  async function loadConfigs() {
    const res = await fetch('/api/super-admin/payment-config');
    const data = await res.json();
    setConfigs(data.configs || []);
  }

  useEffect(() => {
    loadConfigs();
  }, []);

  function handleQrUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setQrCodeUrl(String(reader.result));
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setToast('');
    const res = await fetch('/api/super-admin/payment-config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        upiId,
        qrCodeUrl,
        beneficiaryName,
        paymentInstructions,
        accountHolder,
        bankName,
        accountNumber,
        ifscCode: ifscCode.toUpperCase(),
        branchName,
        effectiveDate,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Failed to submit configuration');
      return;
    }
    setUpiId('');
    setAccountNumber('');
    setToast('New payment configuration submitted for approval.');
    loadConfigs();
  }

  async function handleApproval(id: string, action: 'APPROVE' | 'REJECT') {
    await fetch('/api/super-admin/payment-config', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, action }),
    });
    loadConfigs();
  }

  const activeConfig = configs.find((c) => c.status === 'ACTIVE');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payment Configuration"
        description="Manage official society UPI & bank details. Activated configurations are protected and versioned."
      />

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4" />
          <span>{error}</span>
        </div>
      )}
      {toast && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{toast}</span>
        </div>
      )}

      {activeConfig && (
        <div className="bg-white rounded-xl border border-blue-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#2563EB]" />
              <h3 className="text-sm font-semibold text-slate-900">
                Active Payment Configuration (v{activeConfig.version})
              </h3>
              <StatusBadge status={activeConfig.status} />
            </div>
            <p className="text-xs text-slate-600">
              UPI: <span className="font-medium text-slate-900">{activeConfig.upiId}</span> • Bank:{' '}
              <span className="font-medium text-slate-900">{activeConfig.bankName}</span> ({activeConfig.accountNumberMasked}) • IFSC:{' '}
              <span className="font-medium text-slate-900">{activeConfig.ifscCode}</span>
            </p>
          </div>
          {activeConfig.qrCodeUrl && (
            <img src={activeConfig.qrCodeUrl} alt="Active UPI QR" className="w-16 h-16 rounded-lg border border-slate-200 object-contain" />
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleSubmit} className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Submit New Payment Configuration</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">UPI ID</label>
              <input
                type="text"
                required
                placeholder="society@bank"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Beneficiary Name</label>
              <input
                type="text"
                required
                value={beneficiaryName}
                onChange={(e) => setBeneficiaryName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Account Holder</label>
              <input
                type="text"
                required
                value={accountHolder}
                onChange={(e) => setAccountHolder(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Bank Name</label>
              <input
                type="text"
                required
                placeholder="e.g., HDFC Bank"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Account Number (will be masked)</label>
              <input
                type="password"
                required
                placeholder="Enter account number"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">IFSC Code</label>
              <input
                type="text"
                required
                placeholder="UTIB0000123"
                value={ifscCode}
                onChange={(e) => setIfscCode(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Branch</label>
              <input
                type="text"
                required
                placeholder="Vashi"
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Effective Date</label>
              <input
                type="date"
                required
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div className="flex items-end gap-3">
              <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer">
                <Upload className="w-4 h-4" />
                Upload QR Code
                <input type="file" accept="image/*" onChange={handleQrUpload} className="hidden" />
              </label>
              {qrCodeUrl && (
                <img src={qrCodeUrl} alt="QR Preview" className="w-10 h-10 rounded border border-slate-200 object-contain" />
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Payment Instructions</label>
            <textarea
              rows={2}
              value={paymentInstructions}
              onChange={(e) => setPaymentInstructions(e.target.value)}
              placeholder="Include flat number in remarks..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-medium rounded-lg cursor-pointer"
            >
              Submit for Approval
            </button>
          </div>
        </form>

        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Version History & Approvals</h3>
          <div className="space-y-3">
            {configs.map((c) => (
              <div key={c.id} className="p-3 rounded-lg bg-slate-50 border border-slate-100 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900">Version {c.version}</span>
                  <StatusBadge status={c.status} />
                </div>
                <p className="text-xs text-slate-600">
                  {c.upiId} • {c.bankName} ({c.accountNumberMasked})
                </p>
                {c.status === 'PENDING_APPROVAL' && (
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleApproval(c.id, 'APPROVE')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 text-white text-xs rounded hover:bg-emerald-700 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve & Activate
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApproval(c.id, 'REJECT')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-red-600 text-white text-xs rounded hover:bg-red-700 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
