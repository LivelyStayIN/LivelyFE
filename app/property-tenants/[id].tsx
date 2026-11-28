import { Feather } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useState } from "react";
import {
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { type TenantMember, type PropertyTenantInfo, useApp } from "@/context/AppContext";
import { useColors } from "@/hooks/useColors";

const EMPTY_MEMBER: Omit<TenantMember, "id"> = {
  name: "",
  phone: "",
  email: "",
  relation: "",
};

function generateId() {
  return `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

type DocType = "idProof" | "policeVerification";

function DocUploadButton({
  label,
  uri,
  onPick,
  colors,
}: {
  label: string;
  uri?: string;
  onPick: () => void;
  colors: ReturnType<typeof import("@/hooks/useColors").useColors>;
}) {
  return (
    <Pressable
      onPress={onPick}
      style={[
        styles.docBtn,
        {
          borderColor: uri ? colors.primary : colors.border,
          backgroundColor: uri ? colors.primaryLight : colors.card,
        },
      ]}
    >
      {uri ? (
        <Image source={{ uri }} style={styles.docThumb} />
      ) : (
        <Feather name="upload" size={14} color={uri ? colors.primaryDark : colors.mutedForeground} />
      )}
      <Text
        style={[styles.docBtnText, { color: uri ? colors.primaryDark : colors.mutedForeground }]}
        numberOfLines={1}
      >
        {uri ? "Uploaded" : label}
      </Text>
      {uri && (
        <View style={[styles.docCheck, { backgroundColor: colors.primary }]}>
          <Feather name="check" size={10} color="#fff" />
        </View>
      )}
    </Pressable>
  );
}

function MemberCard({
  member,
  index,
  colors,
  onDelete,
  onUpdateDoc,
}: {
  member: TenantMember;
  index: number;
  colors: ReturnType<typeof import("@/hooks/useColors").useColors>;
  onDelete: () => void;
  onUpdateDoc: (memberId: string, docType: DocType) => void;
}) {
  return (
    <View style={[styles.memberCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.memberHeader}>
        <View style={[styles.memberAvatar, { backgroundColor: colors.primaryLight }]}>
          <Text style={[styles.memberAvatarText, { color: colors.primaryDark }]}>
            {member.name ? member.name.charAt(0).toUpperCase() : (index + 1).toString()}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.memberName, { color: colors.foreground }]}>
            {member.name || `Member ${index + 1}`}
          </Text>
          {member.phone ? (
            <Text style={[styles.memberSub, { color: colors.mutedForeground }]}>{member.phone}</Text>
          ) : null}
          {member.relation ? (
            <Text style={[styles.memberRelation, { color: colors.primary }]}>{member.relation}</Text>
          ) : null}
        </View>
        <Pressable
          onPress={onDelete}
          hitSlop={8}
          style={[styles.deleteBtn, { backgroundColor: "#FEF2F2", borderColor: "#FECACA" }]}
        >
          <Feather name="trash-2" size={14} color="#EF4444" />
        </Pressable>
      </View>

      <View style={styles.memberDocs}>
        <DocUploadButton
          label="ID Proof"
          uri={member.idProofUri}
          onPick={() => onUpdateDoc(member.id, "idProof")}
          colors={colors}
        />
        <DocUploadButton
          label="Police Verification"
          uri={member.policeVerificationUri}
          onPick={() => onUpdateDoc(member.id, "policeVerification")}
          colors={colors}
        />
      </View>
    </View>
  );
}

export default function PropertyTenantsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const {
    properties,
    getTenantInfo,
    saveTenantInfo,
    addTenantMember,
    deleteTenantMember,
    updateTenantMember,
  } = useApp();

  const property = properties.find((p) => p.id === id);
  const existing = getTenantInfo(id ?? "");

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  // Agreement info state (editable)
  const [tenantType, setTenantType] = useState<"bachelors" | "family">(
    existing?.tenantType ?? "family"
  );
  const [startDate, setStartDate] = useState(existing?.agreementStartDate ?? "");
  const [endDate, setEndDate] = useState(existing?.agreementEndDate ?? "");
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [agreementDocUri, setAgreementDocUri] = useState(existing?.agreementDocUri);
  const [saving, setSaving] = useState(false);

  // Add member modal state
  const [showAddMember, setShowAddMember] = useState(false);
  const [newMember, setNewMember] = useState({ ...EMPTY_MEMBER });

  const members = existing?.members ?? [];

  const handleSaveAgreement = async () => {
    if (!id) return;
    if (!startDate.trim()) {
      Alert.alert("Missing info", "Please enter the agreement start date.");
      return;
    }
    setSaving(true);
    const info: PropertyTenantInfo = {
      propertyId: id,
      tenantType,
      agreementStartDate: startDate.trim(),
      agreementEndDate: endDate.trim(),
      numberOfPeople: members.length,
      members,
      agreementDocUri,
      notes: notes.trim(),
      updatedAt: new Date().toISOString(),
    };
    await saveTenantInfo(info);
    setSaving(false);
    Alert.alert("Saved", "Tenant agreement info saved successfully.");
  };

  const handlePickAgreementDoc = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Permission needed", "Allow access to your photos to upload agreement documents.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      setAgreementDocUri(result.assets[0].uri);
    }
  };

  const handleAddMember = async () => {
    if (!id) return;
    if (!newMember.name.trim()) {
      Alert.alert("Missing info", "Please enter the member's name.");
      return;
    }
    if (!newMember.phone.trim()) {
      Alert.alert("Missing info", "Please enter the member's phone number.");
      return;
    }

    // If no tenant info exists yet, create it first
    if (!existing) {
      const info: PropertyTenantInfo = {
        propertyId: id,
        tenantType,
        agreementStartDate: startDate.trim(),
        agreementEndDate: endDate.trim(),
        numberOfPeople: 0,
        members: [],
        agreementDocUri,
        notes: notes.trim(),
        updatedAt: new Date().toISOString(),
      };
      await saveTenantInfo(info);
    }

    const member: TenantMember = {
      id: generateId(),
      name: newMember.name.trim(),
      phone: newMember.phone.trim(),
      email: newMember.email?.trim() || undefined,
      relation: newMember.relation?.trim() || undefined,
    };
    await addTenantMember(id, member);
    setNewMember({ ...EMPTY_MEMBER });
    setShowAddMember(false);
  };

  const handleDeleteMember = (member: TenantMember) => {
    if (!id) return;
    Alert.alert(
      "Remove member",
      `Remove ${member.name || "this member"} from the property?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => deleteTenantMember(id, member.id),
        },
      ]
    );
  };

  const handleUpdateDoc = async (memberId: string, docType: DocType) => {
    if (!id) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Permission needed", "Allow access to your photos to upload documents.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      const uri = result.assets[0].uri;
      const member = members.find((m) => m.id === memberId);
      if (!member) return;
      const updated: TenantMember = {
        ...member,
        idProofUri: docType === "idProof" ? uri : member.idProofUri,
        policeVerificationUri: docType === "policeVerification" ? uri : member.policeVerificationUri,
      };
      await updateTenantMember(id, updated);
    }
  };

  if (!property) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { paddingTop: topPad + 10 }]}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={12}>
            <Feather name="arrow-left" size={20} color={colors.foreground} />
          </Pressable>
          <Text style={[styles.title, { color: colors.foreground }]}>Property not found</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View
        style={[
          styles.header,
          { paddingTop: topPad + 10, borderBottomColor: colors.border, backgroundColor: colors.background },
        ]}
      >
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={12}>
          <Feather name="arrow-left" size={20} color={colors.foreground} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.foreground }]} numberOfLines={1}>
            Tenant Info
          </Text>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]} numberOfLines={1}>
            {property.title}
          </Text>
        </View>
        <Pressable
          onPress={() => setShowAddMember(true)}
          style={[styles.addBtn, { backgroundColor: colors.primary }]}
        >
          <Feather name="user-plus" size={14} color="#fff" />
          <Text style={styles.addBtnText}>Add</Text>
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ padding: 16, paddingBottom: bottomPad + 24 }}
      >
        {/* Agreement Section */}
        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.sectionHeader}>
            <Feather name="file-text" size={16} color={colors.primary} />
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Agreement Details</Text>
          </View>

          {/* Tenant Type */}
          <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Tenant Type</Text>
          <View style={styles.tenantTypeRow}>
            {(["family", "bachelors"] as const).map((type) => (
              <Pressable
                key={type}
                onPress={() => setTenantType(type)}
                style={[
                  styles.typeOption,
                  {
                    backgroundColor: tenantType === type ? colors.primary : colors.background,
                    borderColor: tenantType === type ? colors.primary : colors.border,
                  },
                ]}
              >
                <Feather
                  name={type === "family" ? "users" : "user"}
                  size={16}
                  color={tenantType === type ? "#fff" : colors.mutedForeground}
                />
                <Text
                  style={[
                    styles.typeOptionText,
                    { color: tenantType === type ? "#fff" : colors.foreground },
                  ]}
                >
                  {type === "family" ? "Family" : "Bachelors"}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Start Date */}
          <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>
            Agreement Start Date
          </Text>
          <TextInput
            value={startDate}
            onChangeText={setStartDate}
            placeholder="e.g. 01 Jun 2025"
            placeholderTextColor={colors.mutedForeground}
            style={[
              styles.input,
              { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.background },
            ]}
          />

          {/* End Date */}
          <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>
            Agreement End Date
          </Text>
          <TextInput
            value={endDate}
            onChangeText={setEndDate}
            placeholder="e.g. 31 May 2026"
            placeholderTextColor={colors.mutedForeground}
            style={[
              styles.input,
              { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.background },
            ]}
          />

          {/* Agreement Document */}
          <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>
            Agreement Document
          </Text>
          <Pressable
            onPress={handlePickAgreementDoc}
            style={[
              styles.agreementDocBtn,
              {
                borderColor: agreementDocUri ? colors.primary : colors.border,
                backgroundColor: agreementDocUri ? colors.primaryLight : colors.background,
              },
            ]}
          >
            {agreementDocUri ? (
              <Image source={{ uri: agreementDocUri }} style={styles.agreementThumb} />
            ) : (
              <View style={[styles.agreementDocPlaceholder]}>
                <Feather name="upload-cloud" size={22} color={colors.mutedForeground} />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.agreementDocLabel,
                  { color: agreementDocUri ? colors.primaryDark : colors.foreground },
                ]}
              >
                {agreementDocUri ? "Agreement Uploaded" : "Upload Agreement"}
              </Text>
              <Text style={[styles.agreementDocSub, { color: colors.mutedForeground }]}>
                {agreementDocUri ? "Tap to replace" : "Photo of signed agreement"}
              </Text>
            </View>
            {agreementDocUri && (
              <View style={[styles.docCheck, { backgroundColor: colors.primary }]}>
                <Feather name="check" size={12} color="#fff" />
              </View>
            )}
          </Pressable>

          {/* Notes */}
          <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Notes (optional)</Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Any additional notes about this tenancy…"
            placeholderTextColor={colors.mutedForeground}
            multiline
            numberOfLines={3}
            style={[
              styles.input,
              styles.inputMultiline,
              { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.background },
            ]}
          />

          <Pressable
            onPress={handleSaveAgreement}
            style={({ pressed }) => [
              styles.saveBtn,
              { backgroundColor: colors.primary, opacity: pressed || saving ? 0.85 : 1 },
            ]}
            disabled={saving}
          >
            <Feather name="save" size={16} color="#fff" />
            <Text style={styles.saveBtnText}>{saving ? "Saving…" : "Save Agreement Info"}</Text>
          </Pressable>
        </View>

        {/* Members Section */}
        <View style={styles.membersHeader}>
          <View style={styles.membersHeaderLeft}>
            <Feather name="users" size={16} color={colors.primary} />
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              Staying Members
            </Text>
          </View>
          <View style={[styles.memberCountBadge, { backgroundColor: colors.primaryLight }]}>
            <Text style={[styles.memberCountText, { color: colors.primaryDark }]}>
              {members.length}
            </Text>
          </View>
        </View>

        {members.length === 0 ? (
          <View style={[styles.emptyMembers, { borderColor: colors.border }]}>
            <Feather name="user-plus" size={28} color={colors.mutedForeground} />
            <Text style={[styles.emptyMembersTitle, { color: colors.foreground }]}>
              No members added
            </Text>
            <Text style={[styles.emptyMembersSub, { color: colors.mutedForeground }]}>
              Add the people staying in this property along with their documents.
            </Text>
            <Pressable
              onPress={() => setShowAddMember(true)}
              style={[styles.addMemberBtn, { backgroundColor: colors.primary }]}
            >
              <Feather name="user-plus" size={14} color="#fff" />
              <Text style={styles.addMemberBtnText}>Add First Member</Text>
            </Pressable>
          </View>
        ) : (
          members.map((member, index) => (
            <MemberCard
              key={member.id}
              member={member}
              index={index}
              colors={colors}
              onDelete={() => handleDeleteMember(member)}
              onUpdateDoc={handleUpdateDoc}
            />
          ))
        )}

        {members.length > 0 && (
          <Pressable
            onPress={() => setShowAddMember(true)}
            style={[styles.addMoreBtn, { borderColor: colors.primary }]}
          >
            <Feather name="user-plus" size={15} color={colors.primary} />
            <Text style={[styles.addMoreBtnText, { color: colors.primary }]}>Add Another Member</Text>
          </Pressable>
        )}
      </ScrollView>

      {/* Add Member Modal */}
      <Modal
        visible={showAddMember}
        animationType="slide"
        transparent
        onRequestClose={() => setShowAddMember(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: colors.background,
                paddingBottom: Math.max(bottomPad, 20),
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.foreground }]}>Add Member</Text>
              <Pressable onPress={() => setShowAddMember(false)} hitSlop={12}>
                <Feather name="x" size={20} color={colors.mutedForeground} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {[
                { key: "name", label: "Full Name *", placeholder: "Enter full name", kb: "default" },
                { key: "phone", label: "Phone Number *", placeholder: "e.g. 9876543210", kb: "phone-pad" },
                { key: "email", label: "Email (optional)", placeholder: "email@example.com", kb: "email-address" },
                { key: "relation", label: "Relation / Role (optional)", placeholder: "e.g. Head of family, Son, Friend", kb: "default" },
              ].map(({ key, label, placeholder, kb }) => (
                <View key={key} style={{ marginBottom: 14 }}>
                  <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>{label}</Text>
                  <TextInput
                    value={(newMember as Record<string, string>)[key] ?? ""}
                    onChangeText={(val) =>
                      setNewMember((prev) => ({ ...prev, [key]: val }))
                    }
                    placeholder={placeholder}
                    placeholderTextColor={colors.mutedForeground}
                    keyboardType={kb as any}
                    autoCapitalize={kb === "default" ? "words" : "none"}
                    style={[
                      styles.input,
                      { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.card },
                    ]}
                  />
                </View>
              ))}
            </ScrollView>

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => {
                  setNewMember({ ...EMPTY_MEMBER });
                  setShowAddMember(false);
                }}
                style={[styles.cancelBtn, { borderColor: colors.border }]}
              >
                <Text style={[styles.cancelBtnText, { color: colors.foreground }]}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={handleAddMember}
                style={[styles.confirmBtn, { backgroundColor: colors.primary }]}
              >
                <Feather name="user-plus" size={15} color="#fff" />
                <Text style={styles.confirmBtnText}>Add Member</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 10,
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 18, fontWeight: "900" },
  subtitle: { fontSize: 12, marginTop: 1 },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  addBtnText: { color: "#fff", fontSize: 13, fontWeight: "800" },

  // Section
  section: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 16,
  },
  sectionTitle: { fontSize: 15, fontWeight: "800" },

  // Field
  fieldLabel: { fontSize: 12, fontWeight: "600", marginBottom: 6, marginTop: 2 },
  input: {
    height: 44,
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
    marginBottom: 12,
  },
  inputMultiline: {
    height: 80,
    paddingTop: 10,
    textAlignVertical: "top",
  },

  // Tenant type
  tenantTypeRow: { flexDirection: "row", gap: 10, marginBottom: 14 },
  typeOption: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  typeOptionText: { fontSize: 14, fontWeight: "700" },

  // Agreement doc
  agreementDocBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1.5,
    borderRadius: 12,
    borderStyle: "dashed",
    padding: 12,
    marginBottom: 12,
  },
  agreementDocPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  agreementThumb: { width: 44, height: 44, borderRadius: 8 },
  agreementDocLabel: { fontSize: 14, fontWeight: "700" },
  agreementDocSub: { fontSize: 11, marginTop: 2 },

  // Save button
  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 48,
    borderRadius: 12,
    marginTop: 4,
  },
  saveBtnText: { color: "#fff", fontSize: 15, fontWeight: "800" },

  // Members header
  membersHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  membersHeaderLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  memberCountBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  memberCountText: { fontSize: 13, fontWeight: "800" },

  // Member card
  memberCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  memberHeader: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 },
  memberAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
  memberAvatarText: { fontSize: 17, fontWeight: "800" },
  memberName: { fontSize: 15, fontWeight: "700" },
  memberSub: { fontSize: 12, marginTop: 2 },
  memberRelation: { fontSize: 11, fontWeight: "600", marginTop: 2 },
  deleteBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },

  // Doc buttons
  memberDocs: { flexDirection: "row", gap: 10 },
  docBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1.5,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    position: "relative",
  },
  docThumb: { width: 18, height: 18, borderRadius: 4 },
  docBtnText: { fontSize: 11, fontWeight: "600", flex: 1 },
  docCheck: {
    position: "absolute",
    top: -4,
    right: -4,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },

  // Empty members
  emptyMembers: {
    alignItems: "center",
    padding: 30,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: "dashed",
    marginBottom: 14,
  },
  emptyMembersTitle: { fontSize: 16, fontWeight: "800", marginTop: 12, marginBottom: 6 },
  emptyMembersSub: { fontSize: 13, textAlign: "center", lineHeight: 20, maxWidth: 240, marginBottom: 18 },
  addMemberBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 20,
    height: 44,
    borderRadius: 12,
  },
  addMemberBtnText: { color: "#fff", fontSize: 14, fontWeight: "800" },

  // Add more button
  addMoreBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    marginTop: 4,
  },
  addMoreBtnText: { fontSize: 14, fontWeight: "700" },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: "85%",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  modalTitle: { fontSize: 17, fontWeight: "900" },
  modalActions: { flexDirection: "row", gap: 10, marginTop: 16 },
  cancelBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnText: { fontSize: 14, fontWeight: "700" },
  confirmBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 48,
    borderRadius: 12,
  },
  confirmBtnText: { color: "#fff", fontSize: 14, fontWeight: "800" },
});
