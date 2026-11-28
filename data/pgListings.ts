export type RoomType = "single" | "double" | "triple" | "4-sharing";
export type GenderType = "boys" | "girls" | "unisex";

export interface PGListing {
  id: string;
  owner_id?: string;
  name: string;
  city: string;
  locality: string;
  price: number;
  roomType: RoomType;
  gender: GenderType;
  amenities: string[];
  available: boolean;
  image: string;
  owner_name: string;
  contact_phone: string;
  description: string;
}

export const PG_CITIES = ["Mumbai", "Bangalore", "Pune", "Delhi", "Hyderabad", "Chennai"];

export const ROOM_TYPES: { label: string; value: RoomType }[] = [
  { label: "Single", value: "single" },
  { label: "Double", value: "double" },
  { label: "Triple", value: "triple" },
  { label: "4-Sharing", value: "4-sharing" },
];

export const BUDGET_RANGES = [
  { label: "Under 5K", max: 5000 },
  { label: "5K - 10K", max: 10000 },
  { label: "10K - 15K", max: 15000 },
  { label: "15K - 20K", max: 20000 },
  { label: "20K+", max: 999999 },
];
