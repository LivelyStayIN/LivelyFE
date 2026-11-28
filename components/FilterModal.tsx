import { Feather } from "@expo/vector-icons";
import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useColors } from "@/hooks/useColors";

export interface FilterState {
  minPrice: number;
  maxPrice: number;
  minArea: number;
  furnishing: string;
  sort: "newest" | "price_asc" | "price_desc";
}

interface Props {
  visible: boolean;
  onClose: () => void;
  onApply: (filters: FilterState) => void;
  initial: FilterState;
  type: "rent" | "sell";
}

const FURNISH_OPTIONS = ["Any", "Unfurnished", "Semi Furnished", "Fully Furnished"];
const SORT_OPTIONS: { label: string; value: FilterState["sort"] }[] = [
  { label: "Newest", value: "newest" },
  { label: "Price: Low to High", value: "price_asc" },
  { label: "Price: High to Low", value: "price_desc" },
];

// ─── Range config ────────────────────────────────────────────────────────────
export const RENT_RANGE = { min: 0, max: 300_000, step: 5_000 };
export const SELL_RANGE = { min: 0, max: 100_000_000, step: 500_000 };

function formatRent(v: number) {
  if (v === 0) return "₹0";
  if (v >= 100_000) return `₹${(v / 100_000).toFixed(1)}L/mo`;
  return `₹${(v / 1_000).toFixed(0)}K/mo`;
}
function formatSell(v: number) {
  if (v === 0) return "₹0";
  if (v >= 10_000_000) return `₹${(v / 10_000_000).toFixed(1)}Cr`;
  return `₹${(v / 100_000).toFixed(0)}L`;
}

// ─── RangeSlider ─────────────────────────────────────────────────────────────
const THUMB = 28;

interface RangeSliderProps {
  rangeMin: number;
  rangeMax: number;
  valueMin: number;
  valueMax: number;
  step: number;
  onChangeMin: (v: number) => void;
  onChangeMax: (v: number) => void;
  formatLabel: (v: number) => string;
  primaryColor: string;
  trackColor: string;
  bgColor: string;
}

