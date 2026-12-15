import type {
  NavigationScreenReadiness,
  ScreenContinuityContract,
} from "./navigationBridge";
import type {
  PrimitiveDensityMode,
  PrimitiveStructuralState,
  StatusSemanticToken,
} from "./primitives";
import type { Language } from "@/state/languageStore";
import type { Project, ProjectRole, ProjectStatus } from "@/types/buildtrack";
import type { ResponsibilityToken } from "@/utils/accountabilityEngine";
import type { TaskSuggestion } from "@/api/task-llm-service";

export interface PrimitiveReadyItemBase {
  id: string;
  density: PrimitiveDensityMode;
  structuralState: PrimitiveStructuralState;
}

export interface DashboardProjectSummaryItem extends PrimitiveReadyItemBase {
  id: string;
  projectId: string;
  title: string;
  subtitle?: string;
  statusToken: StatusSemanticToken;
  statusLabel: string;
  openTaskCount: number;
  overdueTaskCount: number;
}

export interface DashboardHighlightedTaskItem extends PrimitiveReadyItemBase {
  id: string;
  taskId: string;
  title: string;
  statusToken: StatusSemanticToken;
  statusLabel: string;
  responsibilityToken: ResponsibilityToken;
  priorityLabel: string;
  projectName: string;
  assigneeSummary: string;
}

export interface DashboardQuickActionItem extends PrimitiveReadyItemBase {
  id: string;
  actionId: string;
  label: string;
  icon?: string;
  isDisabled: boolean;
}

export interface DashboardActivityEvent {
  id: string;
  action: string;
  timestampLabel: string;
  actorLabel?: string;
  actorUserId?: string;
  /** red / green / yellow / blue */
  dotTone: "negative" | "positive" | "caution" | "info";
  photoUris?: string[];
  /** Snapshot on this event, 0–100. Shown after the date on every row. */
  completionPercentage?: number;
}

export interface DashboardActivityItem extends PrimitiveReadyItemBase {
  id: string;
  /** Live task row — not used for local-only drafts. */
  taskId?: string;
  /** Local AsyncStorage draft id. */
  localDraftId?: string;
  title: string;
  subtitle: string;
  timestampLabel: string;
  statusLabel: string;
  previewPhotoUri?: string;
  /** All photos for this event (create attachments or update uploads). */
  previewPhotoUris?: string[];
  /** Display name of the user who performed this activity event. */
  actorLabel?: string;
  /** Stable id for per-user avatar color when no photo is uploaded. */
  actorUserId?: string;
  /**
   * Recipe B: newest-first stack for the same task.
   * When present, Recent Activity card renders grouped truncated stack.
   */
  events?: DashboardActivityEvent[];
}

export interface DashboardSummaryPill {
  id: string;
  label: string;
  value: string;
}

export interface DashboardProjectSummaryCard {
  title: string;
  todayLabel: string;
  elapsedDayLabel: string;
  weatherIconLabel: string;
  weatherTemperatureLabel: string;
  criticalDates: Array<{
    id: string;
    taskId: string;
    dateLabel: string;
    title: string;
    subtitle: string;
    /** Primary task photo when available (visual-driven critical row). */
    imageUri?: string;
  }>;
}

export interface DashboardQueueDashboardCell {
  id: string;
  queue: "my_queue" | "team_queue";
  bucket: "new" | "wip" | "review";
  title: string;
  countLabel: string;
}

export interface DashboardQueueDashboardGroup {
  id: string;
  /** Localized display title (e.g. My Queue / 我的佇列). */
  title: string;
  cells: DashboardQueueDashboardCell[];
}

export interface DashboardQueueDashboard {
  groups: DashboardQueueDashboardGroup[];
}

export interface DashboardTaskShortcut {
  title: string;
  subtitle: string;
  countLabel: string;
}

export interface DashboardScalarMetrics {
  openTaskCount: number;
  overdueTaskCount: number;
  projectCount: number;
  hasSelectedProject: boolean;
  actionRequiredCount: number;
  inProgressSentCount: number;
  awaitingApprovalCount: number;
  actionRequiredOverdueCount: number;
  inProgressSentOverdueCount: number;
  awaitingApprovalOverdueCount: number;
  
  // Legacy 6 buckets support
  inboxNewCount: number;
  inboxNewOverdueCount: number;
  inboxWipCount: number;
  inboxWipOverdueCount: number;
  inboxReviewingCount: number;
  inboxReviewingOverdueCount: number;
  outboxNewCount: number;
  outboxNewOverdueCount: number;
  outboxWipCount: number;
  outboxWipOverdueCount: number;
  outboxReviewingCount: number;
  outboxReviewingOverdueCount: number;
}

export interface DashboardScreenViewAdapterOutput {
  screenId: "DashboardScreen";
  readiness: NavigationScreenReadiness;
  continuity: ScreenContinuityContract;
  activeProject: {
    id: string;
    title: string;
    subtitle?: string;
  } | null;
  projectSummaryCard?: DashboardProjectSummaryCard | null;
  queueDashboard?: DashboardQueueDashboard;
  summaryPills: DashboardSummaryPill[];
  draftItems: DashboardActivityItem[];
  activityItems: DashboardActivityItem[];
  taskShortcut: DashboardTaskShortcut | null;
  projectSummaryItems: DashboardProjectSummaryItem[];
  highlightedTaskItems: DashboardHighlightedTaskItem[];
  quickActionItems: DashboardQuickActionItem[];
  scalarMetrics: DashboardScalarMetrics;
}

export interface TasksFilterSummary {
  selectedProjectId: string | null;
  sectionFilterLabel: string;
  statusFilterLabel: string;
  sortLabel: string;
}

export type TasksQueueFilterValue = "all_queues" | "inbox" | "outbox" | "archived";

export type TasksStatusFilterValue = "any_status" | "new" | "doing" | "review" | "overdue";

export type TasksOverdueWindowValue = "show_all" | "three_active" | "one_week" | "one_month";

/** Tasks list order presets (Filters sheet). Default = newest created first. */
export type TasksSortOrderValue =
  | "newest_created"
  | "oldest_created"
  | "due_soonest"
  | "due_latest"
  | "recently_updated";

export interface TasksActiveFilterChipModel {
  id: "queue" | "status" | "overdueWindow" | "sortOrder";
  label: string;
}

export interface TasksFilterButtonModel {
  label: "Filters";
  isActive: boolean;
  activeCount: number;
}

