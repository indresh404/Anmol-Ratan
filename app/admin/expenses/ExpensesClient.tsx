'use client';

import { useEffect, useMemo, useState } from 'react';
import { Plus, Receipt, X, Check, Search } from 'lucide-react';
import { PageHeader } from '@/components/super-admin/PageHeader';
import { StatCard } from '@/components/super-admin/StatCard';
import { StatusBadge } from '@/components/super-admin/StatusBadge';
import { formatINR, rupeesToPaise } from '@/lib/super-admin/money';
import { ExpenseCategory, ExpenseRecord, PaymentMethod } from '@/lib/admin/types';

const CATEGORIES: ExpenseCategory[] = [
  'Electricity',
  'Water',
  'Cleaning',
  'Security',
  'Repairs & Maintenance',
  'Lift Maintenance',
  'Gardening',
  'Staff Salaries',
  'Miscellaneous',
];

export function ExpensesClient() {
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [category, setCategory] = useState<'' | ExpenseCategory>('');
  const [vendor, setVendor] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [method, setMethod] = useState<'' | PaymentMethod>('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  useEffect(() => {
    let active = true;
    fetch('/api/admin/expenses', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.expenses) return;
        setExpenses(
          data.expenses.map((e: Record<string, unknown>) => ({
            id: String(e.id),
            expenseCode: String(e.expense_code),
            category: e.category as ExpenseCategory,
            vendor: String(e.vendor),
            description: String(e.description),
            amountPaise: Number(e.amount_paise || 0),
            expenseDate: String(e.expense_date || ''),
            paymentMethod: e.payment_method as PaymentMethod,
            hasDocument: false,
            status: (e.status as ExpenseRecord['status']) || 'APPROVED',
            createdBy: 'Admin',
          }))
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const totalPaise = expenses.reduce((sum, expense) => sum + expense.amountPaise, 0);
  const approvedExpenses = expenses.filter((expense) => expense.status === 'APPROVED');
  const pendingExpenses = expenses.filter((expense) => expense.status === 'PENDING_APPROVAL');
  const filteredExpenses = useMemo(() => {
    const query = search.trim().toLowerCase();
    return expenses.filter((expense) => {
      if (categoryFilter !== 'ALL' && expense.category !== categoryFilter) return false;
      if (!query) return true;
      return [
        expense.expenseCode,
        expense.category,
        expense.vendor,
        expense.description,
        expense.expenseDate,
      ].some((value) => value.toLowerCase().includes(query));
    });
  }, [expenses, categoryFilter, search]);

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    if (!category || !method) return;
    const res = await fetch('/api/admin/expenses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        category,
        vendor: vendor.trim(),
        description: description.trim(),
        amountPaise: rupeesToPaise(Number(amount)),
        paymentMethod: method,
      }),
    });
    const data = await res.json();
    if (res.ok && data?.expense) {
      const exp = data.expense;
      setExpenses((prev) => [
        {
          id: exp.id,
          expenseCode: exp.expense_code,
          category: exp.category,
          vendor: exp.vendor,
          description: exp.description,
          amountPaise: exp.amount_paise,
          expenseDate: exp.expense_date,
          paymentMethod: exp.payment_method,
          hasDocument: false,
          status: exp.status,
          createdBy: 'Admin',
        },
        ...prev,
      ]);
      setNotice(`Expense ${exp.expense_code} saved.`);
    } else {
      setNotice(data.error || 'Failed to save expense.');
    }
    setShowAdd(false);
    setVendor('');
    setAmount('');
    setDescription('');
    setTimeout(() => setNotice(''), 3500);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Society Expenses"
        description="Record payments made for society services, maintenance, and supplies."
        actions={
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-medium hover:bg-blue-700 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Expense
          </button>
        }
      />

      {notice && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
          <Check className="w-4 h-4 shrink-0" />
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          title="Total recorded"
          value={formatINR(totalPaise)}
          subtitle={`${expenses.length} expense records`}
          icon={Receipt}
          tone="blue"
        />
        <StatCard
          title="Approved expenses"
          value={formatINR(approvedExpenses.reduce((sum, expense) => sum + expense.amountPaise, 0))}
          subtitle={`${approvedExpenses.length} approved records`}
          icon={Receipt}
          tone="emerald"
        />
        <StatCard
          title="Awaiting review"
          value={formatINR(pendingExpenses.reduce((sum, expense) => sum + expense.amountPaise, 0))}
          subtitle={`${pendingExpenses.length} pending records`}
          icon={Receipt}
          tone="amber"
        />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="flex flex-col sm:flex-row gap-3 p-4 border-b border-slate-100">
          <label className="relative flex-1">
            <span className="sr-only">Search expenses</span>
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search code, vendor, category, or description"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-sm"
            />
          </label>
          <label>
            <span className="sr-only">Filter by category</span>
            <select
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              className="w-full sm:w-auto px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
            >
              <option value="ALL">All categories</option>
              {CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500 uppercase">
                <th className="py-3 px-4">Reference & date</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Paid to</th>
                <th className="py-3 px-4">Payment method</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredExpenses.map((exp) => (
                <tr key={exp.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4">
                    <p className="font-medium text-slate-900 text-xs">{exp.expenseCode}</p>
                    <p className="text-[11px] text-slate-500">
                      {exp.expenseDate
                        ? new Date(`${exp.expenseDate}T00:00:00`).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })
                        : 'Date not available'}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-xs font-medium text-slate-700">{exp.category}</td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-slate-900 text-xs">{exp.vendor}</p>
                    <p className="text-[11px] text-slate-500 max-w-xs">
                      {exp.description}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    {exp.paymentMethod.replace(/_/g, ' ')}
                  </td>
                  <td className="py-3 px-4 text-right font-semibold text-slate-900">
                    {formatINR(exp.amountPaise)}
                  </td>
                  <td className="py-3 px-4">
                    <StatusBadge
                      status={exp.status === 'PENDING_APPROVAL' ? 'PENDING' : exp.status}
                    />
                  </td>
                </tr>
              ))}
              {filteredExpenses.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 px-4 text-center">
                    <p className="text-sm font-medium text-slate-700">
                      {expenses.length === 0 ? 'No expenses recorded yet' : 'No matching expenses'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {expenses.length === 0
                        ? 'Add an expense to start keeping track of society spending.'
                        : 'Try a different search or select another category.'}
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <form
            onSubmit={handleAddExpense}
            className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Record a society expense</h3>
                <p className="mt-1 text-xs text-slate-500">
                  The expense date is set to today automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as '' | ExpenseCategory)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                  required
                >
                  <option value="">Select category</option>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Vendor / Service Provider
                </label>
                <input
                  type="text"
                  value={vendor}
                  onChange={(e) => setVendor(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Amount (₹)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value as '' | PaymentMethod)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                    required
                  >
                    <option value="">Select method</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  What was this expense for?
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  required
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-medium hover:bg-blue-700 cursor-pointer"
              >
                Save Expense
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
