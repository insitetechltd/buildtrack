import React, { useState } from "react";
import { View, Text, ScrollView, Pressable, TextInput } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { useThemeStore } from "../state/themeStore";
import { cn } from "../utils/cn";
import StandardHeader from "../components/StandardHeader";
import { useTranslation } from "../utils/useTranslation";
import { useProjectPickerViewAdapter } from "../ui/viewAdapters/useProjectPickerViewAdapter";
import { useAuthStore } from "../state/authStore";
import { isAdmin } from "../types/buildtrack";
import { navigateToCompanyManagementFromRoot } from "../navigation/rootNavigationHelpers";
import { formatDate } from "../utils/dateFormatter";
import type { ProjectPickerListItem } from "../ui/contracts/viewAdapters";

function statusLabelFor(
  t: ReturnType<typeof useTranslation>,
  statusKey: ProjectPickerListItem["statusKey"],
): string {
  if (statusKey === "overdue") return t.projects.overdue;
  if (statusKey === "completed") return t.projects.completed;
  if (statusKey === "cancelled") return t.projects.cancelled;
  if (statusKey === "planning") return t.projects.planning;
  return t.projects.active;
}

function kpiLine(t: ReturnType<typeof useTranslation>, project: ProjectPickerListItem): string {
  const parts: string[] = [];
  if (project.endDate) {
    parts.push(`${t.tasks.due} ${formatDate(project.endDate)}`);
  }
  parts.push(`${project.openTaskCount} ${t.projects.openTasks}`);
  if (project.overdueTaskCount > 0) {
    parts.push(`${project.overdueTaskCount} ${t.projects.overdue}`);
  }
  return parts.join(" · ");
}

interface ProjectPickerScreenProps {
  onNavigateBack: () => void;
  allowBack?: boolean; // If false, prevent going back (required selection)
  onNavigateToProfile?: () => void;
  onNavigateToProjectPicker?: (allowBack?: boolean) => void;
  onOpenCompanyManagement?: () => void;
}

