export type WingOption = string;

export type AuthMethod = "Google";

export interface ResidentProfile {
  name: string;
  phone: string;
  wing: WingOption | "";
  flatNumber: string;
  authMethod: AuthMethod;
  approved: boolean;
  occupancyType?: "Owner" | "Tenant";
  email?: string;
}