function RangeSlider({
  rangeMin, rangeMax, valueMin, valueMax, step,
  onChangeMin, onChangeMax, formatLabel,
  primaryColor, trackColor, bgColor,
}: RangeSliderProps) {
  // ── Refs that persist across re-renders without causing them ──
  const trackW = useRef(0);
  // Current committed positions (updated on gesture end)
  const minPos = useRef(0);
  const maxPos = useRef(0);
  // Position at the START of the current gesture
  const minStart = useRef(0);
  const maxStart = useRef(0);

  // Animated values for rendering
  const minAnim = useRef(new Animated.Value(0)).current;
  const maxAnim = useRef(new Animated.Value(0)).current;
  const fillL   = useRef(new Animated.Value(0)).current;
  const fillW   = useRef(new Animated.Value(0)).current;

  const [layoutDone, setLayoutDone] = useState(false);

  // ── Helpers ──
  const snap  = (v: number) => Math.round(v / step) * step;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

  const valToPos = (val: number, w: number) =>
    ((val - rangeMin) / (rangeMax - rangeMin)) * (w - THUMB);

  const posToVal = (pos: number, w: number) =>
    snap(clamp(rangeMin + (pos / Math.max(1, w - THUMB)) * (rangeMax - rangeMin), rangeMin, rangeMax));

  const applyFill = (lo: number, hi: number) => {
    fillL.setValue(lo + THUMB / 2);
    fillW.setValue(Math.max(0, hi - lo));
  };

  // Sync animated positions whenever controlled values change or layout completes
  useEffect(() => {
    if (!layoutDone) return;
    const w = trackW.current;
    const lo = valToPos(valueMin, w);
    const hi = valToPos(valueMax, w);
    minPos.current = lo;
    maxPos.current = hi;
    minAnim.setValue(lo);
    maxAnim.setValue(hi);
    applyFill(lo, hi);
  }, [valueMin, valueMax, layoutDone]);

  // ── PanResponder: MIN thumb ──
  const minPan = useRef(
    PanResponder.create({
      // Capture so ScrollView doesn't steal the touch
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,

      onPanResponderGrant: () => {
        // Save position at the moment the finger touches down
        minStart.current = minPos.current;
      },
      onPanResponderMove: (_, gs) => {
        const hi = maxPos.current - THUMB;
        const lo = clamp(minStart.current + gs.dx, 0, hi);
        minAnim.setValue(lo);
        applyFill(lo, maxPos.current);
        onChangeMin(posToVal(lo, trackW.current));
      },
      onPanResponderRelease: (_, gs) => {
        const hi = maxPos.current - THUMB;
        const lo = clamp(minStart.current + gs.dx, 0, hi);
        minPos.current = lo;
        minAnim.setValue(lo);
        applyFill(lo, maxPos.current);
        onChangeMin(posToVal(lo, trackW.current));
      },
      onPanResponderTerminate: (_, gs) => {
        // Treat termination same as release so state stays consistent
        const hi = maxPos.current - THUMB;
        const lo = clamp(minStart.current + gs.dx, 0, hi);
        minPos.current = lo;
        minAnim.setValue(lo);
        applyFill(lo, maxPos.current);
      },
    })
  ).current;

  // ── PanResponder: MAX thumb ──
  const maxPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,

      onPanResponderGrant: () => {
        maxStart.current = maxPos.current;
      },
      onPanResponderMove: (_, gs) => {
        const w  = trackW.current;
        const lo = minPos.current + THUMB;
        const hi = clamp(maxStart.current + gs.dx, lo, w - THUMB);
        maxAnim.setValue(hi);
        applyFill(minPos.current, hi);
        onChangeMax(posToVal(hi, w));
      },
      onPanResponderRelease: (_, gs) => {
        const w  = trackW.current;
        const lo = minPos.current + THUMB;
        const hi = clamp(maxStart.current + gs.dx, lo, w - THUMB);
        maxPos.current = hi;
        maxAnim.setValue(hi);
        applyFill(minPos.current, hi);
        onChangeMax(posToVal(hi, w));
      },
      onPanResponderTerminate: (_, gs) => {
        const w  = trackW.current;
        const lo = minPos.current + THUMB;
        const hi = clamp(maxStart.current + gs.dx, lo, w - THUMB);
        maxPos.current = hi;
        maxAnim.setValue(hi);
        applyFill(minPos.current, hi);
      },
    })
  ).current;

  return (
    <View>
      {/* Live value labels */}
      <View style={rs.labels}>
        <Text style={[rs.valLabel, { color: primaryColor }]}>{formatLabel(valueMin)}</Text>
        <Text style={[rs.valLabel, { color: primaryColor }]}>{formatLabel(valueMax)}</Text>
      </View>

      {/* Track + thumbs */}
      <View style={rs.trackArea}>
        <View
          style={[rs.track, { backgroundColor: trackColor }]}
          onLayout={(e) => {
            const w = e.nativeEvent.layout.width;
            trackW.current = w;
            const lo = valToPos(valueMin, w);
            const hi = valToPos(valueMax, w);
            minPos.current = lo;
            maxPos.current = hi;
            minAnim.setValue(lo);
            maxAnim.setValue(hi);
            applyFill(lo, hi);
            setLayoutDone(true);
          }}
        >
          {/* Filled segment */}
          <Animated.View style={[rs.fill, { backgroundColor: primaryColor, left: fillL, width: fillW }]} />

          {/* Min thumb */}
          <Animated.View
            {...minPan.panHandlers}
            style={[rs.thumb, { backgroundColor: bgColor, borderColor: primaryColor, left: minAnim }]}
          />

          {/* Max thumb */}
          <Animated.View
            {...maxPan.panHandlers}
            style={[rs.thumb, { backgroundColor: bgColor, borderColor: primaryColor, left: maxAnim }]}
          />
        </View>
      </View>

      {/* Axis labels */}
      <View style={rs.extremes}>
        <Text style={[rs.extreme, { color: trackColor }]}>{formatLabel(rangeMin)}</Text>
        <Text style={[rs.extreme, { color: trackColor }]}>{formatLabel(rangeMax)}</Text>
      </View>
    </View>
  );
}