export interface TasksFiltersSheetModel {
  isOpen: boolean;
  stagedQueue: TasksQueueFilterValue;
  stagedStatus: TasksStatusFilterValue;
  stagedOverdueWindow: TasksOverdueWindowValue;
  stagedSortOrder: TasksSortOrderValue;
}

export type TasksQueueId = "my_queue" | "team_queue";

export type TasksQueueBucketId = "new" | "wip" | "review" | "overdue";

export type TasksSortField = "created_at" | "due_date" | "modified_at";

export type TasksSortDirection = "asc" | "desc";

export interface TasksQueueBucket {
  id: string;
  title: string;
  taskCountLabel: string;
  bucket: TasksQueueBucketId;
  isOpen: boolean;
  rows: TasksScreenRowItem[];
}

export interface TasksQueuePanel {
  id: string;
  queue: TasksQueueId;
  /** Localized display title. */
  title: string;
  totalCountLabel: string;
  presentation: "primary" | "preview";
  isExpanded: boolean;
  buckets: TasksQueueBucket[];
}

export interface TasksDraftsSection {
  title: string;
  countLabel: string;
  isExpanded: boolean;
  rows: TasksScreenRowItem[];
}

export interface TasksFilterOptionModel<TValue extends string> {
  id: string;
  value: TValue;
  label: string;
  count: number;
  isSelected: boolean;
}

export interface TasksFilterControlModel<TValue extends string> {
  id: string;
  label: string;
  selectedValue: TValue;
  options: TasksFilterOptionModel<TValue>[];
}

export type TasksFilterOption = TasksFilterOptionModel<
  "all" | TasksQueueId | "new" | "wip" | "review" | "overdue"
>;

export type TasksFilterControl = TasksFilterControlModel<
  "all" | TasksQueueId | "new" | "wip" | "review" | "overdue"
>;

export const CRITICAL_THIS_WEEK_TAG = "critical_this_week";

export interface TasksScreenRowItem extends PrimitiveReadyItemBase {
  id: string;
  taskId: string;
  title: string;
  cardPresentation?: "default" | "thumbnail";
  statusToken: StatusSemanticToken;
  statusLabel: string;
  responsibilityToken: ResponsibilityToken;
  priorityLabel: string;
  dueDateLabel?: string;
  assigneeSummary: string;
  projectName: string;
  isOverdue: boolean;
  attachmentUris: string[];
  indentationLevel?: number;
  queue?: TasksQueueId;
  /** Localized queue display label. */
  queueLabel?: string;
  bucket?: TasksQueueBucketId;
  bucketLabel?: string;
  contextLabel?: string;
  latestUpdateAt?: string;
  latestUpdateLabel?: string;
  isExpanded?: boolean;
  supportingLine?: string;
  contextLine?: string;
  primaryPhotoUri?: string;
  photoCountLabel?: string;
  photoDisplayMode?: "standard" | "photo_centric";
  canShowTaskUpdateAction?: boolean;
  canShowArchiveAction?: boolean;
  onPress?: () => void;
}

export interface TasksScalarMetrics {
  totalVisibleTaskCount: number;
  overdueVisibleTaskCount: number;
  selectedProjectTaskCount: number;
  hasActiveFilters: boolean;
}

export interface TasksScreenViewAdapterOutput {
  screenId: "TasksScreen";
  readiness: NavigationScreenReadiness;
  continuity: ScreenContinuityContract;
  filterSummary: TasksFilterSummary;
  filterButton: TasksFilterButtonModel;
  filterSheet: TasksFiltersSheetModel;
  activeFilterChips: TasksActiveFilterChipModel[];
  resultSummaryLabel?: string;
  filterControls?: {
    mode: TasksFilterControlModel<"all" | "overdue">;
    queue: TasksFilterControlModel<TasksQueueId>;
    status: TasksFilterControlModel<"new" | "wip" | "review">;
  };
  isSearchMode: boolean;
  queuePanels: TasksQueuePanel[];
  draftsSection?: TasksDraftsSection | null;
  searchResults: TasksScreenRowItem[];
  expandedTaskIds: string[];
  taskRowItems: TasksScreenRowItem[];
  scalarMetrics: TasksScalarMetrics;
  listFetchFailed?: boolean;
}

export interface TaskDetailHeaderModel {
  taskId: string;
  title: string;
  statusLabel: string;
  projectName: string;
  assigneeSummary: string;
}

export interface TaskDetailHeroModel extends PrimitiveReadyItemBase {
  title: string;
  statusLabel: string;
  categoryLabel?: string;
  projectLabel: string;
  completionLabel: string;
  dueDateLabel?: string;
  nextStepLabel?: undefined;
  assignedByLabel?: string;
  assignedToLabel?: string;
  primaryOwnerLabel?: string;
  teamSummaryLabel?: string;
  isCritical?: boolean;
  criticalLabel?: string;
}

export interface TaskDetailDelegationSummaryModel extends PrimitiveReadyItemBase {
  assignedByLabel: string;
  assignedToLabel: string;
  primaryOwnerLabel?: string;
  teamSummaryLabel?: string;
}

export interface TaskDetailInfoCardRow {
  id: string;
  label: string;
  value: string;
}

export interface TaskDetailInfoCardModel extends PrimitiveReadyItemBase {
  /** Task name shown as the info card heading. */
  title?: string;
  descriptionLabel?: string;
  siteLocationLabel?: string;
  assignedByLabel?: string;
  assignedToLabel?: string;
  /** Filer of a report-up. When set, Team leads with Reported by instead of Assigned by. */
  reportedByLabel?: string;
  primaryOwnerLabel?: string;
  primaryAssigneeId?: string;
  /** Helper assignees excluding primary (live delegated_user_ids). */
  delegatedUserIds?: string[];
  /** Display names for delegates. */
  delegatedLabels?: string[];
  containerId?: string;
  subContainerId?: string;
  /** Display tags including critical_this_week when present. */
  tagLabels?: string[];
  statusLabel?: string;
  categoryLabel?: string;
  completionLabel?: string;
  dueDateLabel?: string;
  isCritical?: boolean;
  criticalLabel?: string;
  /** True when the signed-in user is in assignedTo / primary / delegates. */
  isAssignedToCurrentUser?: boolean;
  /** Creator edit control — rendered top-right on the hero card. */
  showEditAction?: boolean;
  editActionLabel?: string;
  /** Creator or PM reassign after decline — Team section + reassign dock. */
  showReassignAction?: boolean;
  reassignActionLabel?: string;
  detailRows: TaskDetailInfoCardRow[];
}

