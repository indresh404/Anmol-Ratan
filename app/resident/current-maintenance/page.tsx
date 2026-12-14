
"use client";

import { useMemo } from "react";
import { Printer, FileText, CalendarDays, Building2 } from "lucide-react";

import ResidentShell, {
  getResidentSession,
} from "@/components/resident/ResidentShell";

import {
  CURRENT_MAINTENANCE_BILLS,
  PENDING_MAINTENANCE_BILLS,
  type MaintenanceBill,
} from "@/components/resident/types";

// ======================================================
// SOCIETY CONFIGURATION
// ======================================================

const SOCIETY = {
  name: "ANMOL RATAN CO-OPERATIVE HOUSING SOCIETY LTD.",
  address: "Society Address, Mumbai, Maharashtra, India",
  registration: "Registration No.: Update Registration Number",
};

const formatCurrency = (amount: number) =>
  `₹ ${Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

// ======================================================
// MAIN PAGE
// ======================================================

export default function CurrentMaintenancePage() {
  const resident = useMemo(() => getResidentSession(), []);

  const currentBill: MaintenanceBill = useMemo(() => {
    const unpaid = CURRENT_MAINTENANCE_BILLS.find(
      (bill) => bill.status !== "Paid"
    );

    return (
      unpaid ??
      CURRENT_MAINTENANCE_BILLS[0] ?? {
        id: "curr-dec-2026",
        month: "December 2026",
        amount: 3700,
        dueDate: "15 Dec 2026",
        status: "Pending",
        breakdown: [
          { label: "General Maintenance Charges", amount: 2200 },
          { label: "Water & Sinking Fund", amount: 850 },
          { label: "Security & Housekeeping", amount: 650 },
        ],
      }
    );
  }, []);

  const pastUnpaidBills = useMemo(
    () =>
      PENDING_MAINTENANCE_BILLS.filter(
        (bill) =>
          bill.id !== currentBill.id && bill.status !== "Paid"
      ),
    [currentBill.id]
  );

  const arrears = useMemo(
    () =>
      currentBill.status === "Paid"
        ? 0
        : pastUnpaidBills.reduce(
            (sum, bill) => sum + bill.amount,
            0
          ),
    [currentBill.status, pastUnpaidBills]
  );

  const isPaid = currentBill.status === "Paid";
  const currentAmount = currentBill.amount;
  const interest = 0;
  const totalDue = isPaid ? 0 : currentAmount + arrears + interest;

  const flatNumber = resident
    ? `Wing ${resident.wing} - Flat ${resident.flatNumber}`
    : "Wing A - Flat 101";

  const billNumber = currentBill.id.toUpperCase();

  const handlePrint = () => {
    window.print();
  };

  return (
    <ResidentShell>
      <style jsx global>{`
        /* ==========================================
           DOCUMENT BASE
        ========================================== */

        .maintenance-sheet {
          font-family: Arial, Helvetica, sans-serif;
          color: #171717;
          background: #ffffff;
          box-sizing: border-box;
          font-size: 11px;
        }

        .maintenance-sheet * {
          box-sizing: border-box;
        }

        /* ==========================================
           HEADER
        ========================================== */

        .society-header-image {
          width: 100%;
          height: 24mm;
          object-fit: contain;
          object-position: center;
          display: block;
        }

        .document-title {
          font-size: 14px;
          font-weight: 800;
          letter-spacing: 2.5px;
          text-align: center;
          padding: 6px 24px;
          border: 1.5px solid #222;
          display: inline-block;
        }

        /* ==========================================
           DETAILS
        ========================================== */

        .detail-label {
          color: #737373;
          font-size: 9px;
          font-weight: 700;
          letter-spacing: 0.65px;
          text-transform: uppercase;
        }

        .detail-value {
          color: #171717;
          font-size: 11px;
          font-weight: 700;
          margin-top: 3px;
        }

        .meta-box {
          border: 1px solid #dedede;
          border-radius: 6px;
          padding: 10px 12px;
          background: #fafafa;
        }

        .meta-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 5px 0;
          font-size: 10px;
        }

        .meta-row + .meta-row {
          border-top: 1px solid #e8e8e8;
        }

        /* ==========================================
           CHARGES TABLE
        ========================================== */

        .bill-table {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
        }

        .bill-table th {
          background: #f1f3f5;
          border-top: 1px solid #333;
          border-bottom: 1px solid #333;
          padding: 8px 9px;
          text-align: left;
          font-size: 10px;
          font-weight: 700;
        }

        .bill-table td {
          padding: 7px 9px;
          border-bottom: 1px solid #e8e8e8;
          font-size: 10.5px;
          line-height: 1.3;
        }

        .bill-table .amount {
          text-align: right;
          white-space: nowrap;
          font-variant-numeric: tabular-nums;
        }

        .bill-table tfoot td {
          border-top: 1px solid #333;
          border-bottom: 1px solid #333;
          padding: 8px 9px;
          font-weight: 800;
        }

        /* ==========================================
           SUMMARY
        ========================================== */

        .summary-card {
          border: 1px solid #dedede;
          border-radius: 6px;
          padding: 11px 12px;
        }

        .summary-heading {
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 0.9px;
          text-transform: uppercase;
          padding-bottom: 7px;
          border-bottom: 1px solid #e5e5e5;
          margin-bottom: 8px;
        }

        .summary-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 4px 0;
          font-size: 10px;
        }

        /* ==========================================
           SIGNATURES
        ========================================== */

        .signature-image {
          width: 105px;
          height: 39px;
          object-fit: contain;
          object-position: center bottom;
          display: block;
          margin: 0 auto;
        }

        .signature-label {
          width: 88%;
          margin: 1px auto 0;
          padding-top: 5px;
          border-top: 1px solid #333;
          font-size: 9px;
          font-weight: 700;
          text-align: center;
        }

        /* ==========================================
           PRINT: EXACTLY ONE A4 PAGE
        ========================================== */

        @media print {
          @page {
            size: A4 portrait;
            margin: 0;
          }

          html,
          body {
            width: 210mm !important;
            height: 297mm !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #fff !important;
            overflow: hidden !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          body * {
            visibility: hidden !important;
          }

          .print-root,
          .print-root * {
            visibility: visible !important;
          }

          .no-print {
            display: none !important;
          }

          .print-root {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 210mm !important;
            height: 297mm !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 9mm 12mm 8mm !important;
            overflow: hidden !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            page-break-after: avoid !important;
            page-break-before: avoid !important;
            break-after: avoid-page !important;
            break-before: avoid-page !important;
          }

          .society-header-image {
            height: 22mm !important;
          }

          .document-content {
            width: 100% !important;
          }

          .bill-table th {
            background: #f1f3f5 !important;
          }

          .summary-card,
          .meta-box,
          .important-notes {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }

          .signature-image {
            height: 34px !important;
            width: 100px !important;
          }

          .signature-label {
            padding-top: 4px !important;
          }

          * {
            animation: none !important;
            transition: none !important;
          }
        }
      `}</style>

      {/* ==========================================
          PAGE HEADER / ACTIONS
      ========================================== */}

      <div className="no-print max-w-5xl mx-auto px-4 sm:px-6 py-5">
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <FileText size={18} />
              </div>

              <div>
                <h2 className="text-lg font-bold text-[var(--text-primary)]">
                  Maintenance Bill
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Official monthly billing statement
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white px-4 py-2.5 text-sm font-semibold shadow-sm transition-all"
          >
            <Printer size={16} />
            Print A4 Bill
          </button>
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50/70 px-3 py-2.5 text-xs text-blue-800">
          <Printer size={14} />
          <span>
            Print-ready A4 document · Single page · No receipt section
          </span>
        </div>
      </div>

      {/* ==========================================
          BILL DOCUMENT
      ========================================== */}

      <div className="max-w-5xl mx-auto px-3 sm:px-6 pb-8">
        <main className="print-root maintenance-sheet document-content max-w-[800px] mx-auto rounded-xl border border-gray-200 shadow-sm px-5 py-6 sm:px-9 sm:py-7">

          {/* LETTERHEAD IMAGE */}
          <header>
            <img
              src="/header.jpg"
              alt="Society official letterhead"
              className="society-header-image"
            />
          </header>

          {/* DOCUMENT TITLE */}
          <div className="flex justify-center mt-3 mb-5">
            <h1 className="document-title">
              MAINTENANCE BILL
            </h1>
          </div>

          {/* RESIDENT + BILL DETAILS */}
          <section className="grid grid-cols-2 gap-5 mb-5">

            <div className="flex flex-col justify-center gap-4">
              <div>
                <p className="detail-label">Resident / Flat</p>
                <p className="detail-value text-[13px]">
                  {flatNumber}
                </p>
              </div>

              <div>
                <p className="detail-label">Billing Particulars</p>
                <p className="detail-value">
                  Maintenance for {currentBill.month}
                </p>
              </div>
            </div>

            <div className="meta-box">
              <div className="meta-row">
                <span className="text-gray-500">Bill Number</span>
                <strong>{billNumber}</strong>
              </div>

              <div className="meta-row">
                <span className="text-gray-500">Bill Date</span>
                <strong>—</strong>
              </div>

              <div className="meta-row">
                <span className="text-gray-500">Due Date</span>
                <strong>{currentBill.dueDate}</strong>
              </div>

              <div className="meta-row">
                <span className="text-gray-500">Payment Status</span>
                <strong
                  className={
                    isPaid ? "text-emerald-700" : "text-amber-700"
                  }
                >
                  {isPaid ? "PAID" : "PENDING"}
                </strong>
              </div>
            </div>
          </section>

          {/* CHARGES */}
          <section className="mb-5">
            <div className="flex justify-between items-center mb-2">
              <h2 className="text-[10px] font-extrabold tracking-wider uppercase">
                Particulars of Charges
              </h2>

              <span className="text-[9px] text-gray-500">
                Amount in INR
              </span>
            </div>

            <table className="bill-table">
              <thead>
                <tr>
                  <th style={{ width: "11%" }}>Sr. No.</th>
                  <th style={{ width: "64%" }}>
                    Nature of Charges
                  </th>
                  <th style={{ width: "25%" }} className="amount">
                    Amount (₹)
                  </th>
                </tr>
              </thead>

              <tbody>
                {currentBill.breakdown.map((item, index) => (
                  <tr key={item.label}>
                    <td>{index + 1}.</td>
                    <td>{item.label}</td>
                    <td className="amount font-semibold">
                      {formatCurrency(item.amount)}
                    </td>
                  </tr>
                ))}

                {currentBill.breakdown.length === 0 && (
                  <tr>
                    <td colSpan={3} className="text-center">
                      No charges recorded.
                    </td>
                  </tr>
                )}
              </tbody>

              <tfoot>
                <tr>
                  <td colSpan={2} className="text-right">
                    Current Month Total
                  </td>
                  <td className="amount">
                    {formatCurrency(currentAmount)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </section>

          {/* ARREARS + TOTAL */}
          <section className="grid grid-cols-2 gap-3 mb-5">

            <div className="summary-card">
              <h3 className="summary-heading">
                Breakup of Arrears
              </h3>

              <div className="summary-row">
                <span className="text-gray-600">
                  Previous Arrears
                </span>
                <strong>{formatCurrency(arrears)}</strong>
              </div>

              <div className="summary-row">
                <span className="text-gray-600">
                  Interest Arrears
                </span>
                <strong>{formatCurrency(interest)}</strong>
              </div>

              <div className="summary-row border-t border-gray-200 mt-2 pt-2">
                <strong>Total Arrears</strong>
                <strong>{formatCurrency(arrears + interest)}</strong>
              </div>
            </div>

            <div className="summary-card">
              <h3 className="summary-heading">
                Payment Summary
              </h3>

              <div className="summary-row">
                <span className="text-gray-600">Current Bill</span>
                <strong>{formatCurrency(currentAmount)}</strong>
              </div>

              <div className="summary-row">
                <span className="text-gray-600">Arrears</span>
                <strong>{formatCurrency(arrears)}</strong>
              </div>

              <div className="summary-row">
                <span className="text-gray-600">Interest</span>
                <strong>{formatCurrency(interest)}</strong>
              </div>

              <div className="border-t-2 border-gray-900 mt-2 pt-2 flex justify-between items-center gap-2">
                <div>
                  <p className="font-extrabold text-[11px]">
                    Amount Due
                  </p>
                  <p className="text-[8px] text-gray-500 mt-0.5">
                    Total payable
                  </p>
                </div>

                <p className="font-extrabold text-[15px] whitespace-nowrap">
                  {formatCurrency(totalDue)}
                </p>
              </div>
            </div>
          </section>

          {/* AMOUNT + NOTES */}
          <section className="mb-5">
            <div className="flex items-center justify-between border-b border-gray-200 pb-2 mb-3">
              <div>
                <p className="detail-label">Total Amount Payable</p>
                <p className="font-extrabold text-[15px] mt-1">
                  {formatCurrency(totalDue)}
                </p>
              </div>

              <div className="text-right">
                <p className="detail-label">Billing Period</p>
                <p className="font-bold text-[11px] mt-1">
                  {currentBill.month}
                </p>
              </div>
            </div>

            <div className="important-notes rounded-md bg-gray-50 border border-gray-200 px-3 py-2.5">
              <p className="font-bold text-[9px] mb-1.5">
                IMPORTANT NOTES
              </p>

              <div className="text-[8.5px] text-gray-600 leading-[1.5] space-y-0.5">
                <p>1. Kindly pay the maintenance bill on or before the due date.</p>
                <p>2. Interest on outstanding dues will be charged as per applicable society rules.</p>
                <p>3. Contact the society office in case of any billing discrepancy.</p>
              </div>
            </div>
          </section>

          {/* SIGNATURES */}
          <section className="mt-5">
            <p className="text-right font-bold text-[9px] mb-2">
              For {SOCIETY.name}
            </p>

            <div className="grid grid-cols-3 gap-3 items-end">
              <Signature
                image="/chairman.png"
                role="Chairman"
              />

              <Signature
                image="/secretary.png"
                role="Hon. Secretary"
              />

              <Signature
                image="/treasurer.png"
                role="Treasurer"
              />
            </div>
          </section>

          {/* FOOTER */}
          <footer className="border-t border-gray-200 mt-5 pt-2 text-center">
            <p className="text-[8px] text-gray-500">
              Computer-generated maintenance statement · {SOCIETY.name}
            </p>
          </footer>

        </main>
      </div>
    </ResidentShell>
  );
}

// ======================================================
// SIGNATURE COMPONENT
// ======================================================

function Signature({
  image,
  role,
}: {
  image: string;
  role: string;
}) {
  return (
    <div className="text-center min-w-0">
      <img
        src={image}
        alt={`${role} authorized signature`}
        className="signature-image"
      />

      <div className="signature-label">
        {role}
      </div>
    </div>
  );
}
