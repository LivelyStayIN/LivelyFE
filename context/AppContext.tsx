import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { User as SupabaseUser } from "@supabase/supabase-js";
import { Property } from "@/data/properties";
import { PGListing } from "@/data/pgListings";
import { UserLocation } from "@/data/locations";
import {
  beginContactAdSession as beginSupabaseContactAdSession,
  completeContactUnlockAfterAds as completeSupabaseContactUnlockAfterAds,
  createPGListing as createSupabasePGListing,
  createProperty as createSupabaseProperty,
  deletePGListing as deleteSupabasePGListing,
  deleteProperty as deleteSupabaseProperty,
  getContactAdProgress as getSupabaseContactAdProgress,
  getContactEntitlements,
  getListingContact as getSupabaseListingContact,
  getMyReferralCode as getSupabaseReferralCode,
  getPGListings,
  getProperties,
  redeemPurchasedContactCredit,
  ContactListingType,
  updatePGAvailability,
  updateProperty as updateSupabaseProperty,
  updatePropertyStatus as updateSupabasePropertyStatus,
} from "@/lib/livelyApi";
import { SUPABASE_CONFIG_ERROR, supabase, supabaseConfigured } from "@/lib/supabase";

export interface ContactAccessState {
  freeContactsRemaining: number;
  paidContactCredits: number;
  unlockedContactKeys: string[];
}

const PROPERTY_BOOST_COOLDOWN_MS = 6 * 60 * 60 * 1000;

export interface PropertyBoostStatus {
  boostsToday: number;
  canBoost: boolean;
  nextBoostAt: number | null;
}

function parsePropertyBoosts(raw: string | null): Record<string, number[]> {
  if (!raw) return {};
  try {
    const stored = JSON.parse(raw) as Record<string, unknown>;
    const cutoff = Date.now() - 48 * 60 * 60 * 1000;
    const boosts: Record<string, number[]> = {};
    Object.entries(stored).forEach(([propertyId, values]) => {
      if (!Array.isArray(values)) return;
      const timestamps = values
        .filter(
          (timestamp): timestamp is number =>
            typeof timestamp === "number" &&
            Number.isFinite(timestamp) &&
            timestamp >= cutoff &&
            timestamp <= Date.now()
        )
        .sort((a, b) => a - b);
      if (timestamps.length > 0) boosts[propertyId] = timestamps;
    });
    return boosts;
  } catch {
    return {};
  }
}

function getBoostStatus(
  timestamps: number[],
  now: number
): PropertyBoostStatus {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const todayStart = today.getTime();
  const boostsToday = timestamps.filter(
    (timestamp) => timestamp >= todayStart && timestamp <= now
  ).length;
  const lastBoostAt = timestamps.reduce(
    (latest, timestamp) => Math.max(latest, timestamp),
    0
  );
  const cooldownEndsAt = lastBoostAt ? lastBoostAt + PROPERTY_BOOST_COOLDOWN_MS : 0;

  if (boostsToday >= 2) {
    const nextDay = new Date(now);
    nextDay.setHours(24, 0, 0, 0);
    return {
      boostsToday,
      canBoost: false,
      nextBoostAt: Math.max(nextDay.getTime(), cooldownEndsAt),
    };
  }

  if (cooldownEndsAt > now) {
    return { boostsToday, canBoost: false, nextBoostAt: cooldownEndsAt };
  }

  return { boostsToday, canBoost: true, nextBoostAt: null };
}

const EMPTY_CONTACT_ACCESS: ContactAccessState = {
  freeContactsRemaining: 0,
  paidContactCredits: 0,
  unlockedContactKeys: [],
};

interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
}

function mapAuthUser(authUser: SupabaseUser): User {
  const metadata = authUser.user_metadata ?? {};
  const email = authUser.email ?? "";
  const name =
    typeof metadata.full_name === "string" && metadata.full_name.trim()
      ? metadata.full_name
      : typeof metadata.name === "string" && metadata.name.trim()
        ? metadata.name
      : email.split("@")[0] || "User";

  return {
    id: authUser.id,
    name,
    email,
    phone: typeof metadata.phone === "string" ? metadata.phone : undefined,
  };
}

export interface RentalProperty {
  id: string;
  societyName: string;
  flatNumber: string;
  address: string;
  city: string;
  moveInDate: string;
  moveOutDate?: string;
  monthlyRent: number;
  securityDeposit?: number;
  ownerName: string;
  ownerPhone: string;
  ownerEmail?: string;
  notes?: string;
  createdAt: string;
}

