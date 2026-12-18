export const SOCIETY = {
  name: "ANMOL RATAN CO-OP. HOUSING SOCIETY LTD.",
  shortName: "Anmol Ratan Co-op. Housing Society Ltd.",
  registrationNo: "PLR/VSI/HSG/TC/1849/2022",
  address: "Anmol Ratan Co-op. Housing Society Ltd., Mumbai, Maharashtra, India",
  contact: "Society Administration Office",
  paymentInstructions:
    "Payment can be made via UPI / NEFT / IMPS / Cheque in favour of Anmol Ratan Co-op. Housing Society Ltd. Please mention Bill No. and Flat No. in the payment remarks.",
  interestPolicy:
    "Interest on default dues, if applicable, is charged on overdue amounts as per society bye-laws and the rates configured by the Society.",
} as const;

export const BILL_CHARGE_ORDER = [
  "Repair Fund",
  "Sinking Fund",
  "Cultural Fund",
  "Maintenance Charges",
  "Parking Charges",
  "Insurance Charges",
  "Non Occupancy Charges",
  "Water Charges",
  "Other Charges",
] as const;

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export function formatRupees(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatIndianDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}