export interface TaskDetailEvidenceSummaryModel extends PrimitiveReadyItemBase {
  latestPhotoUrls: string[];
  totalPhotoCount: number;
  emptyLabel: string;
}

export interface TaskDetailActiveStageModel extends PrimitiveReadyItemBase {
  stageMode: "photo" | "no_photo" | "pdf_preview";
  title: string;
  summary: string;
  actorLabel: string;
  timestampLabel: string;
  photos: string[];
  activePhotoIndex?: number;
  documentName?: string;
  documentUri?: string;
}

export interface TaskDetailActivityThreadRow extends PrimitiveReadyItemBase {
  id: string;
  actorLabel: string;
  actorUserId?: string;
  eventLabel: string;
  timestampLabel: string;
  progressLabel: string;
  detailLabel?: string;
  photoUrls: string[];
  /** Files attached with this update. Tap opens the file. */
  files?: { name: string; uri: string }[];
  photoAspectRatio?: number;
  statusLabel?: string;
  subtaskBadgeLabel?: string;
  subtaskTitleLabel?: string;
}

export interface TaskDetailSubtaskSummaryModel extends PrimitiveReadyItemBase {
  title: string;
  totalCount: number;
}

export interface TaskDetailSectionRow {
  id: string;
  label: string;
  value: string;
  statusToken?: StatusSemanticToken;
}

export interface TaskDetailSectionModel extends PrimitiveReadyItemBase {
  id: string;
  title: string;
  rows: TaskDetailSectionRow[];
}

export interface TaskDetailActionItem extends PrimitiveReadyItemBase {
  id: string;
  actionId: string;
  label: string;
  icon?: string;
  isDisabled: boolean;
  isActive?: boolean;
}

export interface TaskDetailQuickActionRowModel extends PrimitiveReadyItemBase {
  actions: TaskDetailActionItem[];
}

export interface TaskDetailBannerModel extends PrimitiveReadyItemBase {
  id: string;
  type: 'submitted_for_review' | 'review_required' | 'approved' | 'declined' | 'rejected';
  title: string;
  subtitle?: string;
  iconName: string;
  colorScheme: 'amber' | 'green' | 'red';
}

export interface TaskDetailActivityModel extends PrimitiveReadyItemBase {
  id: string;
  userId: string;
  userName: string;
  activityType: string;
  timestamp: string;
  description: string;
  reason?: string;
  completionPercentage?: number;
  statusToken?: StatusSemanticToken;
  statusLabel?: string;
  photos: string[];
}

export interface TaskDetailAssigneeModel {
  id: string;
  name: string;
  phone?: string;
  isCurrentUser: boolean;
}

export interface TaskDetailScalarMetrics {
  attachmentCount: number;
  updateCount: number;
  childTaskCount: number;
  completionPercentage: number;
}

export interface TaskDetailFileModel {
  id: string;
  name: string;
  uri: string;
  /** Photos and PDFs open in a viewer. Other files open from the Files row. */
  kind: "image" | "pdf" | "file";
}

export interface TaskDetailScreenViewAdapterOutput {
  screenId: "TaskDetailScreen";
  readiness: NavigationScreenReadiness;
  continuity: ScreenContinuityContract;
  header: TaskDetailHeaderModel;
  taskHero: TaskDetailHeroModel;
  delegationSummary: TaskDetailDelegationSummaryModel;
  infoCard?: TaskDetailInfoCardModel;
  quickActions?: TaskDetailQuickActionRowModel;
  activeStage: TaskDetailActiveStageModel;
  evidenceSummary: TaskDetailEvidenceSummaryModel;
  activityThread: TaskDetailActivityThreadRow[];
  /** Task file cabinet. Not part of the timeline. */
  files: TaskDetailFileModel[];
  subtaskSummary: TaskDetailSubtaskSummaryModel;
  detailSections: TaskDetailSectionModel[];
  actionItems: TaskDetailActionItem[];
  scalarMetrics: TaskDetailScalarMetrics;
  banners: TaskDetailBannerModel[];
  activities: TaskDetailActivityModel[];
  assigners: TaskDetailAssigneeModel[];
  assignees: TaskDetailAssigneeModel[];
  childTasks: TasksScreenRowItem[];
  /** S-UX-01K2: creator + unlocked status may edit primary/delegates. */
  canEditDelegation: boolean;
  /** PM triage sheet context when status is reported. */
  reportTriage?: {
    defaultAssigneeId: string;
    title: string;
    availableUsers: Array<{
      id: string;
      name: string;
      email?: string;
      systemPermission?: string | null;
      role?: string | null;
    }>;
  };
  /**
   * Approach B dock on Task Detail (reported reply or live progress).
   * When set, root tab bar should hide — chrome lives on the screen.
   */
  detailDock?: {
    mode:
      | "report_reply"
      | "progress"
      | "awaiting_review"
      | "review_decision"
      | "archive"
      | "reassign";
    completionPercentage: number;
  };
}

export interface UpdateProgressPhotoModel extends PrimitiveReadyItemBase {
  id: string;
  uri: string;
  isUploaded: boolean;
  isFailed: boolean;
  isAnnotated?: boolean;
  errorMessage?: string;
  onRemove: () => void;
  onRetry?: () => void;
}

export interface UpdateProgressFormModel {
  description: string;
  completionPercentage: number;
  previousPercentage: number;
  isSubmitting: boolean;
  isValid: boolean;
  /** report_reply = hide % dialer; persist via assigner comment */
  mode: "progress" | "report_reply";
  screenTitle: string;
  submitLabel: string;
  descriptionLabel: string;
  descriptionPlaceholder: string;
}

export interface UpdateProgressScreenViewAdapterOutput {
  screenId: "UpdateProgressScreen";
  readiness: NavigationScreenReadiness;
  continuity: ScreenContinuityContract;
  form: UpdateProgressFormModel;
  photos: UpdateProgressPhotoModel[];
  scalarMetrics: {
    totalPhotos: number;
    failedPhotos: number;
  };
}

export interface SelectablePhotoModel extends PrimitiveReadyItemBase {
  id: string;
  uri: string;
  annotatedUri?: string;
  fileName: string;
  isAnnotated: boolean;
  caption?: string;
  mediaLibraryAssetId?: string;
  /** Fast Accept JPEG so Select Photos tiles paint without ph://. */
  previewUri?: string;
}