export interface RentPayment {
  id: string;
  rentalId: string;
  amount: number;
  forMonth: string;
  paidOn: string;
  transactionId: string;
  method: string;
}

export interface TenantMember {
  id: string;
  name: string;
  phone: string;
  email?: string;
  relation?: string;
  idProofUri?: string;
  policeVerificationUri?: string;
}

export interface PropertyTenantInfo {
  propertyId: string;
  tenantType: "bachelors" | "family";
  agreementStartDate: string;
  agreementEndDate: string;
  numberOfPeople: number;
  members: TenantMember[];
  agreementDocUri?: string;
  notes?: string;
  updatedAt: string;
}

interface AppContextType {
  properties: Property[];
  propertiesLoading: boolean;
  propertiesError: string | null;
  pgListings: PGListing[];
  pgListingsLoading: boolean;
  pgListingsError: string | null;
  authReady: boolean;
  favorites: string[];
  savedPGs: string[];
  recentlyViewed: string[];
  user: User | null;
  isLoggedIn: boolean;
  rentals: RentalProperty[];
  rentPayments: RentPayment[];
  propertyTenants: Record<string, PropertyTenantInfo>;
  selectedLocation: UserLocation | null;
  locationReady: boolean;
  contactAccess: ContactAccessState;
  contactAccessReady: boolean;
  contactAccessError: string | null;
  propertyBoostsReady: boolean;
  getPropertyBoostStatus: (propertyId: string, now?: number) => PropertyBoostStatus;
  isPropertyBoostActive: (propertyId: string, now?: number) => boolean;
  completePropertyBoost: (propertyId: string) => Promise<boolean>;
  isContactUnlocked: (contactKey: string) => boolean;
  startContactAdSession: (listingType: ContactListingType, listingId: string) => Promise<string>;
  getContactAdProgress: (listingType: ContactListingType, listingId: string) => Promise<number>;
  completeContactUnlockAfterAds: (
    listingType: ContactListingType,
    listingId: string
  ) => Promise<boolean>;
  redeemContactCredit: (listingType: ContactListingType, listingId: string) => Promise<boolean>;
  getListingContact: (listingType: ContactListingType, listingId: string) => Promise<string>;
  getReferralCode: () => Promise<string>;
  refreshContactAccess: () => Promise<void>;
  toggleFavorite: (id: string) => void;
  isFavorite: (id: string) => boolean;
  togglePGFavorite: (id: string) => void;
  isPGFavorite: (id: string) => boolean;
  addRecentlyViewed: (id: string) => void;
  addProperty: (p: Property) => Promise<void>;
  addPGListing: (listing: PGListing) => Promise<void>;
  deletePGListing: (id: string) => Promise<void>;
  updatePGAvailability: (id: string, available: boolean) => Promise<void>;
  updateProperty: (p: Property) => Promise<void>;
  deleteProperty: (id: string) => Promise<void>;
  updatePropertyStatus: (id: string, status: Property["status"]) => Promise<void>;
  logout: () => void;
  addRental: (r: RentalProperty) => Promise<void>;
  deleteRental: (id: string) => Promise<void>;
  addRentPayment: (p: RentPayment) => Promise<void>;
  getPaymentsForRental: (rentalId: string) => RentPayment[];
  saveTenantInfo: (info: PropertyTenantInfo) => Promise<void>;
  addTenantMember: (propertyId: string, member: TenantMember) => Promise<void>;
  deleteTenantMember: (propertyId: string, memberId: string) => Promise<void>;
  updateTenantMember: (propertyId: string, member: TenantMember) => Promise<void>;
  getTenantInfo: (propertyId: string) => PropertyTenantInfo | undefined;
  saveLocation: (location: UserLocation) => Promise<void>;
}

const AppContext = createContext<AppContextType | null>(null);

