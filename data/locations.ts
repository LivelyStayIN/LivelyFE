import { Property } from "@/data/properties";

export interface UserLocation {
  latitude: number;
  longitude: number;
  label: string;
  source: "device" | "manual";
}

export interface LocationPreset {
  latitude: number;
  longitude: number;
  city: string;
  locality: string;
}

export interface NearbyProperty {
  property: Property;
  distanceKm: number;
}

export const NEARBY_RADIUS_KM = 20;

export const LOCATION_PRESETS: LocationPreset[] = [
  { city: "Mumbai", locality: "Powai", latitude: 19.1176, longitude: 72.906 },
  { city: "Mumbai", locality: "Bandra West", latitude: 19.0596, longitude: 72.8295 },
  { city: "Bangalore", locality: "Indiranagar", latitude: 12.9784, longitude: 77.6408 },
  { city: "Bangalore", locality: "Whitefield", latitude: 12.9698, longitude: 77.75 },
  { city: "Bangalore", locality: "Sarjapur Road", latitude: 12.9108, longitude: 77.6878 },
  { city: "Pune", locality: "Kothrud", latitude: 18.5074, longitude: 73.8077 },
  { city: "Hyderabad", locality: "Gachibowli", latitude: 17.4401, longitude: 78.3489 },
  { city: "Hyderabad", locality: "Jubilee Hills", latitude: 17.431, longitude: 78.407 },
  { city: "Delhi", locality: "Greater Kailash", latitude: 28.5494, longitude: 77.242 },
  { city: "Gurgaon", locality: "Cyber City", latitude: 28.4949, longitude: 77.0894 },
];

const CITY_CENTERS: Record<string, Pick<UserLocation, "latitude" | "longitude">> = {
  mumbai: { latitude: 19.076, longitude: 72.8777 },
  bangalore: { latitude: 12.9716, longitude: 77.5946 },
  bengaluru: { latitude: 12.9716, longitude: 77.5946 },
  delhi: { latitude: 28.6139, longitude: 77.209 },
  pune: { latitude: 18.5204, longitude: 73.8567 },
  hyderabad: { latitude: 17.385, longitude: 78.4867 },
  gurgaon: { latitude: 28.4595, longitude: 77.0266 },
  gurugram: { latitude: 28.4595, longitude: 77.0266 },
};

const NAMED_CITIES = [
  { name: "Mumbai", location: CITY_CENTERS.mumbai },
  { name: "Bangalore", location: CITY_CENTERS.bangalore },
  { name: "Delhi", location: CITY_CENTERS.delhi },
  { name: "Pune", location: CITY_CENTERS.pune },
  { name: "Hyderabad", location: CITY_CENTERS.hyderabad },
  { name: "Gurgaon", location: CITY_CENTERS.gurgaon },
];

export function distanceInKm(
  from: Pick<UserLocation, "latitude" | "longitude">,
  to: Pick<UserLocation, "latitude" | "longitude">
): number {
  const earthRadiusKm = 6371;
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(to.latitude - from.latitude);
  const longitudeDelta = radians(to.longitude - from.longitude);
  const value =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(from.latitude)) *
      Math.cos(radians(to.latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;

  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

export function getNearbyLocationLabel(
  coordinates: Pick<UserLocation, "latitude" | "longitude">
): string | null {
  const nearestArea = LOCATION_PRESETS.map((preset) => ({
    preset,
    distanceKm: distanceInKm(coordinates, preset),
  })).sort((first, second) => first.distanceKm - second.distanceKm)[0];

  if (nearestArea && nearestArea.distanceKm <= 5) {
    return `Near ${nearestArea.preset.locality}, ${nearestArea.preset.city}`;
  }

  const nearestCity = NAMED_CITIES.map((city) => ({
    ...city,
    distanceKm: distanceInKm(coordinates, city.location),
  })).sort((first, second) => first.distanceKm - second.distanceKm)[0];

  return nearestCity && nearestCity.distanceKm <= 30 ? `Near ${nearestCity.name}` : null;
}

