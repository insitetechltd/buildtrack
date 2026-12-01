import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { useNavigation } from "@react-navigation/native";
import { useTaskDetailViewAdapter } from "@/ui/viewAdapters/useTaskDetailViewAdapter";
import ModernScreenHeader from "@/components/ModernScreenHeader";
import BrandHeaderTitle from "@/components/BrandHeaderTitle";
import TaskDetailInfoCard from "@/components/taskDetail/TaskDetailInfoCard";
import TaskDetailQuickActions from "@/components/taskDetail/TaskDetailQuickActions";
import TaskActivityTimeline from "@/components/taskDetail/TaskActivityTimeline";
import TaskDetailFilesSection from "@/components/taskDetail/TaskDetailFilesSection";
import {
  IPAD_TASK_DETAIL_META_FLEX,
  IPAD_TASK_DETAIL_THREAD_FLEX,
  isIpadLandscapeMetaSplit,
} from "@/components/taskDetail/ipadTimelineEvidenceLayout";
import ReportReplyComposer, {
  applyServerCompletion,
  progressDockIsDirty,
  progressDockShouldInterceptLeave,
} from "@/components/taskDetail/ReportReplyComposer";
import { ReportTriageSpeedDial } from "@/components/ReportTriageSpeedDial";
import ArchiveConfirmSheet from "@/components/ArchiveConfirmSheet";
import { mapBannerModelToBannerProps } from "@/ui/mappers/taskDetailMappers";
import type { BannerPrimitiveContract } from "@/ui/contracts/primitives";
import type { SelectedPhoto } from "@/utils/usePhotoSelection";
import { useAuthStore } from "@/state/authStore";
import { uploadFileWithVerification } from "@/api/fileUploadService";
import { ensureCappedLocalPhoto } from "@/utils/ensureCappedLocalPhoto";
import {
  chosenPhotosAllUploaded,
  evidencePhotosFailedMessage,
} from "@/utils/evidencePhotoSubmit";
import { useTranslation } from "@/utils/useTranslation";
import { navigateToAddPhotosCaptureSession } from "@/navigation/captureFirstCameraFlow";
import { mergeUniqueAttachments, type SelectedTaskFile } from "@/utils/mergeTaskAttachments";
import {
  setReportTriageDialExpanded,
  toggleReportTriageDialExpanded,
  useReportTriageDialExpanded,
} from "@/navigation/reportTriageSpeedDialStore";
import { navigateReportTriageAction } from "@/navigation/taskDetailBackNavigation";

/** Unified Triage Dock height — anchors Create/Resolve satellites above leading +. */
const REPORT_REPLY_DOCK_HEIGHT = 56;

interface TaskDetailScreenProps {
  taskId: string;
  subTaskId?: string;
  /** Drafts returned from CaptureSession → Select Photos for report reply. */
  inboundSelectedPhotos?: SelectedPhoto[];
  onNavigateBack: () => void;
  onNavigateToCreateTask?: (
    parentTaskId?: string,
    parentSubTaskId?: string,
    editTaskId?: string,
    actionType?: 'edit' | 'update' | 'photos' | 'comment' | 'reassign' | 'triage',
    updateTargetSubTaskId?: string,
  ) => void;
  onNavigateToRejectTask?: (taskId: string, subTaskId?: string) => void;
  onNavigateToTaskDetail?: (taskId: string, subTaskId?: string) => void;
  onNavigateToProfile?: () => void;
  onNavigateToProjectPicker?: (allowBack?: boolean) => void;
}

const BannerPrimitive = ({ contract }: { contract: BannerPrimitiveContract }) => {
  const bgColors = {
    amber: "bg-amber-50 border-amber-200 text-amber-900",
    green: "bg-green-50 border-green-200 text-green-900",
    red: "bg-red-50 border-red-200 text-red-900",
  };
  const iconColors = {
    amber: "#f59e0b",
    green: "#16a34a",
    red: "#dc2626",
  };
  const iconBg = {
    amber: "bg-amber-100",
    green: "bg-green-100",
    red: "bg-red-100",
  };

  return (
    <View className={`border-b-2 px-6 py-4 ${bgColors[contract.colorScheme].split(" ")[0]} ${bgColors[contract.colorScheme].split(" ")[1]}`}>
      <View className="flex-row items-center">
        <View className={`w-10 h-10 rounded-full items-center justify-center mr-3 ${iconBg[contract.colorScheme]}`}>
          <Ionicons name={contract.iconName as any} size={24} color={iconColors[contract.colorScheme]} />
        </View>
        <View className="flex-1">
          <Text className={`text-xl font-bold ${bgColors[contract.colorScheme].split(" ")[2]}`}>
            {contract.title}
          </Text>
          {contract.subtitle && (
            <Text className={`text-base mt-1 ${bgColors[contract.colorScheme].split(" ")[2]} opacity-80`}>
              {contract.subtitle}
            </Text>
          )}
        </View>
      </View>
    </View>
  );
};