export type PhotoSelectionSaveIntent = "attach_task" | "project_unattached";

export interface MiniPickerTask {
  id: string;
  title: string;
}

export interface PhotoSelectionScreenViewAdapterOutput {
  screenId: "PhotoSelectionScreen";
  readiness: NavigationScreenReadiness;
  continuity: ScreenContinuityContract;
  photos: SelectablePhotoModel[];
  enlargedPhotoIndex: number | null;
  isUploading: boolean;
  isAnnotating: boolean;
  saveIntent: PhotoSelectionSaveIntent;
  selectedTaskId: string | null;
  tasksForPicker: MiniPickerTask[];
  isMiniPickerVisible: boolean;
}

export interface ProjectPickerListItem extends PrimitiveReadyItemBase {
  id: string;
  projectId: string;
  title: string;
  description: string;
  statusLabel: string;
  /** planning | active | completed | cancelled | overdue */
  statusKey: "planning" | "active" | "completed" | "cancelled" | "overdue";
  /** Share-of-project percent. 0 when nothing is assigned. 100 when the project is completed. */
  progressPercent: number;
  endDate: string | null;
  openTaskCount: number;
  overdueTaskCount: number;
  isSelected: boolean;
}

export interface ProjectPickerScreenViewAdapterOutput {
  screenId: "ProjectPickerScreen";
  readiness: NavigationScreenReadiness;
  continuity: ScreenContinuityContract;
  projectItems: ProjectPickerListItem[];
  selectedProjectId: string | null;
  isProjectSwitching: boolean;
  allowBack: boolean;
}

export interface LoginScreenValidationErrors {
  emailOrPhone?: string;
  password?: string;
}

export type LoginAccountLookupStatus =
  | "idle"
  | "invalid"
  | "checking"
  | "registered"
  | "unregistered"
  | "lookup_failed";

export type LoginPrimaryAction = "login" | "signup" | "disabled";

export interface LoginScreenViewAdapterOutput {
  screenId: "LoginScreen";
  emailOrPhone: string;
  password: string;
  isPasswordVisible: boolean;
  buildIdentifierLabel: string;
  /** Active Supabase project ref (hostname slug) for Metro→PROD headed asserts. */
  activeSupabaseProjectRef: string | null;
  validationErrors: LoginScreenValidationErrors;
  isLoading: boolean;
  /** Password stays locked until identifier is a registered account. */
  isPasswordEnabled: boolean;
  accountLookupStatus: LoginAccountLookupStatus;
  primaryAction: LoginPrimaryAction;
  primaryButtonLabel: string;
}

export type ReportsScreenReportType = "my_tasks" | "assigned_tasks";

export interface ReportsScreenReportTypeOption {
  id: string;
  value: ReportsScreenReportType;
  label: string;
  isSelected: boolean;
  isVisible: boolean;
}

export interface ReportsScreenDateRangeModel {
  from: Date;
  to: Date;
  fromLabel: string;
  toLabel: string;
  isShowingFromPicker: boolean;
  isShowingToPicker: boolean;
}

export interface ReportsStatisticCard extends PrimitiveReadyItemBase {
  label: string;
  value: number | string;
  icon: string;
  color: string;
  textColor: string;
}

export interface ReportsVisibleTaskRow extends PrimitiveReadyItemBase {
  taskId: string;
  title: string;
  statusLabel: string;
  dueDateLabel: string;
  completionLabel: string;
  statusTone: "neutral" | "info" | "success" | "danger";
}

export interface ReportsScreenViewAdapterOutput {
  screenId: "ReportsScreen";
  readiness: NavigationScreenReadiness;
  continuity: ScreenContinuityContract;
  currentReportType: ReportsScreenReportType;
  reportTypeOptions: ReportsScreenReportTypeOption[];
  dateRange: ReportsScreenDateRangeModel;
  statisticsCards: ReportsStatisticCard[];
  visibleTaskRows: ReportsVisibleTaskRow[];
  totalVisibleTaskCount: number;
  hiddenTaskCount: number;
}

export type AdminDashboardQuickActionId =
  | "projects"
  | "user_management"
  | "company_banner"
  | "company_plan"
  | "dev_admin";

export interface AdminDashboardAccessModel {
  isAllowed: boolean;
  deniedMessage: string | null;
}

export interface AdminDashboardCompanyScopeModel {
  companyId?: string;
  companyName?: string;
  subtitle?: string;
}

export interface AdminDashboardSecondaryStat {
  id: string;
  label: string;
  value: number | string;
}

export interface AdminDashboardStatCard extends PrimitiveReadyItemBase {
  statId: string;
  label: string;
  value: number | string;
  subtitle?: string;
  /**
   * When true, skip the large primary value (tiles/secondary stats carry the numbers).
   * Used for Team Members where PMs / Workers tiles are enough.
   */
  hidePrimaryValue?: boolean;
  /**
   * Extra metrics under the primary value.
   * Projects uses these as stage tiles (planning / active / completed / cancelled).
   */
  secondaryStats?: AdminDashboardSecondaryStat[];
  /**
   * How secondaryStats render. Default `row` is a compact peer strip;
   * `stage_tiles` is a wrap grid of stage counts (Admin Dashboard Projects).
   */
  secondaryLayout?: "row" | "stage_tiles";
  icon: string;
  color: string;
  iconColor: string;
  textColor: string;
  /** When set, tapping the section CTA navigates via pressQuickAction. */
  actionId?: AdminDashboardQuickActionId;
  /** Label for the section detail pressable (e.g. "Manage plan"). Required when actionId is set. */
  ctaLabel?: string;
}

export interface AdminDashboardQuickActionItem extends PrimitiveReadyItemBase {
  actionId: AdminDashboardQuickActionId;
  label: string;
  description: string;
  icon: string;
  color: string;
  iconColor: string;
  borderColor: string;
  isVisible: boolean;
}

export interface AdminDashboardBannerColorPreset {
  id: string;
  label: string;
  backgroundColor: string;
  textColor: string;
}

export interface AdminDashboardBannerSettingsModel {
  isModalVisible: boolean;
  text: string;
  backgroundColor: string;
  textColor: string;
  isVisible: boolean;
  imageUri: string;
  colorPresets: AdminDashboardBannerColorPreset[];
}

