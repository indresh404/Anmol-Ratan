export type WingOption = "A" | "B" | "C";

export type AuthMethod = "Google" | "Phone";

export type DashboardSection =
  | "home"
  | "current-maintenance"
  | "pending-maintenance"
  | "settings";

export interface ResidentProfile {
  name: string;
  phone: string;
  wing: WingOption | "";
  flatNumber: string;
  authMethod: AuthMethod;
  approved: boolean;
  occupancyType?: "Owner" | "Tenant";
  email?: string;
  twoWheelerCount?: number;
  fourWheelerCount?: number;
}

export interface MaintenanceBill {
  id: string;
  month: string;
  dueDate: string;
  amount: number;
  status: "Paid" | "Due" | "Overdue";
  breakdown: {
    label: string;
    amount: number;
  }[];
  paidOn?: string;
}

export interface ResidentComplaint {
  id: string;
  authorName: string;
  wing: WingOption;
  flatNumber: string;
  category: string;
  title: string;
  message: string;
  imageUrl?: string;
  upvotes: number;
  upvotedByMe: boolean;
  createdAt: string;
}

export const INITIAL_COMPLAINTS: ResidentComplaint[] = [
  {
    id: "CMP-101",
    authorName: "Priya Nair",
    wing: "B",
    flatNumber: "304",
    category: "Plumbing",
    title: "Water leakage near Wing B staircase",
    message:
      "There is continuous water dripping from the 3rd-floor pipe shaft near the B-wing staircase since morning. Please get it checked before it causes slipping.",
    imageUrl:
      "https://images.unsplash.com/photo-1585704032915-c3400ca199e7?auto=format&fit=crop&w=800&q=80",
    upvotes: 18,
    upvotedByMe: false,
    createdAt: "2 hours ago",
  },
  {
    id: "CMP-102",
    authorName: "Rohan Deshmukh",
    wing: "A",
    flatNumber: "202",
    category: "Electrical",
    title: "Parking basement lights flickering",
    message:
      "Two LED tube lights in the A-wing basement parking bay are flickering and one is completely off, making it dark at night.",
    imageUrl:
      "https://images.unsplash.com/photo-1558036117-15d82a90b9b1?auto=format&fit=crop&w=800&q=80",
    upvotes: 11,
    upvotedByMe: true,
    createdAt: "5 hours ago",
  },
  {
    id: "CMP-103",
    authorName: "Meera Joshi",
    wing: "C",
    flatNumber: "501",
    category: "Cleaning",
    title: "Garden waste not cleared near Gate 2",
    message:
      "Trimmed branches and dry leaves have been piled up near Gate 2 since yesterday evening.",
    upvotes: 6,
    upvotedByMe: false,
    createdAt: "1 day ago",
  },
];

export const CURRENT_MAINTENANCE_BILLS: MaintenanceBill[] = [
  {
    id: "BILL-2026-12",
    month: "December 2026",
    dueDate: "15 Dec 2026",
    amount: 3500,
    status: "Due",
    breakdown: [
      { label: "General Maintenance", amount: 2200 },
      { label: "Water & Sanitation", amount: 650 },
      { label: "Sinking Fund", amount: 400 },
      { label: "Common Electricity", amount: 250 },
    ],
  },
  {
    id: "BILL-2026-11",
    month: "November 2026",
    dueDate: "15 Nov 2026",
    amount: 3500,
    status: "Paid",
    paidOn: "10 Nov 2026",
    breakdown: [
      { label: "General Maintenance", amount: 2200 },
      { label: "Water & Sanitation", amount: 650 },
      { label: "Sinking Fund", amount: 400 },
      { label: "Common Electricity", amount: 250 },
    ],
  },
];

export const PENDING_MAINTENANCE_BILLS: MaintenanceBill[] = [
  {
    id: "BILL-2026-12",
    month: "December 2026",
    dueDate: "15 Dec 2026",
    amount: 3500,
    status: "Due",
    breakdown: [
      { label: "General Maintenance", amount: 2200 },
      { label: "Water & Sanitation", amount: 650 },
      { label: "Sinking Fund", amount: 400 },
      { label: "Common Electricity", amount: 250 },
    ],
  },
  {
    id: "BILL-2026-10",
    month: "October 2026",
    dueDate: "15 Oct 2026",
    amount: 3675,
    status: "Overdue",
    breakdown: [
      { label: "General Maintenance", amount: 2200 },
      { label: "Water & Sanitation", amount: 650 },
      { label: "Sinking Fund", amount: 400 },
      { label: "Common Electricity", amount: 250 },
      { label: "Late Fee", amount: 175 },
    ],
  },
];
