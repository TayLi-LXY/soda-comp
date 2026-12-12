import type { Actions } from './actions';
import type { User } from '@/types/com.horsecoder.identity/sys/User';
import type { DialogueFile } from '@/types/com.horsecoder.platform.mall.dialogue/sys/DialogueFile';
import type { SchemaEntity } from '@/flows/com.horsecoder.platform.mall.dialogue/GetDialogueSchemaList/types/SchemaEntity';
import type { GroupMember, GroupMemberCandidate } from '@/mocks/groupMembers';
import type { ShareArtifact, ShareMessage } from '@/mocks/conversationShare';
import type {
  AssetVisibility,
  MarketplaceAsset,
  SchemaCandidate,
} from '@/mocks/assetMarketplace';

export type ThreePointComponentWrapperProps = {
  loggedinUser: User | undefined;
  conversationId: string | undefined;
  dialogueFileList: DialogueFile[];
  /** 当前会话消息，供成果拆解勾选 */
  messageList: unknown;
  dialogueDataSchemaList: SchemaEntity[];
  previewUrlOfSelectedSchema: string | undefined;
  onOpenSchemaEditor: () => void;
};

export type ThreePointComponentProps = {
  actions: Actions;
  loggedinUser: User | undefined;
  conversationId: string | undefined;
  dialogueFileList: DialogueFile[];
  dialogueDataSchemaList: SchemaEntity[];
  previewUrlOfSelectedSchema: string | undefined;
  onOpenSchemaEditor: () => void;
  displayedMembers: GroupMember[];
  memberFilterQuery: string;
  memberMatched: number;
  memberTotal: number;
  loading: boolean;
  addPanelOpen: boolean;
  candidates: GroupMemberCandidate[];
  candidateQuery: string;
  candidateSelectedIds: string[];
  candidateMatched: number;
  candidateTotal: number;
  candidatePoolExhausted: boolean;
  memberDetail: GroupMember | undefined;
  roleEditing: boolean;
  roleDraft: string;
  removeConfirming: boolean;
  projectRoleOptions: { label: string; value: string }[];
  /** 成果拆解 / 发布 */
  sharePanelOpen: boolean;
  shareHistoryOpen: boolean;
  shareTitle: string;
  shareVisibility: AssetVisibility;
  shareCandidateMessages: ShareMessage[];
  shareCandidateArtifacts: ShareArtifact[];
  shareCandidateSchemas: SchemaCandidate[];
  shareSelectedMessageIds: string[];
  shareSelectedArtifactIds: string[];
  shareSelectedSchemaIds: string[];
  publishSuccessAssets: MarketplaceAsset[];
  publishSuccessPath: string | undefined;
  publishedAssets: MarketplaceAsset[];
  onMemberFilterChange: (query: string) => void;
  onOpenMemberDetail: (memberId: string) => void;
  onCloseMemberDetail: () => void;
  onOpenAddPanel: () => void;
  onCloseAddPanel: () => void;
  onCandidateQueryChange: (query: string) => void;
  onToggleCandidateSelect: (candidateId: string) => void;
  onConfirmAdd: () => void;
  onStartRemoveMember: () => void;
  onCancelRemoveMember: () => void;
  onConfirmRemoveMember: () => void;
  onStartEditRole: () => void;
  onRoleDraftChange: (role: string) => void;
  onSaveRole: () => void;
  onOpenSharePanel: () => void;
  onCloseSharePanel: () => void;
  onOpenShareHistory: () => void;
  onCloseShareHistory: () => void;
  onShareTitleChange: (value: string) => void;
  onShareVisibilityChange: (value: AssetVisibility) => void;
  onToggleShareMessage: (messageId: string) => void;
  onToggleShareArtifact: (artifactId: string) => void;
  onToggleShareSchema: (schemaId: string) => void;
  onToggleShareAllMessages: () => void;
  onToggleShareAllArtifacts: () => void;
  onToggleShareAllSchemas: () => void;
  onConfirmShare: () => void;
};