export interface AdminDashboardRefreshState {
  isRefreshing: boolean;
}

export interface AdminDashboardProfileMenuModel {
  isVisible: boolean;
  displayName: string;
  roleLabel: string;
  avatarInitial: string;
}

export interface AdminDashboardScreenViewAdapterOutput {
  screenId: "AdminDashboardScreen";
  readiness: NavigationScreenReadiness;
  continuity: ScreenContinuityContract;
  access: AdminDashboardAccessModel;
  companyScope: AdminDashboardCompanyScopeModel;
  topLevelStats: AdminDashboardStatCard[];
  quickActions: AdminDashboardQuickActionItem[];
  bannerSettings: AdminDashboardBannerSettingsModel;
  refreshState: AdminDashboardRefreshState;
  profileMenu: AdminDashboardProfileMenuModel;
}

export interface ProjectsScreenProjectItem extends PrimitiveReadyItemBase {
  id: string;
  projectId: string;
  title: string;
  description: string;
  statusValue: ProjectStatus;
  statusLabel: string;
  statusTone: "success" | "info" | "warning" | "neutral" | "danger";
  locationLabel: string;
  memberCountLabel: string;
  /** Per-project task total for list rows (Admin → Projects drill-in). */
  taskCountLabel?: string;
  clientName: string;
  startDateLabel: string;
  createdByLabel: string;
  leadPmName?: string;
  budgetLabel?: string;
  canEdit: boolean;
}

export interface ProjectsScreenFilterOption {
  id: string;
  value: ProjectStatus | "all";
  label: string;
  isSelected: boolean;
}

export interface ProjectsScreenEmptyStateModel {
  title: string;
  message: string;
  showCreateAction: boolean;
}

export interface ProjectsScreenHeaderActionsModel {
  showCreateAction: boolean;
  showUserManagementAction: boolean;
}

export interface ProjectsScreenViewAdapterOutput {
  screenId: "ProjectsScreen";
  readiness: NavigationScreenReadiness;
  continuity: ScreenContinuityContract;
  headerActions: ProjectsScreenHeaderActionsModel;
  searchQuery: string;
  statusFilter: ProjectStatus | "all";
  projectCountLabel: string;
  isRefreshing: boolean;
  isAdmin: boolean;
  projectItems: ProjectsScreenProjectItem[];
  filterOptions: ProjectsScreenFilterOption[];
  emptyState: ProjectsScreenEmptyStateModel;
  editingProject: Project | null;
  isEditModalVisible: boolean;
}

export interface ProjectDetailHeaderModel {
  projectId: string;
  title: string;
  description: string;
  statusValue: ProjectStatus;
  statusLabel: string;
}

export interface ProjectDetailLeadPmModel {
  userId: string;
  name: string;
  email?: string;
}

export interface ProjectDetailStatCard extends PrimitiveReadyItemBase {
  statId: string;
  label: string;
  value: number;
  iconName: string;
}

export interface ProjectDetailInfoRow {
  id: string;
  label: string;
  value: string;
  secondaryValue?: string;
}

export interface ProjectDetailMemberRow extends PrimitiveReadyItemBase {
  userId: string;
  name: string;
  projectRoleLabel: string;
  email?: string;
  isLeadPm: boolean;
  canRemove: boolean;
  /** CA can crown eligible CA|PM already on the job. */
  canSetAsProjectAdmin: boolean;
  /** CA can demote current PA to member (keeps on job). */
  canClearProjectAdmin: boolean;
}

export interface ProjectDetailEmptyStateModel {
  title: string;
  message: string;
  primaryActionLabel: string;
}

export interface ProjectDetailScreenViewAdapterOutput {
  screenId: "ProjectDetailScreen";
  readiness: NavigationScreenReadiness;
  continuity: ScreenContinuityContract;
  project: Project | null;
  header: ProjectDetailHeaderModel | null;
  leadPm: ProjectDetailLeadPmModel | null;
  statCards: ProjectDetailStatCard[];
  informationRows: ProjectDetailInfoRow[];
  memberRows: ProjectDetailMemberRow[];
  isRefreshing: boolean;
  canEdit: boolean;
  canManageMembers: boolean;
  editingProject: Project | null;
  isEditModalVisible: boolean;
  isAddMemberModalVisible: boolean;
  existingMemberIds: string[];
  emptyState: ProjectDetailEmptyStateModel | null;
}

export type UserManagementActiveModal =
  | "assign"
  | "project"
  | "success"
  | "removeConfirm"
  | "invite"
  | "inviteResult"
  | "approveConfirm"
  | "rejectConfirm"
  | null;

export interface UserManagementAccessModel {
  isAllowed: boolean;
  deniedMessage: string | null;
}

export interface UserManagementCompanyScopeModel {
  companyName?: string;
  subtitle?: string;
}

export interface UserManagementRefreshState {
  isRefreshing: boolean;
}

export interface UserManagementProfileMenuModel {
  isVisible: boolean;
  displayName: string;
  roleLabel: string;
  avatarInitial: string;
}

export interface UserManagementCardAction {
  id: string;
  label: string;
  testId: string;
  isDisabled?: boolean;
}

export interface UserManagementAssignmentRow extends PrimitiveReadyItemBase {
  id: string;
  projectId: string;
  projectName: string;
  projectRole: ProjectRole;
  projectRoleLabel: string;
  removeTestId: string;
  canRemove: boolean;
}

export interface UserManagementUserCard extends PrimitiveReadyItemBase {
  id: string;
  userId: string;
  name: string;
  email?: string;
  phone?: string;
  /** Staff page ACL: "CA" | "Member". */
  systemRoleLabel: string;
  /** @deprecated Prefer companySeatLabel; was free-text position. */
  positionLabel: string;
  /** Company seat for assignments line: "CA" | "PM" | "Worker". */
  companySeatLabel: string;
  /**
   * Deployable seat for non-CA members (invite + promote). Null for CA / pending.
   * Drives Worker↔PM chips when canChangeSeat.
   */
  deployableSeatType: "pm" | "worker" | null;
  /** CA may change Worker↔PM on active non-CA members. */
  canChangeSeat: boolean;
  isAdmin: boolean;
  isProtected: boolean;
  isPending: boolean;
  /** Soft-inactive seats are hidden from the default roster. */
  isActive: boolean;
  /** False for self, last protected admin, or already-inactive. */
  canDeactivate: boolean;
  pendingMessage: string | null;
  canCopyInviteLink: boolean;
  assignmentCountLabel: string | null;
  assignmentRows: UserManagementAssignmentRow[];
  primaryAction: UserManagementCardAction;
  secondaryAction: UserManagementCardAction | null;
}

