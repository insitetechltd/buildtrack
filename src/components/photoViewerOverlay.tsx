import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { initialWindowMetrics, useSafeAreaInsets } from "react-native-safe-area-context";

/** Sits above the photo so a full-bleed screenshot cannot cover or swallow Close. */
export function PhotoViewerOverlay({ children }: { children: React.ReactNode }) {
  return (
    <View
      pointerEvents="box-none"
      collapsable={false}
      style={[StyleSheet.absoluteFillObject, styles.overlay]}
    >
      {children}
    </View>
  );
}

export function usePhotoViewerInsets() {
  const insets = useSafeAreaInsets();
  const windowTop = initialWindowMetrics?.insets.top ?? 0;
  const windowBottom = initialWindowMetrics?.insets.bottom ?? 0;
  return {
    top: Math.max(insets.top, windowTop, 20) + 8,
    right: Math.max(insets.right, 16),
    bottom: Math.max(insets.bottom, windowBottom, 24),
  };
}

export function PhotoViewerCloseButton({
  testID,
  onPress,
}: {
  testID: string;
  onPress: () => void;
}) {
  const insets = usePhotoViewerInsets();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel="Close photo"
      onPress={onPress}
      style={[styles.close, { top: insets.top, right: insets.right }]}
    >
      <Text style={styles.closeLabel}>Close</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  overlay: {
    zIndex: 20,
    elevation: 20,
  },
  close: {
    position: "absolute",
    minHeight: 44,
    minWidth: 72,
    paddingHorizontal: 16,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.82)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.92)",
  },
  closeLabel: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "600",
  },
});