export default function TaskDetailScreen(props: TaskDetailScreenProps) {
  const { output, actions } = useTaskDetailViewAdapter({
    taskId: props.taskId,
    subTaskId: props.subTaskId
  });
  const t = useTranslation();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const splitIpadLandscapeMeta = isIpadLandscapeMetaSplit(
    Platform,
    windowWidth,
    windowHeight,
  );
  const user = useAuthStore((state) => state.user);
  const navigation = useNavigation<{
    navigate: (name: string, params?: object) => void;
    push?: (name: string, params?: object) => void;
    getParent?: () => { getState?: () => unknown } | undefined;
    addListener?: (
      event: string,
      cb: (event: { preventDefault: () => void; data: { action: unknown } }) => void,
    ) => () => void;
    dispatch?: (action: unknown) => void;
  }>();
  const triageDialExpanded = useReportTriageDialExpanded();
  const [isArchiveConfirmVisible, setIsArchiveConfirmVisible] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);
  const [replyDraft, setReplyDraft] = useState("");
  const [replyPhotos, setReplyPhotos] = useState<SelectedPhoto[]>([]);
  const [replyFiles, setReplyFiles] = useState<SelectedTaskFile[]>([]);
  const [isReplySubmitting, setIsReplySubmitting] = useState(false);
  const [dockCompletionPercentage, setDockCompletionPercentage] = useState(0);
  const [savedCompletionPercentage, setSavedCompletionPercentage] = useState(0);
  const allowDockLeaveRef = useRef(false);
  const progressDockDirtyRef = useRef(false);
  const pendingSubmittedCompletionRef = useRef<number | null>(null);
  const pendingCompletionTaskIdRef = useRef(props.taskId);
  const isReplySubmittingRef = useRef(false);

  const detailDock =
    output.detailDock ??
    (output.reportTriage
      ? { mode: "report_reply" as const, completionPercentage: 0 }
      : undefined);
  const showDetailDock = Boolean(detailDock);
  const isReportDock = detailDock?.mode === "report_reply";
  const isPmReportTriage = Boolean(output.reportTriage);
  const showWorkerReportFab = isReportDock && !isPmReportTriage;
  const showReportSpeedDial = isPmReportTriage || showWorkerReportFab;
  const isProgressDock = detailDock?.mode === "progress";
  const progressDockDirty =
    Boolean(isProgressDock) &&
    progressDockIsDirty({
      draft: replyDraft,
      photoCount: replyPhotos.length,
      fileCount: replyFiles.length,
      completionPercentage: dockCompletionPercentage,
      savedCompletionPercentage,
    });
  progressDockDirtyRef.current = progressDockDirty;

  if (pendingCompletionTaskIdRef.current !== props.taskId) {
    pendingCompletionTaskIdRef.current = props.taskId;
    pendingSubmittedCompletionRef.current = null;
  }

  useEffect(() => {
    if (
      detailDock?.mode === "progress" ||
      detailDock?.mode === "awaiting_review" ||
      detailDock?.mode === "review_decision" ||
      detailDock?.mode === "archive"
    ) {
      const next = applyServerCompletion({
        server: detailDock.completionPercentage,
        dirty: detailDock.mode === "progress" && progressDockDirtyRef.current,
        pendingSubmit: pendingSubmittedCompletionRef.current,
      });
      if (!next) {
        return;
      }
      pendingSubmittedCompletionRef.current = next.pendingSubmit;
      setSavedCompletionPercentage(next.saved);
      setDockCompletionPercentage(next.dock);
    }
  }, [detailDock?.completionPercentage, detailDock?.mode, props.taskId]);

  useEffect(() => {
    if (!props.inboundSelectedPhotos?.length) {
      return;
    }
    setReplyPhotos((prev) =>
      mergeUniqueAttachments(prev, props.inboundSelectedPhotos!) as SelectedPhoto[],
    );
  }, [props.inboundSelectedPhotos]);

  const handleConfirmArchive = () => {
    setIsArchiving(true);
    void actions
      .archiveTask()
      .then(() => {
        setIsArchiving(false);
        setIsArchiveConfirmVisible(false);
        // Always leave Detail after archive — return to Activity / Tasks origin.
        props.onNavigateBack?.();
      })
      .catch((error) => {
        setIsArchiving(false);
        Alert.alert(
          "Unable to archive task",
          error instanceof Error ? error.message : "Please try again.",
        );
      });
  };

  const handleAddReplyPhotos = useCallback(() => {
    if (!user?.id || !user.companyId) {
      return;
    }
    navigateToAddPhotosCaptureSession(navigation, {
      returnScreen: "TaskDetail",
      taskId: props.taskId,
      subTaskId: props.subTaskId,
      companyId: user.companyId,
      userId: user.id,
      uploadImmediately: false,
      entityType: "task-update",
      sourceTaskId: props.taskId,
      sourceSubTaskId: props.subTaskId,
    });
  }, [navigation, props.subTaskId, props.taskId, user?.companyId, user?.id]);

  const handleRemoveReplyPhoto = useCallback((index: number) => {
    setReplyPhotos((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const handleAddReplyFiles = useCallback(async () => {
    Keyboard.dismiss();
    const result = await DocumentPicker.getDocumentAsync({
      type: "*/*",
      multiple: true,
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets?.length) {
      return;
    }

    const maxBytes = 50 * 1024 * 1024;
    const oversized = result.assets.filter((asset) => (asset.size || 0) > maxBytes);
    const accepted = result.assets.filter((asset) => (asset.size || 0) <= maxBytes);
    if (oversized.length > 0) {
      Alert.alert(
        "File Too Large",
        `${oversized.length} file(s) exceed the 50MB limit and were not added.`,
      );
    }
    if (accepted.length === 0) {
      return;
    }

    const incoming: SelectedTaskFile[] = accepted.map((asset) => ({
      uri: asset.uri,
      fileName: asset.name || "file",
      mimeType: asset.mimeType || "application/octet-stream",
      kind: "file",
    }));
    setReplyFiles((prev) => {
      const seen = new Set(prev.map((file) => file.uri));
      return [...prev, ...incoming.filter((file) => !seen.has(file.uri))];
    });
  }, []);

  const handleRemoveReplyFile = useCallback((index: number) => {
    setReplyFiles((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const uploadReplyPhotos = useCallback(
    async (photosToUpload: SelectedPhoto[]): Promise<string[]> => {
      if (!user?.id || !user.companyId || photosToUpload.length === 0) {
        return [];
      }
      // M-PERF-04 B1: compress+upload each reply photo independently. Order follows input.
      // A missing file or failed upload is omitted; handleSubmitReply fail-closes on the count.
      const uploaded = await Promise.all(
        photosToUpload.map(async (photo): Promise<string | null> => {
          try {
            const uriToUpload = await ensureCappedLocalPhoto(photo);
            const fileInfo = await FileSystem.getInfoAsync(uriToUpload);
            if (!fileInfo.exists) {
              return null;
            }
            const result = await uploadFileWithVerification({
              file: {
                uri: uriToUpload,
                name: photo.fileName,
                type: "image/jpeg",
              },
              entityType: "task-update",
              entityId: props.taskId,
              companyId: user.companyId,
              userId: user.id,
            });
            if (result.success && result.file?.public_url) {
              return result.file.public_url;
            }
            return null;
          } catch (error) {
            console.error(error);
            return null;
          }
        }),
      );
      return uploaded.filter((url): url is string => Boolean(url));
    },
    [props.taskId, user?.companyId, user?.id],
  );

  const uploadReplyFiles = useCallback(
    async (filesToUpload: SelectedTaskFile[]): Promise<{ url: string; name: string }[]> => {
      if (!user?.id || !user.companyId || filesToUpload.length === 0) {
        return [];
      }
      const uploaded = await Promise.all(
        filesToUpload.map(async (file): Promise<{ url: string; name: string } | null> => {
          try {
            const fileInfo = await FileSystem.getInfoAsync(file.uri);
            if (!fileInfo.exists) {
              return null;
            }
            const result = await uploadFileWithVerification({
              file: {
                uri: file.uri,
                name: file.fileName,
                type: file.mimeType || "application/octet-stream",
              },
              entityType: "task-update",
              entityId: props.taskId,
              companyId: user.companyId,
              userId: user.id,
            });
            if (result.success && result.file?.public_url) {
              return { url: result.file.public_url, name: file.fileName };
            }
            return null;
          } catch (error) {
            console.error(error);
            return null;
          }
        }),
      );
      return uploaded.filter((item): item is { url: string; name: string } => Boolean(item));
    },
    [props.taskId, user?.companyId, user?.id],
  );

  const closeReportWithReply = useCallback(
    async (
      description: string,
      options?: { leaveAfter?: boolean; closeLine?: "acknowledgement" | "reply" },
    ) => {
      if (isReplySubmittingRef.current) {
        return;
      }
      isReplySubmittingRef.current = true;
      setIsReplySubmitting(true);
      try {
        let photoUrls: string[] = [];
        if (replyPhotos.length > 0) {
          photoUrls = await uploadReplyPhotos(replyPhotos);
          if (!chosenPhotosAllUploaded(replyPhotos.length, photoUrls.length)) {
            Alert.alert(
              "Photos did not upload",
              evidencePhotosFailedMessage(photoUrls.length, replyPhotos.length),
            );
            return;
          }
        }
        let fileRefs: { url: string; name: string }[] = [];
        if (replyFiles.length > 0) {
          fileRefs = await uploadReplyFiles(replyFiles);
          if (!chosenPhotosAllUploaded(replyFiles.length, fileRefs.length)) {
            Alert.alert(
              "Files did not upload",
              evidencePhotosFailedMessage(fileRefs.length, replyFiles.length),
            );
            return;
          }
        }
        await actions.resolveReportWithReply({
          description,
          photos: photoUrls,
          ...(fileRefs.length > 0 ? { files: fileRefs } : {}),
          ...(options?.closeLine ? { closeLine: options.closeLine } : {}),
        });
        setReplyDraft("");
        setReplyPhotos([]);
        setReplyFiles([]);
        if (options?.leaveAfter) {
          props.onNavigateBack?.();
        }
      } catch {
        // Comment may already exist. Keep the draft so the closer can retry.
        Alert.alert(
          t.errors?.error || "Error",
          t.createTask?.resolveReportConfirmBody ||
            "Unable to resolve this report. Try again.",
        );
      } finally {
        isReplySubmittingRef.current = false;
        setIsReplySubmitting(false);
      }
    },
    [
      actions,
      props,
      replyFiles,
      replyPhotos,
      t.createTask?.resolveReportConfirmBody,
      t.errors?.error,
      uploadReplyFiles,
      uploadReplyPhotos,
    ],
  );

  const handleWorkerResolveWithComment = useCallback(() => {
    const note = replyDraft.trim();
    if (!note) {
      Alert.alert(
        "Comment required",
        "Write a short note in the field, then open + and tap Resolve.",
      );
      return;
    }
    void closeReportWithReply(note, { leaveAfter: true, closeLine: "acknowledgement" });
  }, [closeReportWithReply, replyDraft]);

  const handlePmResolve = useCallback(() => {
    const description = replyDraft.trim();
    if (!description) {
      Alert.alert(
        "Comment required",
        "Write a short note in the field, then open + and tap Resolve.",
      );
      return;
    }
    Alert.alert(
      t.createTask?.resolveReportWithReplyConfirmTitle || "Resolve with reply?",
      t.createTask?.resolveReportWithReplyConfirmBody ||
        "Sends your reply, then closes this report. The report and full history stay in the project forever.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: t.createTask?.resolveReportWithReplyConfirmAction || "Resolve with reply",
          onPress: () => {
            void closeReportWithReply(description);
          },
        },
      ],
    );
  }, [
    closeReportWithReply,
    replyDraft,
    t.createTask?.resolveReportWithReplyConfirmAction,
    t.createTask?.resolveReportWithReplyConfirmBody,
    t.createTask?.resolveReportWithReplyConfirmTitle,
  ]);

  const handleSubmitReply = useCallback(async () => {
    const description = replyDraft.trim();
    if (!description || isReplySubmittingRef.current || !detailDock) {
      return;
    }
    Keyboard.dismiss();
    isReplySubmittingRef.current = true;
    setIsReplySubmitting(true);
    try {
      let photoUrls: string[] = [];
      if (replyPhotos.length > 0) {
        photoUrls = await uploadReplyPhotos(replyPhotos);
        if (!chosenPhotosAllUploaded(replyPhotos.length, photoUrls.length)) {
          Alert.alert(
            "Photos did not upload",
            evidencePhotosFailedMessage(photoUrls.length, replyPhotos.length),
          );
          return;
        }
      }
      let fileRefs: { url: string; name: string }[] = [];
      if (replyFiles.length > 0) {
        fileRefs = await uploadReplyFiles(replyFiles);
        if (!chosenPhotosAllUploaded(replyFiles.length, fileRefs.length)) {
          Alert.alert(
            "Files did not upload",
            evidencePhotosFailedMessage(fileRefs.length, replyFiles.length),
          );
          return;
        }
      }
      if (detailDock.mode === "progress") {
        await actions.submitDockProgress({
          description,
          photos: photoUrls,
          completionPercentage: dockCompletionPercentage,
          ...(fileRefs.length > 0 ? { files: fileRefs } : {}),
        });
        pendingSubmittedCompletionRef.current = dockCompletionPercentage;
        setSavedCompletionPercentage(dockCompletionPercentage);
      } else {
        await actions.replyToReport({
          description,
          photos: photoUrls,
          ...(fileRefs.length > 0 ? { files: fileRefs } : {}),
        });
      }
      setReplyDraft("");
      setReplyPhotos([]);
      setReplyFiles([]);
    } catch {
      Alert.alert(
        t.errors?.error || "Error",
        detailDock.mode === "progress"
          ? t.taskDetail?.failedToSubmitUpdate || "Failed to submit update"
          : t.createTask?.replyFailed || "Failed to send reply",
      );
    } finally {
      isReplySubmittingRef.current = false;
      setIsReplySubmitting(false);
    }
  }, [
    actions,
    detailDock,
    dockCompletionPercentage,
    replyDraft,
    replyFiles,
    replyPhotos,
    t.createTask?.replyFailed,
    t.errors?.error,
    t.taskDetail?.failedToSubmitUpdate,
    uploadReplyFiles,
    uploadReplyPhotos,
  ]);

  const resetProgressDockDraft = useCallback(() => {
    setReplyDraft("");
    setReplyPhotos([]);
    setReplyFiles([]);
    setDockCompletionPercentage(savedCompletionPercentage);
  }, [savedCompletionPercentage]);

  const promptProgressDockLeave = useCallback(
    (onLeave: () => void) => {
      if (!isProgressDock || !progressDockDirty) {
        onLeave();
        return;
      }
      if (isReplySubmittingRef.current) {
        return;
      }
      const canSubmit = replyDraft.trim().length > 0;
      const buttons: Array<{
        text: string;
        style?: "cancel" | "destructive" | "default";
        onPress?: () => void;
      }> = [
        { text: "Stay", style: "cancel" },
        {
          text: "Discard",
          style: "destructive",
          onPress: () => {
            resetProgressDockDraft();
            allowDockLeaveRef.current = true;
            onLeave();
          },
        },
      ];
      if (canSubmit) {
        buttons.push({
          text: "Submit",
          onPress: () => {
            void handleSubmitReply();
          },
        });
      }
      Alert.alert(
        "Submit this update?",
        "Leaving discards the note, photos, files, and unsaved %.",
        buttons,
      );
    },
    [
      handleSubmitReply,
      isProgressDock,
      progressDockDirty,
      replyDraft,
      resetProgressDockDraft,
    ],
  );

  const handleHeaderBack = useCallback(() => {
    promptProgressDockLeave(() => {
      props.onNavigateBack();
    });
  }, [promptProgressDockLeave, props]);

  useEffect(() => {
    if (typeof navigation.addListener !== "function") {
      return;
    }
    const unsubscribe = navigation.addListener("beforeRemove", (event) => {
      if (allowDockLeaveRef.current) {
        return;
      }
      if (detailDock?.mode !== "progress") {
        return;
      }
      if (
        !progressDockShouldInterceptLeave(
          event.data?.action as { type?: string; payload?: { name?: string } },
        )
      ) {
        return;
      }
      if (
        !progressDockIsDirty({
          draft: replyDraft,
          photoCount: replyPhotos.length,
          fileCount: replyFiles.length,
          completionPercentage: dockCompletionPercentage,
          savedCompletionPercentage,
        })
      ) {
        return;
      }
      event.preventDefault();
      promptProgressDockLeave(() => {
        allowDockLeaveRef.current = true;
        navigation.dispatch?.(event.data.action);
      });
    });
    return unsubscribe;
  }, [
    detailDock?.mode,
    dockCompletionPercentage,
    navigation,
    promptProgressDockLeave,
    replyDraft,
    replyFiles.length,
    replyPhotos.length,
    savedCompletionPercentage,
  ]);

  const handleCancelDockReview = useCallback(async () => {
    if (isReplySubmitting || detailDock?.mode !== "awaiting_review") {
      return;
    }
    setIsReplySubmitting(true);
    try {
      await actions.cancelDockReview();
      setReplyDraft("");
      setReplyPhotos([]);
    } catch {
      Alert.alert(
        t.errors?.error || "Error",
        t.taskDetail?.failedToSubmitUpdate || "Failed to cancel review",
      );
    } finally {
      setIsReplySubmitting(false);
    }
  }, [actions, detailDock?.mode, isReplySubmitting, t.errors?.error, t.taskDetail?.failedToSubmitUpdate]);

  const handleApproveDockReview = useCallback(() => {
    if (isReplySubmitting || detailDock?.mode !== "review_decision") {
      return;
    }
    setIsReplySubmitting(true);
    void actions
      .approveTask()
      .catch(() => {
        Alert.alert(
          t.errors?.error || "Error",
          t.taskDetail?.failedToSubmitUpdate || "Failed to accept completion",
        );
      })
      .finally(() => {
        setIsReplySubmitting(false);
      });
  }, [actions, detailDock?.mode, isReplySubmitting, t.errors?.error, t.taskDetail?.failedToSubmitUpdate]);

  const handleRejectDockReview = useCallback(() => {
    if (isReplySubmitting || detailDock?.mode !== "review_decision") {
      return;
    }
    if (props.onNavigateToRejectTask) {
      props.onNavigateToRejectTask(props.taskId, props.subTaskId);
    }
  }, [
    detailDock?.mode,
    isReplySubmitting,
    props.onNavigateToRejectTask,
    props.subTaskId,
    props.taskId,
  ]);

  const handleActionPress = (actionId: string) => {
    switch (actionId) {
      case 'accept_task':
        actions.acceptTask();
        break;
      case 'decline_task':
        Alert.prompt("Decline Task", "Reason for declining:", (reason) => {
          if (reason) actions.declineTask(reason);
        });
        break;
      case 'submit_review':
        actions.submitForReview();
        break;
      case 'approve_task':
        actions.approveTask();
        break;
      case 'toggle_critical_this_week':
        actions.toggleCriticalThisWeek();
        break;
      case 'archive_task':
        setIsArchiveConfirmVisible(true);
        break;
      case 'reject_task':
        if (props.onNavigateToRejectTask) {
          props.onNavigateToRejectTask(props.taskId, props.subTaskId);
        }
        break;
      case 'edit_task':
        if (props.onNavigateToCreateTask) {
          props.onNavigateToCreateTask(undefined, undefined, props.taskId, 'edit');
        }
        break;
      case 'reassign_task':
        if (props.onNavigateToCreateTask) {
          props.onNavigateToCreateTask(undefined, undefined, props.taskId, 'reassign');
        }
        break;
      case 'add_comment':
        if (props.onNavigateToCreateTask) {
          props.onNavigateToCreateTask(
            undefined,
            undefined,
            props.taskId,
            'comment',
            props.subTaskId,
          );
        }
        break;
      case 'update_progress':
        if (props.onNavigateToCreateTask) {
          props.onNavigateToCreateTask(
            undefined,
            undefined,
            props.taskId,
            'photos',
            props.subTaskId,
          );
        }
        break;
      case 'upload_photos':
        if (props.onNavigateToCreateTask) {
          props.onNavigateToCreateTask(
            undefined,
            undefined,
            props.taskId,
            'photos',
            props.subTaskId,
          );
        }
        break;
      case 'add_subtask':
        // Deferred product surface (2026-09-07). Handler kept inert so old actionIds
        // cannot open nested Create Task until a future enhancement re-homes the entry.
        break;
    }
  };

  const hasQuickActions = Boolean(output.quickActions?.actions?.length);
  const scrollRegionBottomPadding = showDetailDock ? 24 : 16;

  if (!output.readiness.hasUsableData) {
    // Continuity is always present from the live adapter; optional-chain so a
    // partial mock / future regression cannot crash the loading shell.
    if (output.continuity?.shouldRenderEmptyState) {
      return (
        <SafeAreaView edges={['left', 'right']} className="flex-1 bg-gray-50">
          <ModernScreenHeader
            title="Unavailable"
            titleNode={(
              <BrandHeaderTitle
                label="Unavailable"
                titleTestID="task-detail__header_title"
              />
            )}
            showBackButton={true}
            onBackPress={handleHeaderBack}
          />
          <View
            testID="task-detail__unavailable"
            className="flex-1 items-center justify-center px-8"
          >
            <Text className="text-center text-base font-semibold text-slate-900">
              This task is no longer available
            </Text>
            <Text className="mt-2 text-center text-sm text-slate-500">
              It may have been archived or removed. Go back to your task list.
            </Text>
            {props.onNavigateBack ? (
              <Pressable
                testID="task-detail__unavailable_back"
                accessibilityRole="button"
                accessibilityLabel="Go back"
                onPress={props.onNavigateBack}
                className="mt-6 min-h-[44px] items-center justify-center rounded-2xl bg-[#08576E] px-5"
              >
                <Text className="text-base font-semibold text-white">Go back</Text>
              </Pressable>
            ) : null}
          </View>
        </SafeAreaView>
      );
    }

    return (
      <SafeAreaView edges={['left', 'right']} className="flex-1 bg-gray-50">
        <ModernScreenHeader 
          title="Loading..."
          titleNode={(
            <BrandHeaderTitle
              label="Loading..."
              titleTestID="task-detail__header_title"
            />
          )}
          showBackButton={true}
          onBackPress={handleHeaderBack}
        />
        <View className="flex-1 items-center justify-center">
          <Text>Loading task details...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const infoCardModel = output.infoCard
    ? {
        ...output.infoCard,
        title: output.infoCard.title ?? output.taskHero.title,
        statusLabel: output.infoCard.statusLabel ?? output.taskHero.statusLabel,
        categoryLabel: output.infoCard.categoryLabel ?? output.taskHero.categoryLabel,
        completionLabel: output.infoCard.completionLabel ?? output.taskHero.completionLabel,
        dueDateLabel: output.infoCard.dueDateLabel ?? output.taskHero.dueDateLabel,
        isCritical: output.infoCard.isCritical ?? output.taskHero.isCritical,
        criticalLabel: output.infoCard.criticalLabel ?? output.taskHero.criticalLabel,
      }
    : undefined;

  const infoCardNode = infoCardModel ? (
    <TaskDetailInfoCard
      model={infoCardModel}
      onEditPress={
        infoCardModel.showEditAction
          ? () => handleActionPress("edit_task")
          : undefined
      }
      onReassignPress={
        infoCardModel.showReassignAction
          ? () => handleActionPress("reassign_task")
          : undefined
      }
    />
  ) : null;

  const workThreadScroll = (
    <ScrollView
      testID="task-detail__workthread_scroll"
      className="flex-1"
      contentContainerStyle={{
        paddingBottom: scrollRegionBottomPadding,
        flexGrow: 1,
      }}
      scrollEnabled
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {output.banners.map(banner => (
        <BannerPrimitive key={banner.id} contract={mapBannerModelToBannerProps(banner)} />
      ))}

      {hasQuickActions ? (
        <TaskDetailQuickActions
          model={output.quickActions!}
          onPress={handleActionPress}
        />
      ) : null}

      <TaskActivityTimeline
        testID="task-detail__activity_thread"
        thread={output.activityThread}
      />
      <TaskDetailFilesSection
        photosTitle={t?.taskDetail?.photos || "Photos"}
        filesTitle={t?.taskDetail?.files || "Files"}
        files={output.files ?? []}
      />
    </ScrollView>
  );

  return (
    <>
    <SafeAreaView edges={['left', 'right']} className="flex-1 bg-gray-50">
      <StatusBar style="dark" />
      
      <ModernScreenHeader 
        title="Task Details"
        titleNode={(
          <View testID="task-detail__header_title_block">
            <BrandHeaderTitle
              label="Task Details"
              titleTestID="task-detail__header_title"
            />
          </View>
        )}
        showBackButton={true}
        onBackPress={handleHeaderBack}
        onNavigateToProfile={props.onNavigateToProfile}
        onNavigateToProjectPicker={props.onNavigateToProjectPicker}
      />

      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={0}
      >
      <View className="flex-1">
          <View
            testID="task-detail__scroll_region"
            className="flex-1"
            style={
              splitIpadLandscapeMeta
                ? { flex: 1, flexDirection: "row" }
                : { flex: 1 }
            }
          >
          {/* Portrait/phone: info card pinned above the thread. iPad landscape: info left, thread right. */}
          {splitIpadLandscapeMeta ? (
            <>
              <View
                testID="task-detail__meta_column"
                className="border-r border-slate-200"
                style={{ flex: IPAD_TASK_DETAIL_META_FLEX, minWidth: 0 }}
              >
                <ScrollView
                  className="flex-1"
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  {infoCardNode}
                </ScrollView>
              </View>
              <View
                testID="task-detail__thread_column"
                style={{ flex: IPAD_TASK_DETAIL_THREAD_FLEX, minWidth: 0 }}
              >
                {workThreadScroll}
              </View>
            </>
          ) : (
            <>
              {infoCardNode}
              {workThreadScroll}
            </>
          )}
          </View>

          {showDetailDock && detailDock ? (
            <ReportReplyComposer
              mode={detailDock.mode}
              placeholder={
                detailDock.mode === "progress"
                  ? t.taskDetail?.updateDescriptionPlaceholder || "Describe what you've done..."
                  : t.createTask?.replyPlaceholder || "Write a reply to the reporter…"
              }
              sendLabel="Send"
              draft={replyDraft}
              photos={replyPhotos}
              files={replyFiles}
              isSubmitting={isReplySubmitting}
              onChangeDraft={setReplyDraft}
              onAddPhotos={handleAddReplyPhotos}
              onAddFile={() => {
                void handleAddReplyFiles();
              }}
              onRemovePhoto={handleRemoveReplyPhoto}
              onRemoveFile={handleRemoveReplyFile}
              onSubmit={() => {
                void handleSubmitReply();
              }}
              onCancelReview={
                detailDock.mode === "awaiting_review"
                  ? () => {
                      void handleCancelDockReview();
                    }
                  : undefined
              }
              onApproveReview={
                detailDock.mode === "review_decision"
                  ? () => {
                      handleApproveDockReview();
                    }
                  : undefined
              }
              onRejectReview={
                detailDock.mode === "review_decision"
                  ? () => {
                      handleRejectDockReview();
                    }
                  : undefined
              }
              onArchive={
                detailDock.mode === "archive" ||
                (detailDock.mode === "report_reply" &&
                  output.actionItems.some((item) => item.actionId === "archive_task"))
                  ? () => {
                      setIsArchiveConfirmVisible(true);
                    }
                  : undefined
              }
              onReassign={
                detailDock.mode === "reassign"
                  ? () => {
                      handleActionPress("reassign_task");
                    }
                  : undefined
              }
              onPressTriageActions={
                showReportSpeedDial
                  ? () => {
                      toggleReportTriageDialExpanded();
                    }
                  : undefined
              }
              onDismissTriageDial={
                showReportSpeedDial
                  ? () => {
                      setReportTriageDialExpanded(false);
                    }
                  : undefined
              }
              isTriageDialOpen={showReportSpeedDial ? triageDialExpanded : false}
              showReportFab={showWorkerReportFab}
              completionPercentage={dockCompletionPercentage}
              savedCompletionPercentage={savedCompletionPercentage}
              onChangeCompletionPercentage={
                detailDock.mode === "progress" ? setDockCompletionPercentage : undefined
              }
            />
          ) : null}
      </View>
      </KeyboardAvoidingView>

    </SafeAreaView>
      {showReportSpeedDial ? (
        <ReportTriageSpeedDial
          variant={isPmReportTriage ? "pm_triage" : "worker_report"}
          dockHeight={REPORT_REPLY_DOCK_HEIGHT}
          onResolveWithComment={
            showWorkerReportFab ? handleWorkerResolveWithComment : undefined
          }
          onPmResolve={isPmReportTriage ? handlePmResolve : undefined}
          onChoose={(action) => {
            const parentNav = navigation.getParent?.() as
              | { getState?: () => unknown }
              | undefined;
            navigateReportTriageAction(parentNav?.getState?.() as any, action);
          }}
        />
      ) : null}
      <ArchiveConfirmSheet
        visible={isArchiveConfirmVisible}
        testIDPrefix="task-detail"
        isConfirming={isArchiving}
        onCancel={() => {
          if (!isArchiving) {
            setIsArchiveConfirmVisible(false);
          }
        }}
        onConfirm={handleConfirmArchive}
      />
    </>
  );
}
