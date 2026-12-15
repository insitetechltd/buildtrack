import React, { useState } from "react";
import { ActivityIndicator, Alert, Pressable, Text, View } from "react-native";

import { savedTasksBelongToUser } from "@/state/taskPersistBudget";
import { useAuthStore } from "@/state/authStore";
import { useTaskStore } from "@/state/taskStore.supabase";
import { triggerRefresh } from "@/utils/DataRefreshManager";

import {
  judgeForcedRefresh,
  judgeQuietRefresh,
  judgeSavedList,
  labelsAfter,
} from "./listSyncScenario";
import {
  flushListSyncTrafficLog,
  listSyncTrafficLogPath,
  readListSyncTrafficLog,
  recordListSyncScenario,
} from "./listSyncTrafficLog";

/**
 * Shown only from Developer Settings when `__DEV__` is true.
 * A release bundle drops this module.
 */
export default function ListSyncScenarioCard() {
  const [running, setRunning] = useState(false);

  const onPress = async () => {
    if (running) return;
    setRunning(true);
    try {
      const report = await runCheck();
      Alert.alert(report.pass ? "List sync check passed" : "List sync check", report.text);
    } finally {
      setRunning(false);
    }
  };

  return (
    <Pressable
      testID="developer-settings-list-sync-scenario"
      onPress={onPress}
      disabled={running}
      className="mb-4 rounded-2xl bg-white px-4 py-4"
    >
      <Text className="text-base font-semibold text-[#08576E]">Run list sync check</Text>
      <Text className="mt-1 text-sm text-[#497080]">
        Simulator only. A quiet refresh should ask what changed. Pull to refresh still downloads the whole list.
      </Text>
      {running ? <ActivityIndicator className="mt-3" /> : <View />}
    </Pressable>
  );
}

async function runCheck(): Promise<{ pass: boolean; text: string }> {
  const taskState = useTaskStore.getState();
  const userId = useAuthStore.getState().user?.id;
  const saved = judgeSavedList({
    snapshot: taskState.companySnapshotLoaded === true,
    stampMatches: savedTasksBelongToUser(taskState.savedForUserId, userId),
    taskCount: taskState.tasks.length,
  });
  const path = listSyncTrafficLogPath();
  if (!saved.pass) {
    recordListSyncScenario(`saved-list fail ${saved.title}`);
    await flushListSyncTrafficLog();
    return {
      pass: false,
      text: `${saved.title}. ${saved.detail}\n\nLog: ${path ?? "unavailable"}`,
    };
  }

  recordListSyncScenario("quiet-start");
  await triggerRefresh({ follow: true });
  await flushListSyncTrafficLog();
  const quietLabels = labelsAfter(await readListSyncTrafficLog(), "quiet-start");
  const quiet = judgeQuietRefresh({ labels: quietLabels });

  recordListSyncScenario("forced-start");
  await triggerRefresh({ force: true });
  await flushListSyncTrafficLog();
  const forcedLabels = labelsAfter(await readListSyncTrafficLog(), "forced-start");
  const forced = judgeForcedRefresh({ labels: forcedLabels });

  const pass = quiet.pass && forced.pass;
  return {
    pass,
    text: [
      saved.detail,
      `${quiet.pass ? "Pass" : "Fail"}: ${quiet.title}. ${quiet.detail}`,
      `${forced.pass ? "Pass" : "Fail"}: ${forced.title}. ${forced.detail}`,
      `Log: ${path ?? "unavailable"}`,
    ].join("\n\n"),
  };
}