export interface UserManagementSelectedUserSummary {
  userId: string;
  name: string;
  email?: string;
  roleLabel: string;
}

export interface UserManagementProjectOption extends PrimitiveReadyItemBase {
  id: string;
  projectId: string;
  projectName: string;
  isSelected: boolean;
}

export interface UserManagementProjectRoleOption extends PrimitiveReadyItemBase {
  id: string;
  role: ProjectRole;
  label: string;
  isSelected: boolean;
}

export interface UserManagementPendingRemovalModel {
  userId: string;
  projectId: string;
  userName: string;
  projectName: string;
}

export interface UserManagementEmptyStateModel {
  title: string;
  message: string;
  showInviteAction: boolean;
}

export interface UserManagementInviteFormModel {
  name: string;
  email: string;
  seatType: "pm" | "worker";
  isSubmitting: boolean;
  error: string | null;
  seatUsageLabel: string | null;
}

export interface UserManagementInviteResultModel {
  email: string;
  signInLink: string;
  seatType: "pm" | "worker";
}

export interface UserManagementScreenViewAdapterOutput {
  screenId: "UserManagementScreen";
  readiness: NavigationScreenReadiness;
  continuity: ScreenContinuityContract;
  access: UserManagementAccessModel;
  companyScope: UserManagementCompanyScopeModel;
  searchQuery: string;
  userCountLabel: string;
  userCards: UserManagementUserCard[];
  activeModal: UserManagementActiveModal;
  successMessage: string;
  pendingApprovalUser: UserManagementSelectedUserSummary | null;
  pendingRemoval: UserManagementPendingRemovalModel | null;
  inviteForm: UserManagementInviteFormModel;
  inviteResult: UserManagementInviteResultModel | null;
  copyingInviteUserId: string | null;
  refreshState: UserManagementRefreshState;
  profileMenu: UserManagementProfileMenuModel;
  selectedUserSummary: UserManagementSelectedUserSummary | null;
  selectedProjectId: string | null;
  selectedProjectName: string | null;
  availableProjects: UserManagementProjectOption[];
  emptyState: UserManagementEmptyStateModel;
}

export interface PendingUsersScreenCard extends PrimitiveReadyItemBase {
  id: string;
  userId: string;
  name: string;
  positionLabel: string;
  email?: string;
  phone: string;
  statusLabel: string;
  approveActionLabel: string;
  rejectActionLabel: string;
}

export interface PendingUsersRefreshState {
  isRefreshing: boolean;
}

export interface PendingUsersEmptyStateModel {
  title: string;
  message: string;
}

export interface PendingUsersScreenViewAdapterOutput {
  screenId: "PendingUsersScreen";
  readiness: NavigationScreenReadiness;
  continuity: ScreenContinuityContract;
  title: string;
  subtitle: string;
  pendingUserCards: PendingUsersScreenCard[];
  refreshState: PendingUsersRefreshState;
  emptyState: PendingUsersEmptyStateModel;
}

export interface PhotoViewerActivityMetadata {
  title: string;
  actorLabel: string;
  timestampLabel: string;
  description?: string;
  reasonLabel?: string;
  progressLabel?: string;
  statusLabel?: string;
}

export interface PhotoViewerActivityVisuals {
  iconName: string;
  accentColor: string;
  statusBadgeBackgroundColor: string;
}

export interface PhotoViewerScreenViewAdapterOutput {
  screenId: "PhotoViewerScreen";
  readiness: NavigationScreenReadiness;
  continuity: ScreenContinuityContract;
  currentIndex: number;
  photoCountLabel: string | null;
  activityMetadata: PhotoViewerActivityMetadata | null;
  activityVisuals: PhotoViewerActivityVisuals | null;
}

export type DeveloperSettingsActionColor =
  | "blue"
  | "orange"
  | "purple"
  | "red"
  | "green";

export type DeveloperSettingsActionId =
  | "open-task-detail-verification"
  | "open-capture-session-smoke"
  | "open-activity-photo-sync-lab"
  | "force-sync-all"
  | "clear-task-cache"
  | "clear-project-cache"
  | "clear-user-cache"
  | "view-storage-keys"
  | "initialize-sprint7-sandbox"
  | "test-file-upload"
  | "clear-all-local-data";

export type DeveloperSettingsScenarioPreset = "A" | "B" | "C";

export interface DeveloperSettingsAccessModel {
  isAuthenticated: boolean;
}

export interface DeveloperSettingsStatisticItem {
  id: string;
  label: string;
  count: number;
}

export interface DeveloperSettingsLoadingState {
  isClearing: boolean;
  isTestingUpload: boolean;
  isInitializingSprint7Sandbox: boolean;
}

export interface DeveloperSettingsActionItem extends PrimitiveReadyItemBase {
  actionId: DeveloperSettingsActionId;
  label: string;
  description: string;
  icon: string;
  color: DeveloperSettingsActionColor;
  isDisabled: boolean;
}

export interface DeveloperSettingsActionGroup {
  id: string;
  title: string;
  actions: DeveloperSettingsActionItem[];
  supplementaryLabel?: string;
}

export interface DeveloperSettingsScenarioPresetAction extends PrimitiveReadyItemBase {
  preset: DeveloperSettingsScenarioPreset;
  label: string;
  isDisabled: boolean;
  testID: string;
}

export interface DeveloperSettingsScreenViewAdapterOutput {
  screenId: "DeveloperSettingsScreen";
  readiness: NavigationScreenReadiness;
  continuity: ScreenContinuityContract;
  access: DeveloperSettingsAccessModel;
  title: string;
  warningTitle: string;
  warningMessage: string;
  statistics: DeveloperSettingsStatisticItem[];
  loadingState: DeveloperSettingsLoadingState;
  actionGroups: DeveloperSettingsActionGroup[];
  scenarioPresets: DeveloperSettingsScenarioPresetAction[];
  scenarioPresetHint: string | null;
  infoMessage: string;
  sandboxDialogs?: {
    confirmation?: Sprint7SandboxConfirmationDialog;
    info?: Sprint7SandboxInfoDialog;
  };
}

