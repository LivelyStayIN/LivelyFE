export interface Property {
  id: string;
  owner_id?: string;
  title: string;
  listing_type: "rent" | "sell";
  city: string;
  locality: string;
  bhk: number;
  price: number;
  area_sqft: number;
  furnishing: "Unfurnished" | "Semi Furnished" | "Fully Furnished";
  amenities: string[];
  description: string;
  contact_phone: string;
  owner_name: string;
  image: string;
  extra_images?: string[];
  status?: "active" | "rented" | "sold";
  latitude?: number;
  longitude?: number;
}

export const CITIES = ["Mumbai", "Bangalore", "Delhi", "Pune", "Hyderabad", "Gurgaon"];
export const BHK_OPTIONS = [1, 2, 3, 4];
export const AMENITIES_LIST = [
  "Lift",
  "Parking",
  "Power Backup",
  "Gym",
  "Swimming Pool",
  "Security",
  "Garden",
  "Club House",
  "Terrace",
  "WiFi",
  "Gas Pipeline",
  "Water 24/7",
];

export function formatPrice(price: number, type: "rent" | "sell"): string {
  if (type === "sell") {
    if (price >= 10000000) return `₹${(price / 10000000).toFixed(1)} Cr`;
    if (price >= 100000) return `₹${(price / 100000).toFixed(1)} L`;
    return `₹${price.toLocaleString("en-IN")}`;
  }
  if (price >= 100000) return `₹${(price / 100000).toFixed(1)} L/mo`;
  return `₹${(price / 1000).toFixed(0)}K/mo`;
}