const rs = StyleSheet.create({
  labels: { flexDirection: "row", justifyContent: "space-between", marginBottom: 20 },
  valLabel: { fontSize: 15, fontWeight: "800" },
  trackArea: { paddingVertical: THUMB / 2 },
  track: {
    height: 4,
    borderRadius: 2,
    marginHorizontal: THUMB / 2,
    position: "relative",
  },
  fill: { position: "absolute", top: 0, bottom: 0 },
  thumb: {
    position: "absolute",
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    borderWidth: 2.5,
    top: -(THUMB / 2 - 2),
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  extremes: { flexDirection: "row", justifyContent: "space-between", marginTop: 4 },
  extreme: { fontSize: 11, fontWeight: "600" },
});

// ─── FilterModal ──────────────────────────────────────────────────────────────
export default function FilterModal({ visible, onClose, onApply, initial, type }: Props) {
  const colors = useColors();
  const [filters, setFilters] = useState<FilterState>(initial);

  useEffect(() => { if (visible) setFilters(initial); }, [visible]);

  const range      = type === "rent" ? RENT_RANGE : SELL_RANGE;
  const formatLabel = type === "rent" ? formatRent : formatSell;

  const reset = () =>
    setFilters({ minPrice: range.min, maxPrice: range.max, minArea: 0, furnishing: "Any", sort: "newest" });

  const apply = () => { onApply(filters); onClose(); };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: colors.background }]}>
          <View style={[styles.handle, { backgroundColor: colors.border }]} />
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.foreground }]}>Filters</Text>
            <Pressable onPress={onClose} hitSlop={12}>
              <Feather name="x" size={22} color={colors.foreground} />
            </Pressable>
          </View>

          {/* scrollEnabled={false} prevents the ScrollView from stealing slider gestures */}
          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" scrollEnabled={false}>
            {/* Price range */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Price range</Text>
              <RangeSlider
                rangeMin={range.min}
                rangeMax={range.max}
                valueMin={filters.minPrice}
                valueMax={filters.maxPrice}
                step={range.step}
                onChangeMin={(v) => setFilters((f) => ({ ...f, minPrice: v }))}
                onChangeMax={(v) => setFilters((f) => ({ ...f, maxPrice: v }))}
                formatLabel={formatLabel}
                primaryColor={colors.primary}
                trackColor={colors.border}
                bgColor={colors.background}
              />
            </View>

            {/* Furnishing */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Furnishing</Text>
              <View style={styles.chips}>
                {FURNISH_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt}
                    onPress={() => setFilters((f) => ({ ...f, furnishing: opt }))}
                    style={[styles.chip, {
                      borderColor: filters.furnishing === opt ? colors.primary : colors.border,
                      backgroundColor: filters.furnishing === opt ? colors.primaryLight : colors.background,
                    }]}
                  >
                    <Text style={[styles.chipText, { color: filters.furnishing === opt ? colors.primaryDark : colors.mutedForeground }]}>
                      {opt}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Sort */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Sort by</Text>
              <View style={styles.chips}>
                {SORT_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt.value}
                    onPress={() => setFilters((f) => ({ ...f, sort: opt.value }))}
                    style={[styles.chip, {
                      borderColor: filters.sort === opt.value ? colors.primary : colors.border,
                      backgroundColor: filters.sort === opt.value ? colors.primaryLight : colors.background,
                    }]}
                  >
                    <Text style={[styles.chipText, { color: filters.sort === opt.value ? colors.primaryDark : colors.mutedForeground }]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.actions}>
              <TouchableOpacity onPress={reset} style={[styles.resetBtn, { borderColor: colors.border }]}>
                <Text style={[styles.resetText, { color: colors.foreground }]}>Reset</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={apply} style={[styles.applyBtn, { backgroundColor: colors.primary }]}>
                <Text style={styles.applyText}>Apply Filters</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay:  { flex: 1, justifyContent: "flex-end" },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.4)" },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingBottom: 40,
    paddingTop: 16,
    maxHeight: "85%",
  },
  handle:  { width: 40, height: 4, borderRadius: 2, alignSelf: "center", marginBottom: 16 },
  header:  { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 20 },
  title:   { fontSize: 18, fontWeight: "800" },
  section: { marginBottom: 28 },
  sectionTitle: { fontSize: 14, fontWeight: "700", marginBottom: 16 },
  chips:   { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip:    { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 99, borderWidth: 1.5 },
  chipText: { fontSize: 12, fontWeight: "700" },
  actions: { flexDirection: "row", gap: 10, marginTop: 8 },
  resetBtn: { flex: 0, paddingHorizontal: 20, height: 48, borderRadius: 12, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  resetText: { fontSize: 14, fontWeight: "700" },
  applyBtn:  { flex: 1, height: 48, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  applyText: { color: "#fff", fontSize: 14, fontWeight: "800" },
});