export default function ProjectPickerScreen({
  onNavigateBack,
  allowBack = true,
  onNavigateToProfile,
  onNavigateToProjectPicker,
  onOpenCompanyManagement,
}: ProjectPickerScreenProps) {
  const t = useTranslation();
  const { isDarkMode } = useThemeStore();
  const user = useAuthStore((state) => state.user);
  const canOpenCompanyManagement = Boolean(user && isAdmin(user));
  const handleOpenCompanyManagement =
    onOpenCompanyManagement ?? (() => navigateToCompanyManagementFromRoot());
  const { output, actions } = useProjectPickerViewAdapter({
    allowBack,
    onNavigateBack,
  });
  const [searchQuery, setSearchQuery] = useState("");
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleProjects = normalizedQuery
    ? output.projectItems.filter((project) => {
        const haystack = `${project.title} ${project.description} ${statusLabelFor(t, project.statusKey)} ${kpiLine(t, project)}`.toLowerCase();
        return haystack.includes(normalizedQuery);
      })
    : output.projectItems;
  const hasProjects = output.projectItems.length > 0;

  return (
    <SafeAreaView
      edges={["bottom", "left", "right"]}
      className={cn("flex-1", isDarkMode ? "bg-slate-900" : "bg-gray-50")}
    >
      <StatusBar style={isDarkMode ? "light" : "dark"} />

      <StandardHeader
        title={t.projects.selectProject}
        showBackButton={output.allowBack}
        onBackPress={output.allowBack ? onNavigateBack : undefined}
        onNavigateToProfile={onNavigateToProfile}
        onNavigateToProjectPicker={onNavigateToProjectPicker}
      />

      {hasProjects ? (
        <View className="px-6 pt-4">
          <TextInput
            testID="project-picker__search"
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={t.projects.searchProjects}
            placeholderTextColor={isDarkMode ? "#94a3b8" : "#9ca3af"}
            autoCorrect={false}
            autoCapitalize="none"
            clearButtonMode="while-editing"
            className={cn(
              "rounded-lg border px-4 py-3 text-base",
              isDarkMode ? "border-slate-700 bg-slate-800 text-white" : "border-gray-200 bg-white text-gray-900",
            )}
          />
        </View>
      ) : null}

      <ScrollView
        testID="projectPicker-scroll"
        className="flex-1 px-6 py-4"
        keyboardShouldPersistTaps="handled"
      >
        <Text className={cn(
          "text-sm font-semibold uppercase mb-2 mt-2",
          isDarkMode ? "text-slate-400" : "text-gray-500"
        )}>
          {t.projects.yourProjects} ({visibleProjects.length})
        </Text>

        {output.projectItems.length === 0 ? (
          <View className="items-center justify-center py-16">
            <Ionicons name="folder-open-outline" size={64} color={isDarkMode ? "#475569" : "#9ca3af"} />
            <Text className={cn(
              "text-xl font-medium mt-4",
              isDarkMode ? "text-slate-400" : "text-gray-500"
            )}>
              {t.projects.noProjectsAvailable}
            </Text>
            <Text className={cn(
              "text-center mt-2 px-8",
              isDarkMode ? "text-slate-500" : "text-gray-400"
            )}>
              {t.projects.noProjectsMessage}
            </Text>
            {canOpenCompanyManagement ? (
              <Pressable
                testID="project-picker__open-company-management"
                onPress={handleOpenCompanyManagement}
                className="mt-6 rounded-lg bg-[#08576E] px-5 py-3"
                accessibilityRole="button"
                accessibilityLabel="Open Company management"
              >
                <Text className="text-base font-semibold text-white">
                  Open Company management
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : visibleProjects.length === 0 ? (
          <View className="items-center justify-center py-16">
            <Text className={cn(
              "text-xl font-medium",
              isDarkMode ? "text-slate-400" : "text-gray-500"
            )}>
              {t.projects.noProjectsFound}
            </Text>
            <Text className={cn(
              "text-center mt-2 px-8",
              isDarkMode ? "text-slate-500" : "text-gray-400"
            )}>
              {t.projects.tryAdjustingSearch}
            </Text>
          </View>
        ) : (
          visibleProjects.map((project) => (
            <Pressable
              key={project.projectId}
              testID={`project-picker__row-${project.projectId}`}
              onPress={() => {
                void actions.handleSelectProject(project.projectId);
              }}
              disabled={output.isProjectSwitching}
              className={cn(
                "bg-white border rounded-lg p-4 mb-2",
                isDarkMode ? "bg-slate-800 border-slate-700" : "bg-white border-gray-200",
                project.isSelected
                  ? isDarkMode
                    ? "border-blue-500 bg-blue-900/30"
                    : "border-blue-500 bg-blue-50"
                  : "",
                output.isProjectSwitching && "opacity-50"
              )}
            >
              <View className="flex-row items-center">
                <Text
                  className={cn(
                    "flex-1 text-lg font-semibold",
                    project.isSelected
                      ? isDarkMode
                        ? "text-blue-300"
                        : "text-blue-700"
                      : isDarkMode
                        ? "text-white"
                        : "text-gray-900",
                  )}
                  numberOfLines={1}
                >
                  {project.title}
                </Text>
                {project.isSelected ? (
                  <Ionicons
                    name="checkmark-circle"
                    size={24}
                    color={isDarkMode ? "#60a5fa" : "#2563eb"}
                  />
                ) : null}
              </View>
              <View className="mt-2 flex-row items-center">
                <Text
                  testID={`project-picker__status-${project.projectId}`}
                  className={cn(
                    "w-20 text-sm font-semibold",
                    project.statusKey === "completed"
                      ? isDarkMode
                        ? "text-green-300"
                        : "text-green-700"
                      : project.statusKey === "overdue"
                        ? isDarkMode
                          ? "text-red-300"
                          : "text-red-700"
                        : project.statusKey === "active"
                          ? isDarkMode
                            ? "text-white"
                            : "text-gray-900"
                          : isDarkMode
                            ? "text-slate-400"
                            : "text-gray-500",
                  )}
                  numberOfLines={1}
                >
                  {statusLabelFor(t, project.statusKey)}
                </Text>
                <View className="ml-2 flex-1 flex-row items-center">
                  <View
                    className={cn(
                      "h-2 flex-1 overflow-hidden rounded-full",
                      isDarkMode ? "bg-slate-700" : "bg-gray-200",
                    )}
                  >
                    <View
                      testID={`project-picker__bar-${project.projectId}`}
                      className={cn(
                        "h-2 rounded-full",
                        project.progressPercent >= 100 ? "bg-green-600" : "bg-[#08576E]",
                      )}
                      style={{ width: `${project.progressPercent}%` }}
                    />
                  </View>
                  <Text
                    className={cn(
                      "ml-2 w-10 text-right text-xs font-medium",
                      project.progressPercent >= 100
                        ? isDarkMode
                          ? "text-green-300"
                          : "text-green-700"
                        : isDarkMode
                          ? "text-slate-400"
                          : "text-gray-500",
                    )}
                  >
                    {project.progressPercent}%
                  </Text>
                </View>
              </View>
              <Text
                testID={`project-picker__kpi-${project.projectId}`}
                className={cn(
                  "mt-2 text-sm",
                  isDarkMode ? "text-slate-400" : "text-gray-600",
                )}
                numberOfLines={1}
              >
                {kpiLine(t, project)}
              </Text>
            </Pressable>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