const STORAGE_KEYS = {
  FAVORITES: "@lively_favorites",
  PG_FAVORITES: "@lively_pg_favorites",
  RECENTLY_VIEWED: "@lively_recently_viewed",
  RENTALS: "@lively_rentals",
  RENT_PAYMENTS: "@lively_rent_payments",
  PROPERTY_TENANTS: "@lively_property_tenants",
  LOCATION: "@lively_selected_location",
  PROPERTY_BOOSTS: "@lively_property_boosts",
};

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [properties, setProperties] = useState<Property[]>([]);
  const [propertiesLoading, setPropertiesLoading] = useState(true);
  const [propertiesError, setPropertiesError] = useState<string | null>(null);
  const [pgListings, setPgListings] = useState<PGListing[]>([]);
  const [pgListingsLoading, setPgListingsLoading] = useState(true);
  const [pgListingsError, setPgListingsError] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [savedPGs, setSavedPGs] = useState<string[]>([]);
  const [recentlyViewed, setRecentlyViewed] = useState<string[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [rentals, setRentals] = useState<RentalProperty[]>([]);
  const [rentPayments, setRentPayments] = useState<RentPayment[]>([]);
  const [propertyTenants, setPropertyTenants] = useState<Record<string, PropertyTenantInfo>>({});
  const [selectedLocation, setSelectedLocation] = useState<UserLocation | null>(null);
  const [locationReady, setLocationReady] = useState(false);
  const [contactAccess, setContactAccess] = useState<ContactAccessState>(EMPTY_CONTACT_ACCESS);
  const [contactAccessReady, setContactAccessReady] = useState(false);
  const [contactAccessError, setContactAccessError] = useState<string | null>(null);
  const [propertyBoosts, setPropertyBoosts] = useState<Record<string, number[]>>({});
  const [propertyBoostsReady, setPropertyBoostsReady] = useState(false);

  const refreshContactAccess = useCallback(async () => {
    setContactAccessReady(false);
    setContactAccessError(null);
    try {
      const current = await getContactEntitlements();
      setContactAccess({
        freeContactsRemaining: current.freeCreditsRemaining,
        paidContactCredits: current.purchasedCreditsRemaining,
        unlockedContactKeys: current.unlockedContactKeys,
      });
    } catch (error) {
      setContactAccessError(
        error instanceof Error ? error.message : "Could not load contact entitlements."
      );
      throw error;
    } finally {
      setContactAccessReady(true);
    }
  }, []);

  const refreshProperties = useCallback(async () => {
    if (!supabaseConfigured) {
      setPropertiesError(SUPABASE_CONFIG_ERROR);
      setPropertiesLoading(false);
      return;
    }

    setPropertiesLoading(true);
    setPropertiesError(null);
    try {
      setProperties(await getProperties());
    } catch (error) {
      setPropertiesError(
        error instanceof Error ? error.message : "Could not load property listings."
      );
    } finally {
      setPropertiesLoading(false);
    }
  }, []);

  const refreshPGListings = useCallback(async () => {
    if (!supabaseConfigured) {
      setPgListingsError(SUPABASE_CONFIG_ERROR);
      setPgListingsLoading(false);
      return;
    }

    setPgListingsLoading(true);
    setPgListingsError(null);
    try {
      setPgListings(await getPGListings());
    } catch (error) {
      setPgListingsError(
        error instanceof Error ? error.message : "Could not load PG listings."
      );
    } finally {
      setPgListingsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!supabaseConfigured) {
      setAuthReady(true);
      setPropertiesError(SUPABASE_CONFIG_ERROR);
      setPropertiesLoading(false);
      setPgListingsError(SUPABASE_CONFIG_ERROR);
      setPgListingsLoading(false);
      setContactAccessError(SUPABASE_CONFIG_ERROR);
      setContactAccessReady(true);
      return;
    }

    let active = true;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    let contactRefreshTimer: ReturnType<typeof setTimeout> | undefined;
    const schedulePropertyRefresh = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        if (active) {
          void refreshProperties();
          void refreshPGListings();
        }
      }, 0);
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUser(session?.user ? mapAuthUser(session.user) : null);
      setAuthReady(true);
      schedulePropertyRefresh();
      if (contactRefreshTimer) clearTimeout(contactRefreshTimer);
      if (session?.user) {
        setContactAccessReady(false);
        contactRefreshTimer = setTimeout(() => {
          if (active) void refreshContactAccess().catch(() => undefined);
        }, 0);
      } else {
        setContactAccess(EMPTY_CONTACT_ACCESS);
        setContactAccessError(null);
        setContactAccessReady(true);
      }
    });

    void supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setPropertiesError(error.message);
          setPropertiesLoading(false);
        }
        setUser(data.session?.user ? mapAuthUser(data.session.user) : null);
        setAuthReady(true);
        schedulePropertyRefresh();
        if (data.session?.user) {
          void refreshContactAccess().catch(() => undefined);
        } else {
          setContactAccess(EMPTY_CONTACT_ACCESS);
          setContactAccessReady(true);
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        setAuthReady(true);
        setPropertiesLoading(false);
        setPropertiesError(
          error instanceof Error ? error.message : "Could not restore your Supabase session."
        );
      });

    return () => {
      active = false;
      if (refreshTimer) clearTimeout(refreshTimer);
      if (contactRefreshTimer) clearTimeout(contactRefreshTimer);
      subscription.unsubscribe();
    };
  }, [refreshProperties, refreshPGListings, refreshContactAccess]);

  useEffect(() => {
    const load = async () => {
      try {
        const [
          favRaw,
          pgFavoritesRaw,
          recRaw,
          rentalsRaw,
          paymentsRaw,
          tenantsRaw,
          locationRaw,
          propertyBoostsRaw,
        ] =
          await Promise.all([
            AsyncStorage.getItem(STORAGE_KEYS.FAVORITES),
            AsyncStorage.getItem(STORAGE_KEYS.PG_FAVORITES),
            AsyncStorage.getItem(STORAGE_KEYS.RECENTLY_VIEWED),
            AsyncStorage.getItem(STORAGE_KEYS.RENTALS),
            AsyncStorage.getItem(STORAGE_KEYS.RENT_PAYMENTS),
            AsyncStorage.getItem(STORAGE_KEYS.PROPERTY_TENANTS),
            AsyncStorage.getItem(STORAGE_KEYS.LOCATION),
            AsyncStorage.getItem(STORAGE_KEYS.PROPERTY_BOOSTS),
          ]);
        if (favRaw) setFavorites(JSON.parse(favRaw));
        if (pgFavoritesRaw) setSavedPGs(JSON.parse(pgFavoritesRaw));
        if (recRaw) setRecentlyViewed(JSON.parse(recRaw));
        if (rentalsRaw) setRentals(JSON.parse(rentalsRaw));
        if (paymentsRaw) setRentPayments(JSON.parse(paymentsRaw));
        if (tenantsRaw) setPropertyTenants(JSON.parse(tenantsRaw));
        if (locationRaw) setSelectedLocation(JSON.parse(locationRaw));
        setPropertyBoosts(parsePropertyBoosts(propertyBoostsRaw));
      } catch (_) {
      } finally {
        setLocationReady(true);
        setContactAccessReady(true);
        setPropertyBoostsReady(true);
      }
    };
    load();
  }, []);

  const toggleFavorite = useCallback(
    async (id: string) => {
      const updated = favorites.includes(id)
        ? favorites.filter((f) => f !== id)
        : [...favorites, id];
      setFavorites(updated);
      await AsyncStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(updated));
    },
    [favorites]
  );

  const isFavorite = useCallback((id: string) => favorites.includes(id), [favorites]);

  const togglePGFavorite = useCallback(
    async (id: string) => {
      const updated = savedPGs.includes(id)
        ? savedPGs.filter((savedId) => savedId !== id)
        : [...savedPGs, id];
      setSavedPGs(updated);
      await AsyncStorage.setItem(STORAGE_KEYS.PG_FAVORITES, JSON.stringify(updated));
    },
    [savedPGs]
  );

  const isPGFavorite = useCallback((id: string) => savedPGs.includes(id), [savedPGs]);

  const addRecentlyViewed = useCallback(
    async (id: string) => {
      const filtered = recentlyViewed.filter((r) => r !== id);
      const updated = [id, ...filtered].slice(0, 10);
      setRecentlyViewed(updated);
      await AsyncStorage.setItem(STORAGE_KEYS.RECENTLY_VIEWED, JSON.stringify(updated));
    },
    [recentlyViewed]
  );

  const addProperty = useCallback(
    async (p: Property) => {
      if (!user) throw new Error("Sign in to create a property listing.");
      const saved = await createSupabaseProperty(p);
      setProperties((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
    },
    [user]
  );

  const addPGListing = useCallback(
    async (listing: PGListing) => {
      if (!user) throw new Error("Sign in to create a PG listing.");
      const saved = await createSupabasePGListing(listing);
      setPgListings((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
    },
    [user]
  );

  const deletePGListing = useCallback(
    async (id: string) => {
      if (!pgListings.some((listing) => listing.id === id && listing.owner_id === user?.id)) {
        throw new Error("The PG listing could not be found.");
      }
      await deleteSupabasePGListing(id);
      setPgListings((current) => current.filter((listing) => listing.id !== id));
    },
    [pgListings, user]
  );

  const updatePGListingAvailability = useCallback(
    async (id: string, available: boolean) => {
      if (!pgListings.some((listing) => listing.id === id && listing.owner_id === user?.id)) {
        throw new Error("The PG listing could not be found.");
      }
      await updatePGAvailability(id, available);
      setPgListings((current) =>
        current.map((listing) => (listing.id === id ? { ...listing, available } : listing))
      );
    },
    [pgListings, user]
  );

  const updateProperty = useCallback(
    async (p: Property) => {
      if (!properties.some((existing) => existing.id === p.id && existing.owner_id === user?.id)) {
        throw new Error("The listing could not be found.");
      }
      const saved = await updateSupabaseProperty(p);
      setProperties((current) =>
        current.map((existing) => (existing.id === saved.id ? saved : existing))
      );
    },
    [properties, user]
  );

  const deleteProperty = useCallback(
    async (id: string) => {
      await deleteSupabaseProperty(id);
      setProperties((current) => current.filter((property) => property.id !== id));
    },
    []
  );

  const updatePropertyStatus = useCallback(
    async (id: string, status: Property["status"]) => {
      await updateSupabasePropertyStatus(id, status);
      setProperties((current) =>
        current.map((property) => (property.id === id ? { ...property, status } : property))
      );
    },
    []
  );

  const logout = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }, []);

  const addRental = useCallback(
    async (r: RentalProperty) => {
      const updated = [r, ...rentals];
      setRentals(updated);
      await AsyncStorage.setItem(STORAGE_KEYS.RENTALS, JSON.stringify(updated));
    },
    [rentals]
  );

  const deleteRental = useCallback(
    async (id: string) => {
      const updated = rentals.filter((r) => r.id !== id);
      setRentals(updated);
      await AsyncStorage.setItem(STORAGE_KEYS.RENTALS, JSON.stringify(updated));
      const updatedPay = rentPayments.filter((p) => p.rentalId !== id);
      setRentPayments(updatedPay);
      await AsyncStorage.setItem(STORAGE_KEYS.RENT_PAYMENTS, JSON.stringify(updatedPay));
    },
    [rentals, rentPayments]
  );

  const addRentPayment = useCallback(
    async (p: RentPayment) => {
      const updated = [p, ...rentPayments];
      setRentPayments(updated);
      await AsyncStorage.setItem(STORAGE_KEYS.RENT_PAYMENTS, JSON.stringify(updated));
    },
    [rentPayments]
  );

  const getPaymentsForRental = useCallback(
    (rentalId: string) => rentPayments.filter((p) => p.rentalId === rentalId),
    [rentPayments]
  );

  const saveTenantInfo = useCallback(
    async (info: PropertyTenantInfo) => {
      const updated = { ...propertyTenants, [info.propertyId]: info };
      setPropertyTenants(updated);
      await AsyncStorage.setItem(STORAGE_KEYS.PROPERTY_TENANTS, JSON.stringify(updated));
    },
    [propertyTenants]
  );

  const addTenantMember = useCallback(
    async (propertyId: string, member: TenantMember) => {
      const existing = propertyTenants[propertyId];
      if (!existing) return;
      const updated = {
        ...propertyTenants,
        [propertyId]: {
          ...existing,
          members: [...existing.members, member],
          numberOfPeople: existing.numberOfPeople + 1,
          updatedAt: new Date().toISOString(),
        },
      };
      setPropertyTenants(updated);
      await AsyncStorage.setItem(STORAGE_KEYS.PROPERTY_TENANTS, JSON.stringify(updated));
    },
    [propertyTenants]
  );

  const deleteTenantMember = useCallback(
    async (propertyId: string, memberId: string) => {
      const existing = propertyTenants[propertyId];
      if (!existing) return;
      const members = existing.members.filter((m) => m.id !== memberId);
      const updated = {
        ...propertyTenants,
        [propertyId]: {
          ...existing,
          members,
          numberOfPeople: Math.max(0, members.length),
          updatedAt: new Date().toISOString(),
        },
      };
      setPropertyTenants(updated);
      await AsyncStorage.setItem(STORAGE_KEYS.PROPERTY_TENANTS, JSON.stringify(updated));
    },
    [propertyTenants]
  );

  const updateTenantMember = useCallback(
    async (propertyId: string, member: TenantMember) => {
      const existing = propertyTenants[propertyId];
      if (!existing) return;
      const updated = {
        ...propertyTenants,
        [propertyId]: {
          ...existing,
          members: existing.members.map((m) => (m.id === member.id ? member : m)),
          updatedAt: new Date().toISOString(),
        },
      };
      setPropertyTenants(updated);
      await AsyncStorage.setItem(STORAGE_KEYS.PROPERTY_TENANTS, JSON.stringify(updated));
    },
    [propertyTenants]
  );

  const getTenantInfo = useCallback(
    (propertyId: string) => propertyTenants[propertyId],
    [propertyTenants]
  );

  const saveLocation = useCallback(async (location: UserLocation) => {
    await AsyncStorage.setItem(STORAGE_KEYS.LOCATION, JSON.stringify(location));
    setSelectedLocation(location);
  }, []);

  const isContactUnlocked = useCallback(
    (contactKey: string) => contactAccess.unlockedContactKeys.includes(contactKey),
    [contactAccess.unlockedContactKeys]
  );

  const getPropertyBoostStatus = useCallback(
    (propertyId: string, now = Date.now()) =>
      getBoostStatus(propertyBoosts[propertyId] ?? [], now),
    [propertyBoosts]
  );

  const isPropertyBoostActive = useCallback(
    (propertyId: string, now = Date.now()) => {
      const latestBoostAt = (propertyBoosts[propertyId] ?? []).reduce(
        (latest, timestamp) => Math.max(latest, timestamp),
        0
      );
      return latestBoostAt > 0 && latestBoostAt + PROPERTY_BOOST_COOLDOWN_MS > now;
    },
    [propertyBoosts]
  );

  const completePropertyBoost = useCallback(
    async (propertyId: string): Promise<boolean> => {
      const now = Date.now();
      if (!getPropertyBoostStatus(propertyId, now).canBoost) return false;

      const history = (propertyBoosts[propertyId] ?? []).filter(
        (timestamp) => timestamp >= now - 48 * 60 * 60 * 1000
      );
      const updated = { ...propertyBoosts, [propertyId]: [...history, now] };
      await AsyncStorage.setItem(STORAGE_KEYS.PROPERTY_BOOSTS, JSON.stringify(updated));
      setPropertyBoosts(updated);
      return true;
    },
    [getPropertyBoostStatus, propertyBoosts]
  );

  const startContactAdSession = useCallback(
    (listingType: ContactListingType, listingId: string) =>
      beginSupabaseContactAdSession(listingType, listingId),
    []
  );

  const getContactAdProgressForListing = useCallback(
    (listingType: ContactListingType, listingId: string) =>
      getSupabaseContactAdProgress(listingType, listingId),
    []
  );

  const completeContactUnlock = useCallback(
    async (listingType: ContactListingType, listingId: string) => {
      const unlocked = await completeSupabaseContactUnlockAfterAds(listingType, listingId);
      await refreshContactAccess();
      return unlocked;
    },
    [refreshContactAccess]
  );

  const redeemContactCredit = useCallback(
    async (listingType: ContactListingType, listingId: string) => {
      const unlocked = await redeemPurchasedContactCredit(listingType, listingId);
      await refreshContactAccess();
      return unlocked;
    },
    [refreshContactAccess]
  );

  const getListingContact = useCallback(
    (listingType: ContactListingType, listingId: string) =>
      getSupabaseListingContact(listingType, listingId),
    []
  );

  const getReferralCode = useCallback(() => getSupabaseReferralCode(), []);

  return (
    <AppContext.Provider
      value={{
        properties,
        propertiesLoading,
        propertiesError,
        pgListings,
        pgListingsLoading,
        pgListingsError,
        authReady,
        favorites,
        savedPGs,
        recentlyViewed,
        user,
        isLoggedIn: user !== null,
        rentals,
        rentPayments,
        propertyTenants,
        selectedLocation,
        locationReady,
        contactAccess,
        contactAccessReady,
        contactAccessError,
        propertyBoostsReady,
        getPropertyBoostStatus,
        isPropertyBoostActive,
        completePropertyBoost,
        isContactUnlocked,
        startContactAdSession,
        getContactAdProgress: getContactAdProgressForListing,
        completeContactUnlockAfterAds: completeContactUnlock,
        redeemContactCredit,
        getListingContact,
        getReferralCode,
        refreshContactAccess,
        toggleFavorite,
        isFavorite,
        togglePGFavorite,
        isPGFavorite,
        addRecentlyViewed,
        addProperty,
        addPGListing,
        deletePGListing,
        updatePGAvailability: updatePGListingAvailability,
        updateProperty,
        deleteProperty,
        updatePropertyStatus,
        logout,
        addRental,
        deleteRental,
        addRentPayment,
        getPaymentsForRental,
        saveTenantInfo,
        addTenantMember,
        deleteTenantMember,
        updateTenantMember,
        getTenantInfo,
        saveLocation,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