export type Sprint7SandboxActorChoice = "tristan" | "herman";
export type Sprint7SandboxCurrentActor = Sprint7SandboxActorChoice | "none";

export interface Sprint7SandboxConfirmationDialog {
  key: string;
  title: string;
  description: string;
  currentActor: Sprint7SandboxCurrentActor;
  choices: Sprint7SandboxConfirmChoice[];
}

export type Sprint7SandboxInfoVariant = "success" | "error";

export interface Sprint7SandboxInfoDialog {
  key: string;
  title: string;
  lines: string[];
  variant: Sprint7SandboxInfoVariant;
}

export type Sprint7SandboxConfirmChoice =
  | "initialize-tristan"
  | "initialize-herman"
  | "switch-tristan"
  | "switch-herman";

export type DevAdminToolActionId =
  | "generate-mock"
  | "cleanup-mock"
  | "reset-db"
  | "seed-db"
  | "run-tests"
  | "check-health";

export type DevAdminEnvironmentTone = "production" | "testing" | "custom";

export interface DevAdminAccessModel {
  isAllowed: boolean;
  deniedMessage: string | null;
  displayName: string | null;
  email: string | null;
  roleLabel: string | null;
}

export interface DevAdminActiveEnvironmentModel {
  name: string;
  badgeLabel: string;
  url: string;
  tone: DevAdminEnvironmentTone;
}

export interface DevAdminEnvironmentItem extends PrimitiveReadyItemBase {
  envName: string;
  label: string;
  url: string;
  isActive: boolean;
  isRemovable: boolean;
  tone: DevAdminEnvironmentTone;
}

export interface DevAdminEnvironmentSectionModel {
  title: string;
  addActionLabel: string;
  environments: DevAdminEnvironmentItem[];
}

export interface DevAdminAddEnvironmentFormModel {
  isVisible: boolean;
  name: string;
  url: string;
  anonKey: string;
  canSubmit: boolean;
}

export interface DevAdminToolActionItem extends PrimitiveReadyItemBase {
  actionId: DevAdminToolActionId;
  title: string;
  description: string;
  icon: string;
  color: string;
}

export interface DevAdminToolSectionModel {
  title: string;
  actions: DevAdminToolActionItem[];
}

export interface DevAdminLoadingStateModel {
  isBusy: boolean;
  loadingMessage: string;
}

export interface DevAdminScreenViewAdapterOutput {
  screenId: "DevAdminScreen";
  readiness: NavigationScreenReadiness;
  continuity: ScreenContinuityContract;
  access: DevAdminAccessModel;
  title: string;
  userInfoLabel: string;
  activeEnvironment: DevAdminActiveEnvironmentModel | null;
  environmentSection: DevAdminEnvironmentSectionModel;
  addEnvironmentForm: DevAdminAddEnvironmentFormModel;
  toolSection: DevAdminToolSectionModel;
  productionWarning: string | null;
  loadingState: DevAdminLoadingStateModel;
}

export interface CreateProjectAccessModel {
  isAllowed: boolean;
  deniedMessage: string | null;
}

export interface CreateProjectBannerModel {
  text: string;
  backgroundColor: string;
  textColor: string;
  imageUri?: string;
  imageStoragePath?: string;
}

export interface CreateProjectScreenViewAdapterOutput {
  screenId: "CreateProjectScreen";
  readiness: NavigationScreenReadiness;
  continuity: ScreenContinuityContract;
  access: CreateProjectAccessModel;
  isSubmitting: boolean;
  headerTitle: string;
  headerSubtitle: string | null;
  submitButtonText: string;
  canSubmit: boolean;
  companyBanner: CreateProjectBannerModel | null;
  /** Same-company roster for intentional create-time placement. */
  rosterCandidates: Array<{
    userId: string;
    name: string;
    subtitle: string;
    canBeProjectAdmin: boolean;
  }>;
}

export interface AddCommentPhotoAttachment extends PrimitiveReadyItemBase {
  id: string;
  uri: string;
  onRemove: () => void;
}

export interface AddCommentFormModel {
  description: string;
  isSubmitting: boolean;
  isValid: boolean;
}

export interface AddCommentScreenViewAdapterOutput {
  screenId: "AddCommentScreen";
  readiness: NavigationScreenReadiness;
  continuity: ScreenContinuityContract;
  commentForm: AddCommentFormModel;
  photoAttachments: AddCommentPhotoAttachment[];
}

export interface RejectTaskPhotoAttachment extends PrimitiveReadyItemBase {
  id: string;
  uri: string;
  onRemove: () => void;
}

export interface RejectTaskFormModel {
  reason: string;
  isSubmitting: boolean;
  isValid: boolean;
  isViewingSubTask: boolean;
}

export interface RejectTaskScreenViewAdapterOutput {
  screenId: "RejectTaskScreen";
  readiness: NavigationScreenReadiness;
  continuity: ScreenContinuityContract;
  rejectForm: RejectTaskFormModel;
  photoAttachments: RejectTaskPhotoAttachment[];
}

export interface ReassignTaskAssigneeItem extends PrimitiveReadyItemBase {
  id: string;
  userId: string;
  name: string;
  roleLabel: string;
  email?: string;
  isSelected: boolean;
  isFavorite: boolean;
}

export interface ReassignTaskScreenViewAdapterOutput {
  screenId: "ReassignTaskScreen";
  readiness: NavigationScreenReadiness;
  continuity: ScreenContinuityContract;
  searchQuery: string;
  selectedUserIds: string[];
  assigneeItems: ReassignTaskAssigneeItem[];
}

export interface ProfileScreenMenuItem extends PrimitiveReadyItemBase {
  id: string;
  actionId: string;
  title: string;
  icon: string;
  showChevron: boolean;
  colorTone: "default" | "danger";
  rightText?: string;
  badge?: number;
}

export interface ProfileScreenSectionModel {
  id: string;
  title: string;
  items: ProfileScreenMenuItem[];
}

export interface ProfileCardModel {
  userId?: string;
  initial: string;
  name: string;
  roleLabel: string;
  email: string;
  phone?: string;
}

export interface ProfileLanguageOptionModel {
  id: string;
  language: Language;
  title: string;
  subtitle: string;
  isSelected: boolean;
}

export interface ProfileLanguagePickerModel {
  visible: boolean;
  selectedLanguage: Language;
  options: ProfileLanguageOptionModel[];
}

export interface ProfilePasswordChangeModel {
  visible: boolean;
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
  isSubmitting: boolean;
  isValid: boolean;
}

export interface ProfileSystemStatusItem {
  id: string;
  label: string;
  value: string;
  indicatorColor: string;
  valueTone: "default" | "positive" | "negative" | "warning";
}

export type CompanyPlanOptionState =
  | "current"
  | "available"
  | "upgrade"
  | "downgrade_blocked";

export interface CompanyPlanLimitRow {
  id: string;
  label: string;
  value: string;
}

export interface CompanyPlanOptionModel {
  id: string;
  planPriceId: string;
  title: string;
  priceLabel: string;
  summary: string;
  state: CompanyPlanOptionState;
  actionLabel: string;
  disabled: boolean;
}

export interface CompanyPlanCurrentPlanModel {
  tierName: string;
  statusLabel: string;
  trialEndsLabel?: string;
  phaseLabel: string;
  limitRows: CompanyPlanLimitRow[];
}

export interface CompanyPlanAddonStepperModel {
  /** Extra worker seats beyond base plan (1 seat per add-on unit). */
  workerSeatQty: number;
  /** Extra PM seats beyond base plan. */
  pmSeatQty: number;
  workerUnitPrice: string;
  pmUnitPrice: string;
  /** Which row is mid-update (others stay enabled for readability). */
  busySeatType: "worker" | "pm" | null;
}

export type CompanyPlanStatusBannerTone = "success" | "error" | "info";

export interface CompanyPlanStatusBannerModel {
  id: string;
  tone: CompanyPlanStatusBannerTone;
  message: string;
}

export interface CompanyPlanScreenViewAdapterOutput {
  screenId: "CompanyPlanScreen";
  readiness: NavigationScreenReadiness;
  continuity: ScreenContinuityContract;
  currentPlan: CompanyPlanCurrentPlanModel | null;
  planOptions: CompanyPlanOptionModel[];
  addonSteppers: CompanyPlanAddonStepperModel | null;
  statusBanner: CompanyPlanStatusBannerModel | null;
  activeActionPlanId: string | null;
  isLoading: boolean;
  isRefreshing: boolean;
  isActionInFlight: boolean;
  supportEmail: string;
  offeredPlanNames: string;
  plansSectionSubtitle: string;
  displayCurrency: string;
}

export interface ProfileScreenViewAdapterOutput {
  screenId: "ProfileScreen";
  readiness: NavigationScreenReadiness;
  continuity: ScreenContinuityContract;
  profileCard: ProfileCardModel;
  sections: ProfileScreenSectionModel[];
  languagePicker: ProfileLanguagePickerModel;
  passwordChange: ProfilePasswordChangeModel;
  systemStatusItems: ProfileSystemStatusItem[];
}

export type CreateTaskIntentMode = "report_issue" | "my_task" | "full_task";

export interface CreateTaskFormModel {
  title: string;
  description: string;
  taskReference: string;
  billingStatus: string;
  priority: string;
  category: string;
  dueDate: Date;
  locationOnSite: string;
  assignedTo: string[];
  /** Single primary owner (text id matching live primary_assignee_id). */
  primaryAssigneeId: string;
  /** Optional area container id (text UUID from project_containers). */
  containerId: string;
  /** Optional sub-container id under containerId. */
  subContainerId: string;
  /** Custom tags only; critical_this_week is derived from isCriticalThisWeek. */
  customTags: string[];
  isCriticalThisWeek: boolean;
  projectId: string;
  attachments: any[]; // Or Attachment type
  intentMode?: CreateTaskIntentMode;
}

export interface CreateTaskContextModel {
  headerTitle: string;
  activeProjectId: string;
  activeProjectName?: string;
  assigneesLocked: boolean;
  requiresEditReason: boolean;
  /** True when editing a local-only saved draft (not a live task). */
  isLocalDraft: boolean;
  localDraftId?: string;
  draftBadgeLabel?: string;
  parentBanner: {
    label: string;
    title: string;
  } | null;
}

export interface CreateTaskAssignableUserModel {
  id: string;
  name: string;
  email?: string;
  position?: string;
  role?: string;
}

export interface CreateTaskScreenActivityModel {
  isSubmitting: boolean;
  isLoadingUsers: boolean;
  isUploading: boolean;
}

export interface CreateTaskLocationOptionModel {
  id: string;
  label: string;
  value: string;
  isAddNew?: boolean;
}

export interface CreateTaskScreenViewAdapterOutput {
  screenId: "CreateTaskScreen";
  readiness: NavigationScreenReadiness;
  continuity: ScreenContinuityContract;
  context: CreateTaskContextModel;
  activity: CreateTaskScreenActivityModel;
  formData: CreateTaskFormModel;
  errors: Record<string, string>;
  pickers: {
    showDatePicker: boolean;
    showUserPicker: boolean;
    showPriorityPicker: boolean;
    showCategoryPicker: boolean;
    showBillingStatusPicker: boolean;
    showProjectPicker: boolean;
  };
  assigneePicker: {
    availableUsers: CreateTaskAssignableUserModel[];
    userSearchQuery: string;
    filteredUsers: CreateTaskAssignableUserModel[];
    selectedUserIds: string[];
  };
  locationPicker: {
    projectId: string;
    options: CreateTaskLocationOptionModel[];
  };
  containerOrganization: {
    /** Progressive disclosure — false keeps Create form free of container chrome. */
    isVisible: boolean;
    isExpanded: boolean;
    catalogueAvailable: boolean;
    containers: Array<{ id: string; label: string; parentId?: string }>;
    selectedContainerId: string;
    selectedSubContainerId: string;
    draftLabel: string;
  };
  projects: {
    availableProjects: Project[];
  };
  modals: {
    showEditReasonModal: boolean;
    editReason: string;
  };
  intentSelector: {
    visible: boolean;
    activeMode: CreateTaskIntentMode;
    availableModes: Array<{ id: CreateTaskIntentMode; label: string }>;
  };
  aiAssistant: {
    textInput: string;
    showSuggestionPreview: boolean;
    acceptedFields: Set<string>;
    isProcessing: boolean;
    lastSuggestion: TaskSuggestion | null;
    error: string | null;
  };
  generateSuggestionFromText: () => Promise<void>;
  suggestTaskFromText: () => Promise<void>;
  clearSuggestion: () => void;
  clearDraftPayloads?: () => Promise<void>;
}
