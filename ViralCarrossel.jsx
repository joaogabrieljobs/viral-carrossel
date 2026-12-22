import { useCaptionDelivery } from './src/hooks/useCaptionDelivery.js';
import { ensurePresentationFonts } from './src/utils/presentation-font-manifest.js';
import { copyTextToClipboard } from './src/utils/export-package.js';
import { GenerationScopePicker } from './src/components/GenerationScopePicker.jsx';
import { joinSlideCaptions } from './src/utils/import-text.js';
import { applyVisualPresetToCard, clearOwnVisualsBeforePresetOnAll, editCardVisualBrand, preserveVisualPresetContent, projectBrandAfterStyle, projectKeepsBrandIdentity, applyBrandColorSourceToDoc } from './src/utils/visual-scope.js';
import { ProjectSaveStatus } from './src/components/ProjectSaveStatus.jsx';
import CardThumbnail from './src/components/card/CardThumbnail.jsx';
import FontSizeWheel from './src/components/card/FontSizeWheel.jsx';
import { textSizeTarget } from './src/utils/text-size-wheel.js';
import { cloudSyncFailureMessage, freePlanSaveFeedback, isModuleLoadError } from './src/utils/cloud-sync-feedback.js';
import { CanvasNavigator, MobileScrollRail, useCanvasZoom } from './src/components/CanvasNavigator.jsx';
import { ProjectContextBanner } from './src/components/ProjectContextBanner.jsx';
import { HistoryButtons } from './src/components/ui/HistoryButtons.jsx';
import { startAIJob, runAIJob, cancelAllAIGeneration, getAIGenerationCount, throwIfGenerationCancelled, isGenerationCancelled, AI_BUSY_MESSAGE, aiBusyResult } from './src/utils/generation-control.js';
import { buildRemixBlock, mergeRemixedSlides, validateRemixCardCount } from './src/utils/carousel-remix.js';
import { GenerationStatus } from './src/components/GenerationStatus.jsx';
import { buildEditorialStrategyBlock, buildContentObjectiveReminder, normalizeContentObjective, normalizeInstagramCaption } from './src/utils/editorial-strategy.js';
import {
  assertPresentationTextLimits,
  assertSocialRefinement,
  buildPresentationLimitsBlock,
  generateReviewedCarousel,
  ownScriptPresentationNotice,
  presentationTextLimitsFromSlides,
} from './src/utils/editorial-review.js';
import { buildFactualGroundingPrompt, auditDraftFactuality, materialGapNotice } from './src/utils/factual-grounding.js';
import { normalizePresentationBlocks, repairPresentationLayouts, auditRenderedPresentationLayout } from './src/utils/presentation-quality.js';
import { logoCornerRetryPatches } from './src/utils/free-logo-corner.js';
import { repairRenderedPresentation, overflowFallbackPatches, movedToNotesNotice, notesBackToSlidePatch, waitForRenderedSlides } from './src/utils/presentation-render-review.js';
import { presentationPhotoAspectRatio } from './src/utils/presentation-composition.js';
import { buildPerformanceGuidance, savePublicationResult, removePublicationResult } from './src/utils/publication-results.js';
import { PublicationResultsModal } from './src/components/panels/PublicationResultsModal.jsx';
import React, { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback, lazy, Suspense } from 'react';
import { flushSync } from 'react-dom';
import {
  Sparkles, Search, Download, Trash2, Copy,
  Plus, Palette, Layout, LayoutGrid, Crop, Wand2, Loader2, Save,
  Bookmark, Shuffle, Lock, Move, FlipHorizontal2, RotateCcw,
  Video, Film,
  TrendingUp, RefreshCw, X, Upload, Link as LinkIcon,
  FileText, AlignLeft, AlignCenter, AlignRight, AlignJustify,
  Type, Quote, BookOpen, Image as ImageIcon,
  ArrowUp, ArrowDown, Zap, Lightbulb, Highlighter,
  ChevronRight, ChevronLeft, ChevronDown, Check, Instagram, Settings, Maximize2, Minus,
  Home, Layers, SlidersHorizontal, User,
  Newspaper, Brain, HeartHandshake, GraduationCap, ScrollText, Megaphone,
  Target, Camera,
} from 'lucide-react';
import { extractDominantColor } from './src/utils/color-extraction.js';
import { extractJSON } from './src/utils/parsers.js';
import { saveHookToLibrary, getHooksForNiche, normalizeHookLibrary } from './src/utils/hooks-library.js';
import { SCHEMA_VERSION, migrateDoc } from './src/utils/schema-migration.js';
import { videoPut, videoGet, videoDelete, videoCleanupOrphans, videoStorageUsage, newVideoId, getVideoUrl, setVideoUrlMap, validateVideoFile, registerVideoGcProtection } from './src/utils/video-store.js';
import {
  guardarImagemDoSlide,
  applyPersistedImagePatches,
  applySlidePatchIfImageCurrent,
  imageBatchSkipReason,
  slideImageIdentity,
  imageGet,
  imageDelete,
  imageCleanupOrphans,
  imageStorageUsage,
  semImagensDeRuntime,
  semLogosDeRuntimeDasMarcas,
  idsDeImagemEmUso,
  dataUrlParaBlob,
  blobParaDataUrl,
} from './src/utils/image-store.js';
import { imageIdsProtectedFromCleanup, setLiveImageIds } from './src/utils/image-gc-protection.js';
import { isEmptyCreationProject } from './src/utils/creation-empty-project.js';
import { expandLibraryFromLocalCopy } from './src/utils/local-library-compact.js';
import { applyOtherTab, diffOtherTab, rebaseOtherTab } from './src/utils/library-tabs.js';
import { projectCacheFingerprint, projectContentSnapshot } from './src/utils/project-content-snapshot.js';
import { advanceReceiptAfterHydration } from './src/utils/cloud-receipts.js';
import {
  MAX_SLIDE_IMAGE_REFERENCES,
  normalizeSlideImageReferences,
  normalizeSlideReferenceMention,
  uniqueSlideReferenceMention,
  slideReferenceDescriptors,
  storeSlideImageReference,
  importSlideReference,
} from './src/utils/slide-reference.js';
import { makeTextOverlay, addOverlayToSlide, updateOverlayOnSlide, normalizeOverlays, MAX_CARD_OVERLAYS, duplicateOverlayPatch, parseOverlayMoveKey } from './src/utils/card-overlays.js';
import { layerActionForKey, layerAvailability, layerPatch, readLayerStack, toggleLockPatch, isElementLocked } from './src/utils/card-layers.js';
import CardContextMenu, { CARD_MENU_SHORTCUTS } from './src/components/ui/CardContextMenu.jsx';
import { elementAbovePhotoAt } from './src/components/card/PhotoFrameEditor.jsx';
import { ROTULOS_ELEMENTO } from './src/components/card/useElementDrag.js';
import { cardElementEditorTarget } from './src/utils/card-editor-target.js';
import { getAccountVaultImageIds, snapshotAccountVaultForOwners } from './src/utils/account-vault.js';
import { readDataOwner, sessionDataOwnerAliases } from './src/utils/account-data-owner.js';
import { USER_PROFILE_KEY } from './src/utils/user-profile.js';
import AutoFitText from './src/components/AutoFitText.jsx';
import WcagBadge from './src/components/WcagBadge.jsx';
import VisualStylePicker from './src/components/VisualStylePicker.jsx';
import BrandLogo from './src/components/BrandLogo.jsx';
import BootScreen from './src/components/BootScreen.jsx';
import { readDeletedProjectIds, rememberDeletedProjectIds } from './src/utils/project-deletions.js';
import AccountProfile from './src/components/AccountProfile.jsx';
import {
  fetchAccessSession,
  confirmCheckoutSession,
  openBillingPortal,
  logoutAccess,
} from './src/lib/billing.js';
import { VISUAL_PRESETS, SOCIAL_VISUAL_PRESET_CATALOG, applyVisualPreset, getSlideOverridesForPreset, PRESET_BRAND_SIGNATURE_KEYS } from './src/styles/visual-presets.jsx';
import { recommendedGenerationVisualPreset } from './src/utils/generation-visual-choice.js';
import { applySocialVisualComposition, isFlattenedSocialSlide, restoreSocialCompositionTypography, restyleSocialSlides, usesSocialLibrary } from './src/utils/social-visual-composition.js';
import { buildSocialSequencePrompt } from './src/utils/social-sequence.js';
import { ContentLabelLanguageContext, contentLabelLanguage } from './src/utils/content-label-language.js';
import { buildNarrativeModeSequence } from './src/utils/narrative-sequence.js';
import { socialFamilyFor } from './src/utils/social-families.js';
import { propagateBrandTypography } from './src/utils/brand-typography.js';
import { imageAspectRatioForSlide } from './shared/image-aspect.js';
import { normalizeVisualBible, visualBibleHasPerson, planPersonAnchor, pickPersonAnchorSlide } from './src/utils/visual-bible.js';
import { composeImageDirection, presentationStyleAttachments } from './src/utils/image-direction.js';
import { kitVisualColors } from './src/utils/visual-direction.js';
import { extractReferencePaletteFromSources, kitReferencePalette, referencePaletteKitField } from './src/utils/reference-palette.js';
import { analyzeReferenceVisuals, resolveReferenceVisualRecordForKit } from './src/utils/reference-visual-client.js';
import { referenceVisualRecordForKit, referenceVisualAnalysisForSavedPlan, normalizeReferenceVisualRecord, recordMatchesKit } from './src/utils/reference-visual-cache.js';
import { readsReferenceVisuals, referenceVisualApplication, savedReferenceVisualPlan } from './src/utils/reference-visual-scope.js';
import { presentationPlanEntryImageQuery } from './src/utils/presentation-plan.js';
import { normalizePresentationImageDensity } from './src/utils/presentation-image-density.js';
import { normalizeCarouselImageDensity } from './src/utils/carousel-image-density.js';
import {
  PRESENTATION_VISUAL_PRESETS,
  PRESENTATION_VISUAL_PRESET_CATALOG,
  DEFAULT_PRESENTATION_VISUAL_PRESET_ID,
  buildPresentationDesignSystemPromptBlock,
  getPresentationCompositionOverrides,
  resolvePresentationVisualPresetDefinition,
} from './src/styles/presentation-presets.jsx';
import {
  createCustomVisualPreset,
  sanitizeCustomVisualPresetBrand,
  CUSTOM_VISUAL_PRESETS_KEY,
  normalizeCustomVisualPresets,
  readCustomVisualPresets,
  writeCustomVisualPresets,
} from './src/utils/custom-visual-presets.js';
import { saveCustomVisualPresets } from './src/utils/account-preferences.js';
import { useScrollLock } from './src/hooks/useScrollLock.js';
import { isPitchPath, cleanPitchSlide, cleanPitchText } from './src/utils/pitch-content.js';
import { vcCustomTitleFace, hydrateBrandTextColors, effectiveTitleFontFamily } from './src/utils/brand-helpers.js';
import { SectionLabel as S } from './src/components/ui/SectionLabel.jsx';
import PromptDialog, { ConfirmDialog } from './src/components/PromptDialog.jsx';
import CaptionEditorDialog from './src/components/CaptionEditorDialog.jsx';
import { resolveSlideBrandBg } from './src/utils/brand-helpers.js';
import { STATUS_DEFS, STATUS_BY_ID, fmtDate, isDefault, repairedActiveDocId } from './src/utils/library-helpers.js';
import { normalizeLibraryEntry, normalizeLibraryFolders } from './src/utils/library-organizer.js';
import { clearReplacedSlideAssets, mergeConfirmedAssetIds, mergeHydratedBrandMedia, mergeHydratedProjectMedia } from './src/utils/cloud-media-merge.js';
// Persistência precisa estar disponível desde a abertura do editor. Chunks lazy
// podem desaparecer no próximo deploy enquanto esta aba continua com edições.
import * as projectCloudSync from './src/utils/projects-cloud-sync.js';
import * as librarySync from './src/utils/library-sync.js';
import * as projectOutbox from './src/utils/projects-outbox.js';
import { countSlidesWithOwnVisuals } from './src/utils/style-scope-memory.js';
import * as projectClient from './src/utils/projects-client.js';
import * as accountLibraryMeta from './src/utils/account-library-meta.js';

import { FORMATS } from './src/utils/formats.js';
import { usePhotoFraming } from './src/hooks/usePhotoFraming.js';
import { automaticPhotoFramingPatch } from './src/utils/photo-framing.js';
import { clampInsertIndex, insertSlideAt, moveSlideTo } from './src/utils/slide-order.js';
import { applyCardPhotoUrls, cardPhotoOverlays, cardPhotoRoom, cardPhotosToHydrate, makePhotoOverlay } from './src/utils/card-photos.js';
import { applyBrandEdit, applyBrandTypographyEdit, applyFormatEdit, applyPhotoSwapSlides, brandForFormatDisplay, duplicateSlideInDoc, slideForFormatDisplay, transformFormatVisuals } from './src/utils/format-view.js';
import { PALETTES, TITLE_FONTS, TEMPLATES } from './src/utils/design-data.js';
import { getServerStatus } from './src/utils/server-status.js';
import {
  AUTOFIT_MIN_SCALE,
  DARK_CREAM,
  FONT_PAIRINGS,
  applyCompositionToSlide,
  clampTitleWeight,
  getComposition,
  inferCompositionId,
  pairingMatchesBrand,
  suggestCreativePresetForVisual,
} from './src/utils/slide-design-system.js';
import {
  GEN_MODES,
  GEN_MODE_BY_ID,
  resolveGenMode,
  normalizeNarrativeModeId,
  buildBrandVoiceBlock,
  isPersoHybridDensity,
  buildBrandBlock,
  buildImgParamsBlockPT,
  buildImgParamsTagsEN,
  VC_ZWSP,
  normalizeMaterialField,
  isUrlOnlyNormalizedText,
  normalizedMaterialPieces,
  extractHttpUrlsFromMaterial,
  collectSourceHosts,
  restoreSourceHosts,
  FETCH_SOURCE_API,
  materialHasUserInput,
  buildMaterialBlock,
  buildMaterialPriorityBlock,
  CREATIVE_PRESETS,
  CREATIVE_PRESET_BY_ID,
  GENERATION_TOPIC_MAX_CHARS,
  generationTopicOverageMessage,
  SLIDE_TEXT_DENSITY_OPTIONS,
  SLIDE_TEXT_DENSITY_BY_ID,
  TEXT_DENSITY_TARGET_MULT,
  scaledCharBand,
  tendenciaStyleSandwichCharBands,
  scaledCeiling,
  MID_SUBTITLE_CHAR_BANDS,
  midSubtitleBandFor,
  buildSlideTextDensityOverrides,
  buildSlideTextDensityRefineHint,
  stripLeadingSlideCardLabel,
  isTendenciaCulturaPreset,
  buildTendenciaCulturaPackBlock,
  buildQuickTemplatePackBlock,
  buildTendenciaCulturaRefineSlideHint,
  coerceCultureTone,
  buildCarouselTextContext,
  buildGenerationJsonContract,
  buildGenerationIntroLine,
  buildGenerationLanguageLayer,
  buildGenerationLanguageGuard,
  buildContentLanguageRule,
  resolveRequestedContentLanguage,
  buildGenerationSlideLayoutRules,
  buildGenerationImageLayer,
  buildNarrativeModeReminder,
  buildRefineSingleSlideRules,
  buildCaptionOutlineInstructions,
  buildHookVariationRules,
  buildRefineVoiceRules,
  buildCaptionVoiceRules,
  buildResearchPromptBias,
  quickTemplateIdFromPreset,
  isQuickTemplatePreset,
  QUICK_TEMPLATE_CREATIVE_PRESET_ENTRIES,
  resolveMaterialPromptParts,
  presentationMaterialPartsFromSources,
} from './src/utils/generation-prompts.js';
import {
  isApresentacaoPreset,
  buildApresentacaoPackBlock,
  buildApresentacaoRefineHint,
  presentationAIOptions,
  buildPresentationSummaryRules,
  presentationDocPatch,
  APRESENTACAO_PRESET_ID,
  normalizePresentationPath,
  getPresentationPath,
  clampPresentationSlideCount,
  narrativeModeMaterialNotice,
  materialNoticeSourceText,
} from './src/utils/presentation.js';
import {
  applyBatchPhotosToSlides,
  summarizeBatchPhotoImport,
  validateImportedPhotoFile,
} from './src/utils/batch-photos.js';
import { mergeGeneratedSlidesWithConcurrentMedia } from './src/utils/generation-media-merge.js';
import { createLatestRequestGate, isSameOpenProject, resolveOpenDocTarget, summaryNotesPatchForSlide, teamPullDestination } from './src/utils/operation-target.js';
import { applyImportedTextToSlides } from './src/utils/import-text.js';
import { creationMaterialOverages, creationStateFromPendingCreation, creationStateFromPlanReview } from './src/utils/create-project-flow.js';
import { pendingCreationToResume } from './shared/agent-create-project.js';
import { applyPlanReview, remapPlanBlockFits } from './src/utils/plan-review.js';
import { planningBlockFits } from './src/utils/presentation-planning.js';
import { isNewVersionAvailable, newVersionDeclined, declineNewVersion, NEW_VERSION_PROMPT } from './src/utils/app-version.js';
import { planReviewRecord, normalizePlanReviewRecord, planReviewInvalidatedBy, planReviewProductKind, planReviewToResume, reviewedPlanSources, withPlanReviewDraft, withPlanReviewStatus } from './src/utils/plan-review-state.js';
import { CAROUSEL_PLAN_MIN_CARDS, buildApprovedCarouselPlanBlock, buildCarouselPlanPrompt, carouselPlanFactualSource, generateCarouselPlan } from './src/utils/carousel-plan.js';
import {
  DEFAULT_CAROUSEL_VISUAL_PRESET_ID,
  applyCarouselVisualPresetToDoc,
  applyPresentationVisualPresetToSlide,
  applyPresentationVisualPresetToDoc,
  applyPresentationVisualPresetToSlides,
  presentationStageAt,
} from './src/utils/presentation-state.js';
import { deckDesignFromBrand, freeBrandPatch, slideSkipsImageGeneration } from './src/utils/free-design.js';
import { isFreeSocialPreset, isFreeSocialSlide, socialFreeDeckViolations, socialFreePhotoPatch } from './src/utils/social-free-design.js';
import { socialFreeImageSlide } from './src/utils/social-free-prompt.js';
import { preserveSocialFreeRemix } from './src/utils/social-free-remix.js';
import { clearSocialFreeDocumentState } from './src/utils/social-free-state.js';
import { finishFreeDraft } from './src/utils/free-draft.js';
import { CHAT_VISUAL_KEYS, applyChatVisual, summarizeChatVisual } from './src/utils/slide-chat-visual.js';
import { BACKGROUND_COVERED_LINE, BACKGROUND_FAMILY_LINE, backgroundAreaReply, backgroundHiddenReason, backgroundHiddenReply } from './src/utils/chat-background.js';
import { SLIDE_CHAT_BATCH, SLIDE_CHAT_TURNS, applySlideChatEdits, buildSlideChatPrompt, parseSlideChatResponse, slideChatShortcuts, summarizeSlideChatChanges, slideChatServiceError } from './src/utils/slide-chat.js';
import { appendToPostCaption, buildSocialChatLimitsBlock, fitSocialChatSlide, socialChatBlocksAllowed, socialChatRecompose, socialChatVisualKeys } from './src/utils/slide-chat-social.js';
import { fitSlideToLimits, forceRecompose, recomposeAfterBlockChange } from './src/utils/slide-chat-layout.js';
import { ownScriptFromText } from './src/utils/own-script.js';
import { ownScriptCarouselNotice } from './src/utils/own-script-carousel.js';
import { ownScriptCapacityLimits } from './src/utils/own-script-capacity.js';
import { freeImageGenerationSlide, reconcileFreeImageFallback, reconcileFreeImageDocument } from './src/utils/free-image-fallback.js';
import { applyFreeSlideImageToStoredProject } from './src/utils/free-image-persistence.js';
import { DECK_ART_SCENE, applyDeckArt, composeDeckArtImageDirection, deckNeedsArt } from './src/utils/deck-art.js';
import {
  normalizeStyleKit,
  buildProjectContextBlock,
  buildStyleKitTextHint,
  resolveQuickGenerationRequest,
  buildGenerationTaskBlock,
} from './src/utils/style-kit.js';
import { buildProjectDesignInstructions, explicitBrandColorsFromKit, projectDesignBrandPatch, projectDesignWithReferencePalette, PROJECT_DESIGN_SCHEMA } from './src/utils/style-kit-design.js';
import { buildExplicitCardScriptPrompt, canAutoApplyExplicitCardScript, parseExplicitCardScript } from './src/utils/structured-card-script.js';
import { resolveImageReferences, migrateProjectReferences, splitAvailableKitReferences, missingKitReferencesMessage } from './src/utils/style-kit-storage.js';
import { imageAuditRegenerationPrompt, imageGenerationAccess, importedPhotoRegenerationPrompt, slideImageGenerationState, slidesPendingImageGeneration } from './src/utils/image-generation-readiness.js';
import { runImageAudit } from './src/utils/image-audit.js';
import { createImagePromptCutGate } from './src/utils/image-prompt-budget.js';
import { GLOBAL_STYLE } from './src/styles/global-style.js';
import { useExport, waitForExportReadiness } from './src/hooks/useExport.js';
import { useAccess } from './src/hooks/useAccess.js';
import {
  FREE_PROJECT_LIMIT, PLAN_REQUIRED_MESSAGES, setPaidFeatureGate, isPlanRequiredError,
  planFreePlanDraftRecovery, rememberUpgradeReturn, takeUpgradeReturn,
} from './src/utils/free-plan.js';
import { useLibrary } from './src/hooks/useLibrary.js';
import { applyTemplateToDoc } from './src/utils/published-template.js';
import { applyCustomVisualPresetTemplate, captureCustomPresetTemplate } from './src/utils/custom-preset-template.js';
import { recordTemplateUse } from './src/lib/templates-client.js';
import { useToasts } from './src/hooks/useToasts.js';
import { useAiSettings } from './src/hooks/useAiSettings.js';
import {
  SlideCard,
} from './src/components/card/SlideCard.jsx';
import {
  shouldShowOnboardingLanding,
  dismissOnboardingLanding,
  mkLibEntry,
} from './src/utils/landing-gate.js';
import {
  usePersistedState,
  useHistory,
} from './src/hooks/useHistory.js';
import {
  trackEvent,
  lsGet,
} from './src/utils/telemetry.js';
import {
  guessFontFileFormat,
  IMAGE_FOCAL_XY,
  IMAGE_MODE_PRESETS,
  activeImageModePresetId,
  activeImageFocalLayoutId,
  PHOTO_REGION_GRID,
  BG_PATTERN_OPTIONS,
  PRESENTATION_IMG_FILTER_PRESETS,
  unionDestaqueRangeIntoSpans,
  EDITOR_TABS,
  APP_MODE_RANK,
  visibleEditorTabs,
  SidebarContent,
} from './src/components/SidebarContent.jsx';
import {
  cultureDarkBackdropFromBrand,
  vcCustomBodyFace,
  effectiveBodyFontFamily,
  LAYOUT_POS_LAB_ROWS,
  LAYOUTS,
  DEFAULT_LAYOUT,
  PHOTO_REGION_IDS,
  normalizePhotoRegion,
  VC_PHOTO_ZONE_HIT_LAYER_STYLE,
  normalizeSlideImgMode,
  slideStoredPresentationCssFilter,
  cultureResolveSurface,
  VC_TEXT_ZONE_STYLE,
  canvasClassicTitlePaddingXPx,
  canvasClassicSubtitlePaddingXPx,
  canvasCultureSandwichPaddingXPx,
  canvasCultureSandwichBottomPaddingXPx,
  ClassicCanvasInner,
  ClassicLegadoInsetPhotoColumn,
  SlideCardInner,
  vcHandleBadgeBoxPositionStyle,
  vcHandleAvatarImgStyle,
} from './src/components/card/SlideCardInner.jsx';
import {
  PRESENTATION_IMG_ADJ_KEYS,
  DEFAULT_PRESENTATION_IMG_ADJUST,
  normalizePresentationImgAdjust,
  buildPresentationImageFilter,
  presentationAdjustIsNeutral,
  presentationImgAdjustEquivalent,
  FullscreenViewer,
} from './src/components/card/FullscreenViewer.jsx';
import {
  AccountHomeShell,
} from './src/components/AccountHomeShell.jsx';
import CreateProjectFlow from './src/components/CreateProjectFlow.jsx';
import GenerationPreview from './src/components/GenerationPreview.jsx';
import EditorialReviewNotice, { presentationInterruptionMessage } from './src/components/EditorialReviewNotice.jsx';
import {
  normalizeCardVisualStyle,
  CARD_VISUAL_STYLE_OPTIONS,
  QUICK_TEMPLATE_NARRATIVE_MODE,
  GenerateModal,
} from './src/components/panels/GenerateModal.jsx';
import {
  formatPresentationAdjDisp,
  FULLSCREEN_IMG_ADJ_ROWS,
  FullscreenImageAdjustBar,
} from './src/components/card/FullscreenImageAdjustBar.jsx';
import {
  NARRATIVE_MODE_REF_VOICE_PAIRING,
  ModePicker,
  ReferenceProfilesCuradoria,
  IMG_AXES,
  ImgParamsPanel,
} from './src/components/panels/generate-modal-parts.jsx';
import {
  PerSlideImageRefBlock,
} from './src/components/panels/PerSlideImageRefBlock.jsx';
import {
  ExportMoreFormats,
} from './src/components/panels/ExportMoreFormats.jsx';
import {
  HookVariationsModal,
} from './src/components/panels/HookVariationsModal.jsx';
import {
  PRESET_NICHES,
  ResearchPanel,
} from './src/components/panels/ResearchPanel.jsx';
import { SeriesPanel } from './src/components/panels/SeriesPanel.jsx';
import {
  vcIsCoarseTouchDevice,
  vcPhotoZoneTapSlopPx,
  pctBox,
  VC_ZONE_DRAG_MIME,
  CanvasZonesOverlay,
} from './src/components/card/CanvasZonesOverlay.jsx';
import {
  VcBgPatternLayer,
  listCultureParagraphWindows,
  pushTrimmedParagraphWindow,
  clipAccentIntervalsToWindow,
  CultureInlineRich,
  CultureRichParagraphs,
  OverflowScaler,
} from './src/components/card/render-primitives.jsx';
import {
  EditorFormatSelector,
  APP_MODES,
  ModeSwitcher,
  DRAWER_SNAPS,
  DRAWER_DEFAULT_SNAP,
  MobileDrawer,
  RefineBtn,
} from './src/components/ui/editor-chrome.jsx';
import {
  FONT_CAT_LABELS,
  FontPairingPicker,
  FontPicker,
} from './src/components/ui/font-pickers.jsx';
import {
  layoutMiniBars,
  LayoutMiniIcon,
  ImageFocalMiniIcon,
  PhotoRegionMiniIcon,
} from './src/components/ui/mini-icons.jsx';
import {
  Slider,
  Toggle,
  ColorRow,
  SavedIndicator,
  ToastStack,
} from './src/components/ui/primitives.jsx';
import {
  vcFixHtml2CanvasImages,
  vcPreferFileShareForDownloads,
  downloadBlob,
} from './src/utils/export-helpers.js';
import {
  SK,
  readInitialShellView,
  VC_QUOTA_SLIM_ALREADY_NOTIFIED,
  VC_QUOTA_HARD_ALREADY_NOTIFIED,
  lsSet,
  areAccountDataWritesLocked,
  lockAccountDataWrites,
  unlockAccountDataWrites,
  shouldShowQuotaNotice,
  quotaExceededMessage,
} from './src/utils/storage.js';
import {
  vcHexToRgb,
  vcNormalizeHex,
  vcRelLuminance01,
  cultureReadableInks,
  brandMatchesPalette,
  BODY_FONTS,
  vcBgPatternDivStyle,
  REFERENCE_PROFILES,
} from './src/utils/brand-visuals.js';
import {
  slideAutoAdjustPatch,
  DEFAULT_CANVAS_ZONES_COVER_FULLBLEED,
  slideHasPendingPhotoIntent,
  inferCanvasDefaults,
  applyFinalizeCanvasMarginsToSlides,
  autoAdjustSlides,
  canvasZonesFontScalePatch,
  sandwichPhotoZoneImgStyle,
  attachGenerationCanvasLayouts,
  enableCanvasLayoutSlides,
  disableCanvasLayoutSlides,
  removeCanvasLayoutSlides,
} from './src/utils/canvas-zones.js';
import { canvasLayoutEnabledToast } from './src/utils/canvas-layout-copy.js';
import {
  CARD_VISUAL_STYLE_IDS,
  BG_PATTERN_IDS,
  uid,
  typographyPatchFromBrand,
  mkSlide,
  DEFAULT_BRAND,
  defaultBrandHandleIsLeaked,
  repairDefaultBrandHandle,
  DEFAULT_DOC,
  STALE_MATERIAL_SOURCE_MARKERS,
  tokenLooksLikeStaleMaterialSource,
  scrubStaleMaterialSources,
  ensureDocShape,
} from './src/utils/doc-schema.js';
import { projectHasCarouselContent } from './src/utils/context-status.js';
import { importedPhotosWarning, regenerationDefaults, resolveGenerationLanguage, slidesContentSample } from './src/utils/regeneration-defaults.js';
import { docAfterReadyTemplate } from './src/utils/ready-template.js';
import {
  mergeUtf16AccentIntervals,
  normalizeDestaqueSpansForLen,
  markdownBoldAccentIntervalsUtf16,
  unifyAccentIntervalsUtf16,
  stripAdjacentMarkdownBoldFences,
  cultureAccentRenderablePieces,
  contiguousTextEditBounds,
  remapDestaqueSpansOnEdit,
} from './src/utils/text-spans.js';
import {
  VC_BG_SAVE_MAX_PX,
  VC_BG_SAVE_JPEG_Q,
  VC_BG_COMPRESS_MIN_CHARS,
  vcShrinkDataUrlForStorage,
  vcImageFileToStorageDataUrl,
  canvasToPngBlob,
} from './src/utils/image-storage.js';
import {
  DEFAULT_SLIDE_TEXT_INSET,
  CANVAS_ZONE_MIN,
  SANDWICH_PHOTO_ZONE_MIN_H_PCT,
  SANDWICH_PHOTO_ZONE_ABSOLUTE_MIN_H_PCT,
  SANDWICH_TEXT_ZONE_MIN_H_PCT,
  clampRect,
  DEFAULT_CANVAS_ZONES_CLASSIC,
  DEFAULT_CANVAS_ZONES_SANDWICH,
  DEFAULT_CANVAS_ZONES_STAT,
  CANVAS_AUTO_EDGE_PCT,
  CANVAS_AUTO_TEXT_INSET_MIN,
  tightenCanvasTextZoneRect,
  estimateWrappedLines,
  finalizeCanvasMarginsForAutoAdjust,
} from './src/utils/canvas-layout.js';
import {
  IS_LOCAL_DEV,
  USE_ANTHROPIC_PROXY,
  ANTHROPIC_URL,
  OPENAI_CHAT_URL,
  OPENAI_IMAGE_URL,
  OPENAI_IMAGE_EDITS_URL,
  COMPATIBLE_AI_URL,
  enhanceNetworkError,
  AI_SYSTEM_PT,
  setAIRuntimeSettings,
  getTextModel,
  getProviderKey,
  callAnthropic,
  callOpenAIChat,
  COMPATIBLE_DIRECT_URLS,
  callCompatibleChat,
  callAI,
  callAIwithSearch,
  GPT_IMAGE_ART_DIRECTION,
  dataUrlToBlob,
  blobFromSlideRef,
  buildGptImageFullPrompt,
  generateZaiImage,
  OPENAI_IMAGE_MODELS,
  getOpenAIImageOrder,
  generateDALLEEdits,
  generateDALLE,
  generateDALLEWithRetry,
} from './src/utils/ai-client.js';
import {
  buildBrandToneAnalysisPrompt,
  brandToneFromAnalysis,
  parseBrandToneAnalysisResponse,
  brandToneIsReady,
  generationToneOrDefault,
} from './src/utils/brand-tone.js';
import {
  resolveLogoDataUrl,
  applyGenerationLogoPolicy,
  storeSlideLogo,
  applyLogoAssetToSlides,
  clearLogoOffsetOnSlide,
  projectLogoFromStored,
  ownPhotoOverlay,
  logoDragPatch,
} from './src/utils/slide-logo.js';
import { appModeLabel } from './src/utils/ui-depth-labels.js';
import {
  accountMetadataContentKey, cloudSaveContinuation, combinedProjectSyncError, decideCloudAutoPush, decideProjectOpen,
  isProjectOutboxUnavailable, persistProjectsIndependently, putProjectDirectly,
} from './src/utils/project-sync-control.js';
import { buildUnsentProjectMarker, writeUnsentProjectMarker } from './src/utils/unsent-project-marker.js';
import CloudPhotoProgress from './src/components/CloudPhotoProgress.jsx';

// A rota por projeto só é ativada depois do banco, importação e API estarem
// prontos no mesmo deploy. O fluxo anterior permanece intacto sem a flag.
/* Quadro do celular: margens do card e reservas abaixo dele (ações do card e barra inferior fixa). */
const MOBILE_BOARD_SIDE = 12;
// Setas de passar card no celular (alvo de 44 px).
const MOBILE_ARROW_SIZE = 44;
const MOBILE_BOARD_TOP = 8;
const MOBILE_CARD_ACTIONS = 56;
const MOBILE_BOARD_BOTTOM = 84;
/* Controle profissional e Studio: a barra inferior ganha a linha de atalhos
   (Início · Marca · Visual · Layout) acima de Narrativa · Texto · Imagem. */
const MOBILE_NAV_SHORTCUT_TABS = ['home', 'brand', 'visual', 'layout'];
const MOBILE_NAV_MAIN_TABS = ['narrativa', 'texto', 'imagem'];
const MOBILE_NAV_SHORTCUTS_ROW = 60;
const LANDSCAPE_BOARD_PAD_Y = 12;
const LANDSCAPE_CARD_ACTIONS = 56;
const PROJECTS_V2 = import.meta.env.VITE_PROJECTS_V2 === 'true';

function accountBrandsContentSnapshot(brands) {
  return semLogosDeRuntimeDasMarcas(brands).map((brand) => {
    const next = { ...brand };
    if (next.logoAssetId) {
      delete next.logoImageId;
      if (typeof next.logo === 'string' && /^(blob:|data:image\/)/.test(next.logo)) delete next.logo;
    }
    if (next.styleKit) {
      next.styleKit = projectContentSnapshot([{ doc: { slides: [], styleKit: next.styleKit } }])[0].doc.styleKit;
    }
    return next;
  });
}

function accountMetaFingerprint(snapshot) {
  let userProfile = snapshot.userProfile;
  try {
    if (userProfile === undefined) userProfile = JSON.parse(localStorage.getItem(USER_PROFILE_KEY) || 'null');
  } catch { userProfile = null; }
  let onboardingDone = snapshot.onboardingDone;
  let modesIntroDone = snapshot.modesIntroDone;
  let hookLibrary = snapshot.hookLibrary;
  let customVisualPresets = snapshot.customVisualPresets;
  try {
    if (onboardingDone === undefined) onboardingDone = localStorage.getItem(SK.onboarding) || null;
    if (modesIntroDone === undefined) modesIntroDone = localStorage.getItem(SK.modesIntro) || null;
    if (hookLibrary === undefined) hookLibrary = JSON.parse(localStorage.getItem(SK.hookLibrary) || '[]');
    if (customVisualPresets === undefined) {
      customVisualPresets = JSON.parse(localStorage.getItem(CUSTOM_VISUAL_PRESETS_KEY) || '[]');
    }
  } catch { /* cache bloqueada: a revisão remota continua protegida */ }
  return accountMetadataContentKey({
    brands: accountBrandsContentSnapshot(snapshot.brandRoster || []),
    folders: snapshot.libraryFolders || [],
    activeBrandId: snapshot.activeBrandId || '',
    activeDocId: snapshot.activeDocId || '',
    userProfile: userProfile || null,
    onboardingDone: onboardingDone || null,
    modesIntroDone: modesIntroDone || null,
    hookLibrary: normalizeHookLibrary(hookLibrary),
    customVisualPresets: normalizeCustomVisualPresets(customVisualPresets),
  });
}

const OnboardingLandingProduct = lazy(() => import('./src/components/OnboardingLandingProduct.jsx'));
const Paywall = lazy(() => import('./src/components/Paywall.jsx'));
const LoginModal = lazy(() => import('./src/components/LoginModal.jsx'));
const ModesIntroModal = lazy(() => import('./src/components/ModesIntroModal.jsx'));
const OnboardingTour = lazy(() => import('./src/components/OnboardingTour.jsx'));
const HelpModal = lazy(() => import('./src/components/HelpModal.jsx'));
const BrandsModal = lazy(() => import('./src/components/BrandsModal.jsx'));
const DeletedProjectEditReview = lazy(() => import('./src/components/DeletedProjectEditReview.jsx'));
const LibraryModal = lazy(() => import('./src/components/LibraryModal.jsx'));
const ImageCropModal = lazy(() => import('./src/components/ImageCropModal.jsx'));
const PhotoPositionModal = lazy(() => import('./src/components/PhotoPositionModal.jsx'));
const KeysModal = lazy(() => import('./src/components/KeysModal.jsx'));
const TemplatesModal = lazy(() => import('./src/components/TemplatesModal.jsx'));
const TemplateGalleryModal = lazy(() => import('./src/components/TemplateGalleryModal.jsx'));


// ─── VIDEO URL MAP (módulo-level, sincronizado do App.videoUrls state) ───────












// ─── CONSTANTS ────────────────────────────────────────────────────────────────































































// ─── MODOS DE GERAÇÃO ─────────────────────────────────────────────────────────


const REFERENCE_PROFILE_BY_ID = Object.fromEntries(REFERENCE_PROFILES.map(p => [p.id, p]));









// ─── UTILS ────────────────────────────────────────────────────────────────────


























// extractJSON foi extraído para src/utils/parsers.js


/**
 * Safari iOS ignora `.click()` em `<input type="file" hidden>`. Mantém elemento ativo mas fora da vista.
 * @see https://bugs.webkit.org/show_bug.cgi?id=22261 (padrões semelhantes)
 */
const VC_TRIGGERABLE_FILE_INPUT_STYLE = {
  position: 'fixed',
  left: -9999,
  top: 0,
  width: '1px',
  height: '1px',
  margin: 0,
  padding: 0,
  opacity: 0.02,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  border: 'none',
  /** `none` quebra `.click()` sintético no Safari iOS em vários casos. */
  pointerEvents: 'auto',
  zIndex: 2,
};

/** Input dedicado à zona foto — WebKit iOS costuma bloquear menos sem `clipPath` agressivo. */
const VC_PHOTO_ZONE_FILE_INPUT_STYLE = {
  ...VC_TRIGGERABLE_FILE_INPUT_STYLE,
  clipPath: 'none',
  width: 4,
  height: 4,
  opacity: 0.05,
};



/** `id` do input global (sidebar / fallback). */
const VC_PHOTO_ZONE_FILE_INPUT_ID = 'vc-photo-zone-file';









































































function rectsEqual(a, b) {
  return a && b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}











/** Personalizado · densidades 1/1 ou 1/2: dois primeiros full-bleed, miolo tipo Cultura com sanduíche. */



































ClassicCanvasInner.displayName = 'ClassicCanvasInner';


ClassicLegadoInsetPhotoColumn.displayName = 'ClassicLegadoInsetPhotoColumn';

// AutoFitText foi extraído para src/components/AutoFitText.jsx



// ─── SLIDE CARD ───────────────────────────────────────────────────────────────





// ─── UI PRIMITIVES ────────────────────────────────────────────────────────────










/**
 * ModesIntroModal — onboarding dos 3 modos. Aparece na primeira visita
 * e pode ser reaberto via menu "?". Glass dark premium.
 */





// Color row
// Biblioteca de hooks foi extraída para src/utils/hooks-library.js

// WcagBadge foi extraído para src/components/WcagBadge.jsx









 // 55dvh





// ─── TOAST STACK ──────────────────────────────────────────────────────────────



// ─── PROMPT DIALOG (substitui window.prompt) ──────────────────────────────────

// ─── IMAGE CROP MODAL ─────────────────────────────────────────────────────────
/** Recorta a imagem de fundo no canvas; proporção 4:5 opcional (feed Instagram). */

// ─── REFINE BUTTON ────────────────────────────────────────────────────────────



// ─── KEYS MODAL ───────────────────────────────────────────────────────────────

// ─── GENERATE MODAL ───────────────────────────────────────────────────────────



// ─── RESEARCH PANEL ───────────────────────────────────────────────────────────



// ─── TEMPLATES MODAL ──────────────────────────────────────────────────────────

// ─── HOOK VARIATIONS MODAL ────────────────────────────────────────────────────



// ─── PER-SLIDE REF + EXTRA PROMPT (marca / produto) ───────────────────────────



// ─── SIDEBAR CONTENT ─────────────────────────────────────────────────────────








// ─── MAIN APP ─────────────────────────────────────────────────────────────────















/** Evita ecrã em branco quando `vc_library` ou import JSON tem doc incompleto (sem slides, etc.). */
// SCHEMA_VERSION + migrateDoc foram extraídos para src/utils/schema-migration.js


const readLocalRaw = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const parseLocalLibrary = (raw) => {
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? expandLibraryFromLocalCopy(list) : null;
  } catch { return null; }
};

export default function App() {
  // ── BIBLIOTECA + PERFIS DE MARCA (multi-doc) ────────────────────────────────
  // Schema novo (vc_library + vc_brands). Migra automaticamente do `vc_doc`
  // legado se existir e a biblioteca estiver vazia.
  const [libraryFolders, setLibraryFolders] = useState(() => (
    normalizeLibraryFolders(lsGet(SK.libraryFolders, []))
  ));
  const [library, setLibrary] = useState(() => {
    const folders = normalizeLibraryFolders(lsGet(SK.libraryFolders, []));
    const lib = lsGet(SK.library, null);
    if (Array.isArray(lib)) {
      return lib.map((e) => normalizeLibraryEntry({ ...e, doc: ensureDocShape(e.doc || {}) }, folders));
    }
    const legacy = lsGet(SK.legacyDoc, null);
    if (legacy && legacy.slides?.length) {
      // Migra o doc antigo pra primeira entrada da biblioteca
      return [mkLibEntry(ensureDocShape({ ...DEFAULT_DOC, ...legacy }), 'Carrossel')];
    }
    return [];
  });
  const [activeDocId, setActiveDocId] = useState(() => {
    const stored = lsGet(SK.activeDocId, null);
    if (stored) return stored;
    const lib = lsGet(SK.library, null);
    return Array.isArray(lib) && lib[0]?.id ? lib[0].id : null;
  });
  const [brandRoster, setBrandRoster] = useState(() => {
    const stored = lsGet(SK.brands, null);
    if (Array.isArray(stored) && stored.length) return repairDefaultBrandHandle(stored.map(hydrateBrandTextColors));
    return [hydrateBrandTextColors({ ...DEFAULT_BRAND })];
  });
  const [activeBrandId, setActiveBrandId] = useState(() => lsGet(SK.activeBrandId, 'default'));

  const libraryPersistRef = useRef(library);
  libraryPersistRef.current = library;
  const brandRosterPersistRef = useRef(brandRoster);
  brandRosterPersistRef.current = brandRoster;
  const libraryFoldersPersistRef = useRef(libraryFolders);
  libraryFoldersPersistRef.current = libraryFolders;
  // FE-60: última versão da lista que esta aba leu ou gravou no navegador.
  const tabLibraryBaseRef = useRef(null);
  if (!tabLibraryBaseRef.current) {
    tabLibraryBaseRef.current = { owner: readDataOwner(), raw: readLocalRaw(SK.library), list: library };
  }
  const tabListBasesRef = useRef(null);
  if (!tabListBasesRef.current) {
    tabListBasesRef.current = {
      [SK.libraryFolders]: { owner: readDataOwner(), raw: readLocalRaw(SK.libraryFolders), list: libraryFolders },
      [SK.brands]: { owner: readDataOwner(), raw: readLocalRaw(SK.brands), list: brandRoster },
    };
  }
  const saveLibraryRef = useRef(null);
  const saveTabListRef = useRef(null);
  /** Aponta para `flushPersistNow`, definido mais abaixo (precisa do `doc`). */
  const flushPersistRef = useRef(null);
  const accessSessionRef = useRef(null);
  // O documento de exemplo do primeiro render não pode ir para a nuvem antes
  // de conhecer a conta e restaurar a biblioteca que já pertence a ela.
  const [accountLibraryReady, setAccountLibraryReady] = useState(false);
  const [accountRestoreError, setAccountRestoreError] = useState('');
  const accountLibraryReadyRef = useRef(false);
  const markAccountLibraryReady = useCallback(() => {
    accountLibraryReadyRef.current = true;
    setAccountRestoreError('');
    setAccountLibraryReady(true);
  }, []);
  const [cloudSyncBusy, setCloudSyncBusy] = useState(false);
  const cloudSyncInFlightRef = useRef(false);
  const unsavedGuardRef = useRef(() => false);
  // Progresso de fotos é apenas de interface; nunca entra no documento/autosave.
  const [photoLoad, setPhotoLoad] = useState(null);
  const [openingDocId, setOpeningDocId] = useState(null);
  const photoHydrationFlightsRef = useRef(new Map());
  const hydrateProjectMediaRef = useRef(null);
  const adoptConfirmedAssetIdsRef = useRef(null);
  // Versões só vêm de uma leitura autenticada da conta. Uma versão ausente
  // significa criação (0) apenas depois dessa leitura ter sido confirmada.
  const v2ObservedOwnerRef = useRef(null);
  const v2VersionsRef = useRef(new Map());
  const v2BaselinesRef = useRef(new Map());
  const v2RecoveredProjectsRef = useRef(new Map());
  const v2OutboxUnavailableRef = useRef(false);
  const v2MetaRevisionRef = useRef(null);
  const v2MetaBaselineRef = useRef(null);
  // DB-04: o que esta aba recebeu da conta; base para resolver um 409 por campo.
  const v2MetaObservedRef = useRef(null);
  const v2RestoreGenerationRef = useRef(0);
  const v2UserProfileRef = useRef(null);
  const [profileRevision, setProfileRevision] = useState(0);
  const cloudAutoPushRef = useRef(null);
  const cloudAutoPushTimerRef = useRef(null);
  const cloudAutoPushLastKeyRef = useRef(null);
  const cloudAutoPushAfterFlightRef = useRef(false);
  const cloudAutoPushScheduleRef = useRef(null);
  const stopCloudAutoPush = useCallback(async () => {
    const pending = cloudAutoPushRef.current;
    if (!pending) return;
    pending.controller.abort();
    await pending.promise?.catch(() => {});
  }, []);
  const docAutosaveTimerRef = useRef(null);
  const libraryPersistTimerRef = useRef(null);
  // DB-05: junto de cada gravação do cache local vai, na mesma escrita
  // síncrona, o marcador dos projetos ainda não enviados (id, versão observada
  // e resumo do conteúdo). O boot seguinte os põe na fila durável antes de
  // trocar a lista pela da conta. Nada aqui depende de terminar antes do unload.
  const writeUnsentMarkerRef = useRef(null);
  writeUnsentMarkerRef.current = () => {
    const session = accessSessionRef.current;
    if (!PROJECTS_V2 || !session?.active || session.free) return;
    const owner = readDataOwner();
    // Antes de a conta ser observada nesta aba o marcador é o da sessão
    // anterior e pertence ao boot; não é regravado.
    if (!owner || v2ObservedOwnerRef.current !== owner || areAccountDataWritesLocked()) return;
    writeUnsentProjectMarker(buildUnsentProjectMarker({
      owner, library: libraryPersistRef.current, baselines: v2BaselinesRef.current,
      versions: v2VersionsRef.current, fingerprint: projectCacheFingerprint,
    }));
  };

  // Após sync/pull: o reload pode disparar pagehide que regrava a biblioteca
  // React (stale) por cima da nuvem. O lock impede isso; aqui libertamos no boot.
  useEffect(() => {
    try { unlockAccountDataWrites(); } catch { /* */ }
  }, []);

  /**
   * Evita perder fotos (base64) e as últimas edições ao puxar-para-atualizar no
   * telemóvel: a cadeia normal é doc → (400ms) → biblioteca → (100ms) →
   * localStorage, logo um flush que só copiasse a biblioteca perdia o que foi
   * escrito nos últimos 400 ms. `flushPersistNow` junta o doc em edição.
   */
  useEffect(() => {
    const flushLibrary = () => {
      // Logout/troca de conta: não repor biblioteca no pagehide.
      if (!accountLibraryReadyRef.current || areAccountDataWritesLocked()) return;
      if (flushPersistRef.current) {
        flushPersistRef.current();
        writeUnsentMarkerRef.current?.();
        return;
      }
      saveLibraryRef.current();
      saveTabListRef.current(SK.libraryFolders);
      saveTabListRef.current(SK.brands);
    };
    const onHidden = () => {
      if (document.visibilityState === 'hidden') flushLibrary();
    };
    // pagehide + beforeunload: Safari iOS por vezes não dispara visibilitychange
    // ao fechar o tab (auditoria FE-007).
    const warnIfUnsaved = (event) => {
      flushLibrary();
      if (!unsavedGuardRef.current()) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('pagehide', flushLibrary);
    window.addEventListener('beforeunload', warnIfUnsaved);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('pagehide', flushLibrary);
      window.removeEventListener('beforeunload', warnIfUnsaved);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, []);

  // Persiste os 3 stores (debounced — sincronização imediata acima nos eventos do sistema)
  // Auto-save da biblioteca + tracking do último save pro indicador no header
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [cloudUnsaved, setCloudUnsaved] = useState(false);
  const [cloudReceipts, setCloudReceipts] = useState({});
  const [autoSaveBusy, setAutoSaveBusy] = useState(false);
  const [remoteProjectNotice, setRemoteProjectNotice] = useState(null);
  const legacySyncWarningShownRef = useRef(false);
  const firstSaveRef = useRef(true);
  useEffect(() => {
    if (!accountLibraryReady) return undefined;
    const t = setTimeout(() => {
      if (!accountLibraryReadyRef.current || areAccountDataWritesLocked()) return;
      // A synchronous save may have already advanced this snapshot. Never
      // replay the library captured before generation or project creation.
      if (!saveLibraryRef.current()) return;
      writeUnsentMarkerRef.current?.();
      if (firstSaveRef.current) { firstSaveRef.current = false; return; }
      setLastSavedAt(Date.now());
    }, 100);
    libraryPersistTimerRef.current = t;
    return () => clearTimeout(t);
  }, [library, accountLibraryReady]);
  useEffect(() => { if (accountLibraryReady) saveTabListRef.current(SK.libraryFolders, libraryFolders); }, [libraryFolders, accountLibraryReady]);
  useEffect(() => { if (accountLibraryReady) lsSet(SK.activeDocId, activeDocId); }, [activeDocId, accountLibraryReady]);
  useEffect(() => { if (accountLibraryReady) saveTabListRef.current(SK.brands, brandRoster); }, [brandRoster, accountLibraryReady]);
  useEffect(() => { if (accountLibraryReady) lsSet(SK.activeBrandId, activeBrandId); }, [activeBrandId, accountLibraryReady]);

  // Guard de primeira visita: localStorage vazio → activeDocId nasce null porque a
  // biblioteca ainda não foi persistida. Sem isso, o efeito de save-back faz early-
  // return em `if (!activeDocId)` e as edições da primeira sessão são perdidas.
  useEffect(() => {
    if (!activeDocId && library[0]?.id) setActiveDocId(library[0].id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // MOO-26: id ativo fora da lista fazia `activeEntry` cair em library[0] só
  // na leitura. O editor mantinha o documento anterior, a barra lateral mostrava
  // outro projeto e o autosave não achava onde gravar. Depois do commit (as
  // trocas legítimas atualizam lista e id juntas), troca o id de verdade, o que
  // roda o reset do histórico e volta a casar o autosave.
  useEffect(() => {
    const repaired = repairedActiveDocId(activeDocId, library);
    if (repaired) setActiveDocId(repaired);
  }, [activeDocId, library]);

  // Doc ativo da biblioteca + ponteiro pro index dele (pra updates eficientes)
  const activeEntry = library.find(e => e.id === activeDocId) || library[0];
  const activeProjectRef = useRef(activeEntry?.id);
  activeProjectRef.current = activeEntry?.id;
  const initialDoc  = ensureDocShape(activeEntry?.doc || DEFAULT_DOC);

  // O perfil ativo acompanha a marca gravada no projeto antes de o histórico
  // carregar o novo doc. Evita que a identidade do projeto A seja sincronizada
  // por engano no perfil que estava ativo ao abrir o projeto B.
  useLayoutEffect(() => {
    const projectBrandId = activeEntry?.doc?.brand?.id;
    if (
      projectBrandId
      && projectBrandId !== activeBrandId
      && brandRoster.some((item) => item.id === projectBrandId)
    ) setActiveBrandId(projectBrandId);
    // A identidade deve ser sincronizada somente ao trocar de projeto. Incluir
    // activeBrandId aqui restaura por engano o ID antigo da biblioteca durante
    // os milissegundos entre aplicar uma marca e o autosave do documento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDocId]);

  const history = useHistory(initialDoc);
  // Carrega antes de pintar: não expõe o brief do projeto anterior por um frame.
  useLayoutEffect(() => {
    if (activeEntry?.doc) history.reset(ensureDocShape(activeEntry.doc));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDocId]);

  const doc = (history.state && typeof history.state === 'object') ? history.state : DEFAULT_DOC;
  const brand = doc.brand && typeof doc.brand === 'object' ? doc.brand : DEFAULT_BRAND;
  // Nunca deixar slides vazio: senão `slide` fica undefined e a árvore inteira rebenta (tela branca).
  const slides = (Array.isArray(doc.slides) && doc.slides.length > 0) ? doc.slides : [mkSlide(1, brand)];
  const slidesLiveRef = useRef(slides);
  slidesLiveRef.current = slides;
  // QA 24/11: rótulos fixos do desenho ("CENA", selo de arrastar) no idioma do conteúdo.
  const contentLabelLang = useMemo(() => contentLabelLanguage(slides), [slides]);
  const fmt = doc.fmt && FORMATS[doc.fmt] ? doc.fmt : 'carrossel';
  const caption = doc.captionScope === 'publication' ? String(doc.caption || '') : (String(doc.caption || '') || joinSlideCaptions(slides));
  const material  = doc.material  || { content:'', sources:'', context:'' };
  const imgParams = doc.imgParams || { fidelity:50, creativity:50, irreverence:50, objectivity:50 };
  const styleKit = useMemo(() => normalizeStyleKit(doc.styleKit), [doc.styleKit]);
  const mode      = doc.mode      || 'editorial';
  const creativePreset = doc.creativePreset ?? 'livre';
  const contentObjective = normalizeContentObjective(doc.contentObjective);
  const performanceSettings = { account: brand.handle || '', windowDays: 7, enabled: true, ...activeEntry?.performanceSettings };
  const slideTextDensityRaw = doc.slideTextDensity ?? '1_1';
  const slideTextDensity = SLIDE_TEXT_DENSITY_BY_ID[slideTextDensityRaw] ? slideTextDensityRaw : '1_1';
  const cardVisualStyle = normalizeCardVisualStyle(doc.cardVisualStyle);
  const quickCardCount = doc.quickCardCount === 'auto' ? 'auto' : (Number(doc.quickCardCount) || 'auto');
  const autoAdjustOnGenerate = doc.autoAdjustOnGenerate !== false;
  const activeProductKind = isApresentacaoPreset(creativePreset) || fmt === 'apresentacao'
    ? 'apresentacao'
    : 'carrossel';
  const presentationPath = normalizePresentationPath(doc.presentationPath);

  // Helpers que aceitam value OU função, mantendo a API "useState-like"
  const setSlides = useCallback(next => history.set((d) => ({
    ...d,
    slides: clearReplacedSlideAssets(d.slides, reconcileFreeImageFallback(d.slides, typeof next === 'function' ? next(d.slides) : next)),
  })), [history]);
  // Troca de foto pela lista de slides (IA, importação em lote): o recorte
  // manual da foto antiga sai também das outras proporções.
  const setSlidesPhotoSwap = useCallback(next => history.set((d) => applyPhotoSwapSlides(
    d, clearReplacedSlideAssets(d.slides, reconcileFreeImageFallback(d.slides, next(d.slides))),
  )), [history]);
  const setBrand = useCallback(
    (next) =>
      history.set((d) => {
        const cur = hydrateBrandTextColors(brandForFormatDisplay(
          d.brand && typeof d.brand === 'object' ? d.brand : { ...DEFAULT_BRAND },
          d.fmt, d.formatViews, d.creativePreset,
        ));
        const brandNextRaw =
          typeof next === 'function' ? next(cur) : { ...cur, ...next };
        const brandNext = hydrateBrandTextColors(brandNextRaw);
        if (cur.logoAssetId && brandNext.logoAssetId === cur.logoAssetId
          && (brandNext.logo !== cur.logo || brandNext.logoImageId !== cur.logoImageId)) {
          brandNext.logoAssetId = null;
        }
        return applyBrandEdit(d, brandNext);
      }),
    [history],
  );
  // Controles de tipografia da marca: marca e slides mudam na MESMA gravação
  // (um passo de desfazer). Só o campo alterado é propagado, e tamanhos em
  // proporção — ver `src/utils/brand-typography.js`.
  const setBrandTypography = useCallback(
    (next) =>
      history.set((d) => {
        const cur = hydrateBrandTextColors(brandForFormatDisplay(
          d.brand && typeof d.brand === 'object' ? d.brand : { ...DEFAULT_BRAND },
          d.fmt, d.formatViews, d.creativePreset,
        ));
        const brandNext = hydrateBrandTextColors(typeof next === 'function' ? next(cur) : { ...cur, ...next });
        return applyBrandTypographyEdit(applyBrandEdit(d, brandNext), cur, brandNext);
      }),
    [history],
  );
  // Importar em “Logo da marca” atualiza a identidade compartilhada também no
  // Studio. Ajustes de outros campos e logos específicas continuam no projeto.
  const saveBrandLogo = useCallback((patch) => {
    setBrand((current) => ({ ...current, ...patch }));
    setBrandRoster((current) => current.map((profile) => (
      profile.id === brand.id ? { ...profile, ...patch } : profile
    )));
  }, [setBrand, brand.id]);
  // Ajustes rápidos altera só o projeto. A marca salva continua disponível
  // para outros projetos e a troca inteira pode ser desfeita em um passo.
  const saveQuickProjectLogo = useCallback((patch) => {
    history.set((d) => {
      const asset = { logoImageId: patch.logoImageId, logoImage: patch.logo };
      const logoLayout = (slide) => ({
        ...clearLogoOffsetOnSlide(slide),
        logoHidden: false,
        logoPosition: patch.logoPosition,
        logoSize: patch.logoSize,
        logoOpacity: patch.logoOpacity,
      });
      const slides = applyLogoAssetToSlides(d.slides, asset).map((slide) => ({
        ...logoLayout(slide), logoImageAssetId: null,
      }));
      const formatViews = Object.fromEntries(Object.entries(d.formatViews || {}).map(([fmtKey, view]) => [fmtKey, {
        ...view,
        slides: Object.fromEntries(Object.entries(view.slides || {}).map(([id, slide]) => [id, logoLayout(slide)])),
      }]));
      return {
        ...d, slides, formatViews,
        styleKit: { ...normalizeStyleKit(d.styleKit), logo: projectLogoFromStored(asset), logoOnGenerate: true },
      };
    });
  }, [history]);
  const setFmt       = useCallback(next => history.set(d => {
    const raw = typeof next === 'function' ? next(d.fmt) : next;
    const nextFmt = FORMATS[raw] ? raw : 'carrossel';
    if (nextFmt === d.fmt) return d;
    return {
      ...d,
      fmt: nextFmt,
      productKind: nextFmt === 'apresentacao' ? 'apresentacao' : 'carrossel',
    };
  }), [history]);

  const setCaption   = useCallback(next => history.set(d => ({ ...d, captionScope:'publication', caption: typeof next==='function' ? next(d.caption) : next })), [history]);
  const setMaterial  = useCallback(next => history.set(d => ({
    ...d,
    material: typeof next==='function'
      ? next(d.material || { content:'', sources:'', context:'' })
      : next,
  })), [history]);
  const setImgParams = useCallback(next => history.set(d => ({
    ...d,
    imgParams: typeof next==='function'
      ? next(d.imgParams || { fidelity:50, creativity:50, irreverence:50, objectivity:50 })
      : next,
  })), [history]);
  const setStyleKit = useCallback(next => history.set((d) => {
    const previous = normalizeStyleKit(d.styleKit);
    const candidate = normalizeStyleKit(typeof next === 'function' ? next(previous) : next);
    const logo = candidate.logo?.assetId && candidate.logo.assetId === previous.logo?.assetId
      && (candidate.logo.imageId !== previous.logo.imageId
        || candidate.logo.dataUrl !== previous.logo.dataUrl)
      ? { ...candidate.logo, assetId: null }
      : candidate.logo;
    const refsBefore = new Map((previous.refImages || []).filter((ref) => ref?.assetId)
      .map((ref) => [ref.assetId, ref]));
    const refImages = (candidate.refImages || []).map((ref) => {
      const old = ref?.assetId && refsBefore.get(ref.assetId);
      return old && (ref.imageId !== old.imageId || ref.dataUrl !== old.dataUrl)
        ? { ...ref, assetId: null }
        : ref;
    });
    return { ...d, styleKit: { ...candidate, logo, refImages } };
  }), [history]);
  const setMode      = useCallback(next => history.set(d => ({
    ...d,
    mode: typeof next==='function' ? next(d.mode || 'editorial') : next,
  })), [history]);
  const setCreativePreset = useCallback(next => history.set(d => {
    const creativePreset = typeof next === 'function' ? next(d.creativePreset ?? 'livre') : next;
    if (isApresentacaoPreset(creativePreset)) {
      if (d.productKind === 'apresentacao' && isApresentacaoPreset(d.creativePreset)) {
        return { ...d, creativePreset };
      }
      return applyPresentationVisualPresetToDoc(
        d,
        DEFAULT_PRESENTATION_VISUAL_PRESET_ID,
        PRESENTATION_VISUAL_PRESETS,
        { initialize: true },
      );
    }
    // Sai do deck: volta ao feed 4:5 se ainda estava em 16:9.
    if (isApresentacaoPreset(d.creativePreset) && d.fmt === 'apresentacao') {
      return {
        ...applyCarouselVisualPresetToDoc(
          d,
          DEFAULT_CAROUSEL_VISUAL_PRESET_ID,
          VISUAL_PRESETS,
          { fmt: 'carrossel' },
        ),
        creativePreset,
      };
    }
    return { ...d, creativePreset };
  }), [history]);

  // ── PADRÃO VISUAL ────────────────────────────────────────────────────────
  // Trackeia qual dos 12 presets visuais o user escolheu (null = nenhum).
  // Persistido no doc — antes era useState local e o picker "esquecia" a
  // seleção em reload/troca de projeto, mesmo com as cores já aplicadas.
  const visualPreset = doc.visualPreset ?? null;
  const [customVisualPresets, setCustomVisualPresets] = useState(() => readCustomVisualPresets());
  const visualPresets = useMemo(
    () => [...SOCIAL_VISUAL_PRESET_CATALOG, ...PRESENTATION_VISUAL_PRESET_CATALOG, ...customVisualPresets],
    [customVisualPresets],
  );
  useEffect(() => {
    saveCustomVisualPresets(customVisualPresets);
    if (PROJECTS_V2) queueMicrotask(() => cloudAutoPushScheduleRef.current?.());
  }, [customVisualPresets]);
  const setVisualPreset = useCallback(next => history.set(d => ({
    ...d,
    visualPreset: typeof next === 'function' ? next(d.visualPreset ?? null) : next,
  })), [history]);
  const applyVisualStylePreset = useCallback((presetId, scope = 'all', index = 0) => {
    if (!presetId) return;
    const preset = resolvePresentationVisualPresetDefinition(presetId, visualPresets);
    if (!preset) return;
    const resolvedPresetId = preset.id;
    const isPresentationVisual = preset?.productKind === 'apresentacao';
    // Família da biblioteca v4 muda só a forma: pacote criativo e modo
    // narrativo do projeto continuam como estavam.
    const freeSocial = isFreeSocialPreset(preset);
    const fromPreset = preset?.socialFamily || freeSocial ? null : (preset?.creativePreset || suggestCreativePresetForVisual(resolvedPresetId));
    let replacedOwnVisuals = 0;
    let totalCards = 0;
    history.set((d) => {
      if (scope === 'card') return applyVisualPresetToCard(d, index, preset, visualPresets);
      totalCards = Array.isArray(d.slides) ? d.slides.length : 0;
      // Padrão salvo com o modelo do projeto: mesmo caminho do "Usar modelo"
      // da galeria (capa, conteúdo e fechamento). Padrão antigo segue abaixo.
      const viaTemplate = preset.isCustom ? applyCustomVisualPresetTemplate(d, preset) : null;
      if (viaTemplate) {
        replacedOwnVisuals = countSlidesWithOwnVisuals(d.slides);
        return viaTemplate;
      }
      if (!freeSocial) {
        replacedOwnVisuals = countSlidesWithOwnVisuals(d.slides);
        d = clearOwnVisualsBeforePresetOnAll(d, preset);
      }
      // "Cores da marca" (09/12, item 2): o estilo novo mantém destaque, fontes e logo do projeto.
      const keepIdentity = { keepBrandIdentity: projectKeepsBrandIdentity(d, preset) };
      if (isPresentationVisual) {
        const styledDeck = applyPresentationVisualPresetToDoc(d, resolvedPresetId, visualPresets, {
          initialize: d.productKind !== 'apresentacao' || !isApresentacaoPreset(d.creativePreset),
        });
        return preserveVisualPresetContent({ ...styledDeck, brand: projectBrandAfterStyle(styledDeck, d.brand, preset) }, d);
      }
      const toCarousel = d.productKind === 'apresentacao' || isApresentacaoPreset(d.creativePreset)
        ? applyCarouselVisualPresetToDoc(d, resolvedPresetId, visualPresets, { fmt: 'carrossel' }) : null;
      const next = toCarousel
        ? { ...toCarousel, brand: projectBrandAfterStyle(toCarousel, d.brand, preset) }
        : {
            ...d,
            visualPreset: resolvedPresetId,
            brand: applyVisualPreset(d.brand, resolvedPresetId, visualPresets, keepIdentity),
            // Projeto gerado é recomposto com o padrão novo; só o reset
            // deixava texto sem véu nem sombra sobre a foto.
            slides: restyleSocialSlides(Array.isArray(d.slides) ? d.slides : [], {
              preset,
              brand: applyVisualPreset(d.brand, resolvedPresetId, visualPresets, keepIdentity),
              formato: d.fmt && d.fmt !== 'apresentacao' ? d.fmt : 'carrossel',
              overrides: getSlideOverridesForPreset(resolvedPresetId, visualPresets),
              narrative: d.quickNarrativeMode || 'editorial',
              ...(freeSocial ? { deckDesign: d.socialDeckDesign, plan: d.socialPlan } : {}),
            }),
          };
      const styled = preserveVisualPresetContent(fromPreset ? { ...next, creativePreset: fromPreset } : next, d);
      return freeSocial ? styled : clearSocialFreeDocumentState(styled);
    });
    // O aviso leva o próprio Desfazer: no celular não há atalho de teclado e a
    // troca vale para o projeto inteiro por padrão.
    const allMessage = `Padrão aplicado a todos os ${totalCards > 1 ? `${totalCards} ` : ''}cards.${replacedOwnVisuals
      ? ` ${replacedOwnVisuals === 1 ? '1 tinha ajuste próprio, que foi substituído.' : `${replacedOwnVisuals} tinham ajustes próprios, que foram substituídos.`}` : ''}`;
    toast(scope === 'card' ? `Padrão aplicado ao card ${index + 1}.` : allMessage, 'success', 10000, {
      action: { label: 'Desfazer', onClick: () => history.undo() },
    });
    trackEvent('visual_preset_applied', { preset: resolvedPresetId, creativePreset: fromPreset || null });
  }, [history, visualPresets]);
  // "Cores da marca / Cores do estilo" no editor (defeitos 09/12, item 2).
  const savedBrandIdentity = brandRoster.find(item => item?.id && item.id === brand?.id) || null;
  const setBrandColorSource = useCallback((source) => {
    history.set(d => applyBrandColorSourceToDoc(d, source, {
      identity: brandRoster.find(item => item?.id && item.id === d.brand?.id) || null,
      preset: resolvePresentationVisualPresetDefinition(d.visualPreset, visualPresets),
    }));
  }, [history, brandRoster, visualPresets]);
  const setSlideTextDensity = useCallback(next => history.set(d => ({
    ...d,
    slideTextDensity: typeof next==='function' ? next(d.slideTextDensity ?? '1_1') : next,
  })), [history]);
  const setCardVisualStyle = useCallback(next => history.set(d => ({
    ...d,
    cardVisualStyle: typeof next === 'function'
      ? next(normalizeCardVisualStyle(d.cardVisualStyle))
      : normalizeCardVisualStyle(next),
  })), [history]);
  const setQuickCardCount = useCallback(next => history.set(d => ({
    ...d,
    quickCardCount: typeof next === 'function' ? next(d.quickCardCount ?? 'auto') : next,
  })), [history]);
  const setPresentationPath = useCallback(next => history.set(d => ({
    ...d,
    presentationPath: normalizePresentationPath(
      typeof next === 'function' ? next(d.presentationPath ?? 'auto') : next,
    ),
  })), [history]);

  const [libraryOpen, setLibraryOpen] = useState(false);  // declarado antes de useLibrary (usa setLibraryOpen)
  const { toasts, dismissToast, toast, setError } = useToasts();
  const {
    renameDoc, setDocStatus, setDocFolder, setDocPublicationDate,
    createFolder, renameFolder, deleteFolder,
    openDoc: openDocLocal, newDoc, duplicateDoc: duplicateDocRaw, newFromContext: newFromContextRaw,
    createSeriesDrafts: createSeriesDraftsRaw,
    deleteDoc: deleteDocLocal,
    exportDoc, exportAllDocs, handleImportFile: handleImportFileRaw,
    shellView, setShellView, importDocRef,
  } = useLibrary({
    library, setLibrary, libraryFolders, setLibraryFolders, activeDocId, setActiveDocId,
    history, slides, brand, brandRoster, setBrandRoster, activeBrandId, setActiveBrandId,
    setLibraryOpen, toast, setError, visualPresets,
  });
  // Plano grátis: até FREE_PROJECT_LIMIT projetos. O limite só barra CRIAR;
  // quem já tem mais (ex-assinante) continua abrindo e editando todos.
  const openUpgradeRef = useRef(null);
  const freeLimitBlocks = useCallback((adding = 1) => {
    if (!accessSessionRef.current?.free) return false;
    if ((libraryPersistRef.current || []).length + adding <= FREE_PROJECT_LIMIT) return false;
    openUpgradeRef.current?.('projects');
    return true;
  }, []);
  const duplicateDoc = useCallback((docId) => (freeLimitBlocks() ? undefined : duplicateDocRaw(docId)),
    [freeLimitBlocks, duplicateDocRaw]);
  const newFromContext = useCallback((docId, kind) => (freeLimitBlocks() ? undefined : newFromContextRaw(docId, kind)),
    [freeLimitBlocks, newFromContextRaw]);
  const createSeriesDrafts = useCallback((drafts = []) => (
    freeLimitBlocks(Array.isArray(drafts) ? drafts.length : 1) ? undefined : createSeriesDraftsRaw(drafts)
  ), [freeLimitBlocks, createSeriesDraftsRaw]);
  const handleImportFile = useCallback((event) => {
    if (freeLimitBlocks()) {
      if (event?.target) event.target.value = '';
      return undefined;
    }
    // GB-09: o arquivo pode trazer vários projetos; a quantidade só é
    // conhecida depois da leitura.
    return handleImportFileRaw(event, {
      canAdd: (count) => {
        if (!freeLimitBlocks(count)) return true;
        toast(`O arquivo tem ${count} projetos e passaria do limite de ${FREE_PROJECT_LIMIT} projetos do plano grátis. Nada foi importado.`, 'warning', 8000);
        return false;
      },
    });
  }, [freeLimitBlocks, handleImportFileRaw, toast]);
  const deleteDoc = useCallback(async (docId, { silent = false } = {}) => {
    // silent: limpeza que a pessoa não pediu (criação que falhou). Nenhum
    // aviso de exclusão aparece; se não der para excluir agora, o projeto fica.
    const say = silent ? () => {} : toast;
    // Conta grátis não tem biblioteca na nuvem: excluir é sempre local.
    if (!PROJECTS_V2 || accessSessionRef.current?.free) return deleteDocLocal(docId);
    if (!docId || !accountLibraryReadyRef.current || areAccountDataWritesLocked()) return false;
    const owner = readDataOwner();
    if (!owner || v2ObservedOwnerRef.current !== owner) {
      say('A biblioteca desta conta ainda não foi confirmada. Sincronize antes de excluir.', 'warning', 5500);
      return false;
    }
    try {
      const { queueProjectDelete, flushProjectOutbox, getPendingProjectOp } = projectOutbox;
      const projectName = libraryPersistRef.current.find((entry) => entry.id === docId)?.name || '';
      await queueProjectDelete(owner, docId, {
        baseVersion: v2VersionsRef.current.get(docId) ?? 0, projectName,
      });
      try {
        await flushProjectOutbox(owner, { reviewConflicts: true });
        const pending = await getPendingProjectOp(owner, docId);
        if (pending?.kind === 'review_delete') {
          say('Este projeto mudou em outro dispositivo. A exclusão não foi feita. Revise a versão atual e exclua novamente se desejar.', 'warning', 7000);
          return false;
        }
        if (pending) {
          say('Exclusão pendente. O projeto permanece visível até a conta confirmar.', 'warning', 5500);
          return false;
        }
        deleteDocLocal(docId);
        v2BaselinesRef.current.delete(docId);
        v2VersionsRef.current.delete(docId);
        if (!silent) say('Projeto excluído da sua conta.', 'success', 3500);
      } catch (error) {
        say(error?.status === 409
          ? 'Este projeto mudou na nuvem. Revise a versão atual antes de excluir novamente.'
          : 'Exclusão pendente. O projeto permanece visível até a conta confirmar.',
        'warning', 7000);
        return false;
      }
      return true;
    } catch (error) {
      say(error?.message || 'Não foi possível proteger esta exclusão. O projeto foi mantido.', 'warning', 6000);
      return false;
    }
  }, [deleteDocLocal, toast]);
  const openDocGateRef = useRef(null);
  if (!openDocGateRef.current) openDocGateRef.current = createLatestRequestGate();
  const openDoc = useCallback(async (docId) => {
    // Conta grátis: o projeto só existe neste navegador, não há versão remota a conferir.
    if (!PROJECTS_V2 || accessSessionRef.current?.free) return openDocLocal(docId);
    const owner = readDataOwner();
    const entry = libraryPersistRef.current.find((project) => project.id === docId);
    if (!entry) {
      toast('Este projeto não está mais na lista. Atualize a biblioteca e tente novamente.', 'warning', 5000);
      return false;
    }
    if (!owner || v2ObservedOwnerRef.current !== owner || !accountLibraryReadyRef.current) {
      toast('A biblioteca desta conta ainda não está pronta. Aguarde ou atualize a página.', 'warning', 5000);
      return false;
    }
    const baseline = v2BaselinesRef.current.get(docId);
    const editor = editorSyncStateRef.current;
    const entryFingerprint = projectCacheFingerprint(entry);
    const editorFingerprint = projectCacheFingerprint({ ...entry, doc: editor.doc });
    const openDecision = decideProjectOpen({
      isActive: editor.activeDocId === docId, baseline, entryFingerprint, editorFingerprint,
    });
    if (openDecision === 'keep_editor') {
      // O projeto já está no editor. Reabrir pela biblioteca não pode
      // descartar a edição nem exigir um salvamento que ainda não terminou.
      openDocGateRef.current.begin();
      setLibraryOpen(false);
      setShellView('project');
      return true;
    }
    if (openDecision === 'open_local') {
      // FE-18: a alteração local ainda não foi enviada. Abre a versão deste
      // navegador sem buscar a da conta, que apagaria a edição da tela.
      openDocLocal(docId);
      return true;
    }
    const openToken = openDocGateRef.current.begin();
    setOpeningDocId(docId);
    try {
      const { getProject } = projectClient;
      const openingAbort = new AbortController();
      const openingTimer = setTimeout(() => openingAbort.abort(), 15_000);
      let remote;
      try {
        remote = await getProject(docId, {
          expectedOwnerId: accessSessionRef.current?.customerId,
          signal: openingAbort.signal,
        });
      } finally {
        clearTimeout(openingTimer);
      }
      if (readDataOwner() !== owner || v2ObservedOwnerRef.current !== owner) return false;
      // FE-07: a resposta pode chegar depois de a pessoa abrir outro projeto.
      // Vale o projeto que está no editor agora; a abertura mais nova vence.
      const openTarget = resolveOpenDocTarget({
        docId,
        activeDocId: editorSyncStateRef.current.activeDocId,
        isLatest: openDocGateRef.current.isLatest(openToken),
      });
      if (openTarget === 'superseded') return false;
      const current = libraryPersistRef.current.find((project) => project.id === docId);
      const latestEditor = editorSyncStateRef.current;
      if (!current || (baseline && (baseline !== projectCacheFingerprint(current)
        || (latestEditor.activeDocId === docId
          && baseline !== projectCacheFingerprint({ ...current, doc: latestEditor.doc }))))) {
        if (latestEditor.activeDocId === docId) {
          setLibraryOpen(false);
          setShellView('project');
          return true;
        }
        if (!current) {
          toast('Este projeto não está mais na lista. Atualize a biblioteca e tente novamente.', 'warning', 5000);
          return false;
        }
        // FE-18: mudou neste navegador enquanto a conta respondia; vale a versão local.
        openDocLocal(docId);
        return true;
      }
      if (!remote) {
        if (v2VersionsRef.current.has(docId)) {
          toast('Este projeto foi excluído na nuvem. Sincronize para atualizar a lista.', 'warning', 5500);
          return false;
        }
        openDocLocal(docId); // criação local ainda não enviada
        return true;
      }
      // O GET confirma textos e versão. Fotos são carregadas em segundo plano;
      // esperar por 23 downloads fazia o clique parecer não funcionar.
      const cloudEntry = normalizeLibraryEntry({
        ...remote.entry, doc: ensureDocShape(remote.entry.doc || {}),
      }, libraryFoldersPersistRef.current);
      const readyEntry = mergeHydratedProjectMedia(cloudEntry, current);
      v2VersionsRef.current.set(docId, remote.version);
      v2BaselinesRef.current.set(docId, projectCacheFingerprint(readyEntry));
      setCloudReceipts(current => ({ ...current, [docId]:{ owner, at:Date.now(), fingerprint:projectCacheFingerprint(readyEntry) } }));
      if (openTarget === 'refresh-active') {
        // `openDocLocal` inclui um flush do doc em edição. Para o projeto que já
        // estava ativo, esse flush reporia a versão anterior sobre o GET novo.
        flushSync(() => {
          setLibrary((current) => current.map((item) => item.id === docId ? readyEntry : item));
          history.reset(readyEntry.doc);
        });
        setLibraryOpen(false);
        setShellView('project');
      } else {
        setLibrary((current) => current.map((item) => item.id === docId ? readyEntry : item));
        openDocLocal(docId);
      }
      void hydrateProjectMediaRef.current?.(owner, remote.entry, {
        localEntry: current, version: remote.version,
      }).catch(() => { /* textos já estão disponíveis no editor */ });
      return true;
    } catch (error) {
      toast(error?.name === 'AbortError'
        ? 'A abertura demorou demais. Verifique a conexão e tente abrir o projeto novamente.'
        : (error?.message || 'Não foi possível carregar este projeto. Tente novamente.'),
      'warning', 5500);
      return false;
    } finally {
      setOpeningDocId((current) => current === docId ? null : current);
    }
  }, [history.reset, openDocLocal, setShellView, toast]);
  const askPromptRef = useRef(null);
  // Configuração isolada: nenhum projeto/identidade é alterado ao navegar
  // pelas páginas. O destino só nasce na confirmação final de geração.
  const [creationSession, setCreationSession] = useState(null);
  const creationTargetRef = useRef(null);
  // Only a new presentation may promote a cancelled, validated batch into its
  // reserved destination. Existing projects and remixes remain preview-only.
  const creationValidatedDraftRef = useRef(null);
  const creationRequestRef = useRef(null);
  const [creationRequestVersion, setCreationRequestVersion] = useState(0);
  const creationGenerateRef = useRef(null);
  const openDocRef = useRef(null);
  openDocRef.current = openDoc;
  const createProjectByKind = useCallback((kind, projectName) => {
    if (!accountLibraryReadyRef.current || areAccountDataWritesLocked()) {
      toast('Aguarde seus projetos terminarem de carregar para criar um novo.', 'info', 4500);
      return false;
    }
    if (freeLimitBlocks()) return false;
    if (getAIGenerationCount() > 0) {
      toast('Conclua ou cancele a geração em andamento antes de criar outro projeto.', 'info', 4500);
      return false;
    }
    creationTargetRef.current = null;
    creationValidatedDraftRef.current = null;
    setCreationPreviewSlides([]);
    setCreationPreviewPlan(null);
    setCreationPreviewCompletedCount(0);
    setCreationPreviewTotalCount(0);
    setCreationPreviewPhase('draft');
    setLibraryOpen(false);
    setSetupOpen(false);
    setDrawerOpen(false);
    setModesIntroOpen(false);
    setTourOpen(false);
    setCreationSession({
      id: uid(), owner: readDataOwner(),
      productKind: kind === 'apresentacao' || kind === 'carrossel' ? kind : null,
      name: typeof projectName === 'string' ? projectName : '',
    });
    return true;
  }, [toast, freeLimitBlocks]);

  /** Selecciona marca para produção (Home) sem sobrescrever o projeto aberto. */
  const selectBrandForProduction = useCallback((brandId) => {
    if (!brandId || !brandRoster.some((b) => b.id === brandId)) return;
    setActiveBrandId(brandId);
  }, [brandRoster]);

  /** Actualiza o contexto default (brief/estilo) de um perfil de marca. */
  const saveBrandContext = useCallback((brandId, styleKit) => {
    setBrandRoster((prev) => prev.map((b) => (
      b.id === brandId
        ? { ...b, styleKit: {
          stylePrompt: String(styleKit?.stylePrompt || '').slice(0, 4000),
          contextMd: String(styleKit?.contextMd || '').slice(0, 48000),
          refImages: Array.isArray(styleKit?.refImages) ? styleKit.refImages : (b.styleKit?.refImages || []),
          logoOnGenerate: styleKit?.logoOnGenerate === false ? false : true,
          ...(styleKit?.logo ? { logo: styleKit.logo } : (b.styleKit?.logo ? { logo: b.styleKit.logo } : {})),
          ...(styleKit?.name ? { name: String(styleKit.name).slice(0, 60) } : {}),
        } }
        : b
    )));
  }, []);

  useEffect(() => {
    if (!activeEntry?.id) return;
    const currentName = String(activeEntry.name || '').trim();
    // On a project switch the entry changes before history is reset. Rename
    // from this entry's own document, never from the previous editor's format.
    const entryIsPresentation = isApresentacaoPreset(activeEntry.doc?.creativePreset)
      || activeEntry.doc?.fmt === 'apresentacao';
    if (entryIsPresentation && ['Novo carrossel', 'Nova comunicação'].includes(currentName)) {
      renameDoc(activeEntry.id, 'Nova apresentação');
    } else if (!entryIsPresentation && currentName === 'Nova apresentação') {
      renameDoc(activeEntry.id, 'Nova comunicação');
    }
  }, [activeEntry?.id, activeEntry?.name, activeEntry?.doc, renameDoc]);

  // ── PERFIS DE MARCA: handlers ───────────────────────────────────────────────
  const applyBrand = useCallback((brandId) => {
    const b = brandRoster.find(x => x.id === brandId);
    if (!b) return;
    setActiveBrandId(brandId);
    // Trocar o perfil é uma escolha da pessoa: a tipografia do novo perfil
    // chega aos slides, só nos campos que diferem e em proporção nos tamanhos.
    history.set(d => {
      const nextBrand = hydrateBrandTextColors({ ...b });
      return { ...d, brand: nextBrand, slides: propagateBrandTypography(d.slides, d.brand, nextBrand) };
    });
  }, [brandRoster, history]);
  const upsertBrand = useCallback((brandObj) => {
    const norm = hydrateBrandTextColors(brandObj);
    setBrandRoster((prev) => {
      const exists = prev.find((b) => b.id === norm.id);
      if (exists) return prev.map((b) => (b.id === norm.id ? norm : b));
      return [...prev, norm];
    });
  }, []);
  const deleteBrand = useCallback((brandId) => {
    const brand = brandRoster.find(b => b.id === brandId);
    const name = brand?.name || 'esta marca';
    if (!window.confirm(`Apagar a marca "${name}"?\n\nProjetos que usam essa marca vão voltar pra padrão.`)) return;
    setBrandRoster(prev => {
      const next = prev.filter(b => b.id !== brandId);
      if (!next.length) return [hydrateBrandTextColors({ ...DEFAULT_BRAND })];
      return next;
    });
    const fallbackBrand = hydrateBrandTextColors({ ...DEFAULT_BRAND });
    setLibrary((current) => current.map((entry) => (
      entry?.doc?.brand?.id === brandId
        ? { ...entry, doc: { ...entry.doc, brand: { ...fallbackBrand } } }
        : entry
    )));
    if (doc.brand?.id === brandId) {
      history.set((current) => ({ ...current, brand: { ...fallbackBrand } }));
    }
    if (brandId === activeBrandId) setActiveBrandId('default');
  }, [activeBrandId, brandRoster, doc.brand?.id, history, setLibrary]);
  // Salva o brand do doc atual como um perfil novo na "estante"
  const saveCurrentBrandAsProfile = useCallback((name) => {
    const kit = doc.styleKit && typeof doc.styleKit === 'object' ? doc.styleKit : null;
    const newBrand = {
      ...doc.brand,
      id: uid(),
      name: name || `Perfil ${brandRoster.length + 1}`,
      // Contexto do projeto actual vira o default da marca (herdado em projetos novos).
      ...(kit ? { styleKit: {
        stylePrompt: String(kit.stylePrompt || ''),
        contextMd: String(kit.contextMd || ''),
        refImages: Array.isArray(kit.refImages) ? kit.refImages : [],
        logoOnGenerate: kit.logoOnGenerate !== false,
        ...(kit.logo ? { logo: kit.logo } : {}),
        ...(kit.name ? { name: kit.name } : {}),
      } } : {}),
    };
    upsertBrand(newBrand);
    // O perfil selecionado e o perfil gravado no projeto precisam mudar na
    // mesma ação. Caso contrário, o sincronizador por projeto restaura o ID
    // antigo no render seguinte.
    history.set((current) => {
      const nextBrand = hydrateBrandTextColors(newBrand);
      return { ...current, brand: nextBrand, slides: propagateBrandTypography(current.slides, current.brand, nextBrand) };
    });
    setActiveBrandId(newBrand.id);
    return newBrand;
  }, [doc.brand, doc.styleKit, brandRoster.length, history, upsertBrand]);

  const editorSyncStateRef = useRef({ doc, activeDocId, activeBrandId });
  editorSyncStateRef.current = { doc, activeDocId, activeBrandId };

  const acknowledgeCloudSave = useCallback((snapshot) => {
    const entry = snapshot?.library?.find(item => item.id === snapshot.activeDocId);
    if (!entry) return;
    const owner = readDataOwner();
    const at = Date.now();
    setCloudReceipts(current => ({ ...current, ...Object.fromEntries(snapshot.library.map(item => [item.id, { owner, at, fingerprint:projectCacheFingerprint(item) }])) }));
    setCloudUnsaved(false);
  }, []);

  const cloudAutoPushSnapshot = useCallback(() => {
    const owner = readDataOwner();
    if (!PROJECTS_V2 || !owner || v2ObservedOwnerRef.current !== owner) {
      return { key: '', dirty: false };
    }
    const editor = editorSyncStateRef.current;
    const projects = (libraryPersistRef.current || []).map((entry) => {
      const current = entry.id === editor.activeDocId ? { ...entry, doc: editor.doc } : entry;
      return [entry.id, projectCacheFingerprint(current)];
    });
    const meta = accountMetaFingerprint({
      brandRoster: brandRosterPersistRef.current,
      libraryFolders: libraryFoldersPersistRef.current,
      activeBrandId: editor.activeBrandId,
      activeDocId: editor.activeDocId,
      userProfile: v2UserProfileRef.current,
    });
    return {
      key: JSON.stringify([owner, projects, meta]),
      dirty: projects.some(([id, fingerprint]) => v2BaselinesRef.current.get(id) !== fingerprint)
        || (Number.isSafeInteger(v2MetaRevisionRef.current) && meta !== v2MetaBaselineRef.current),
    };
  }, []);
  unsavedGuardRef.current = () => {
    if (cloudSyncInFlightRef.current) return true;
    try { return cloudAutoPushSnapshot().dirty === true; } catch { return false; }
  };

  /** FE-60: marcas e pastas seguem a mesma regra dos projetos, sem cópia de conflito. */
  const receiveOtherTabList = (key) => {
    const base = tabListBasesRef.current[key];
    if (!accessSessionRef.current?.free || base.owner !== readDataOwner()) return false;
    const raw = readLocalRaw(key);
    if (!raw || raw === base.raw) return false;
    const [ref, setList, shapeList] = key === SK.brands
      ? [brandRosterPersistRef, setBrandRoster, (list) => list.map(hydrateBrandTextColors)]
      : [libraryFoldersPersistRef, setLibraryFolders, normalizeLibraryFolders];
    const parse = (text) => {
      try { const list = JSON.parse(text); return Array.isArray(list) ? shapeList(list) : null; } catch { return null; }
    };
    const disk = parse(raw);
    if (!disk || (key === SK.brands && !disk.length)) return false;
    const versions = {
      mine: ref.current, mineBase: base.list, disk, diskBase: parse(base.raw) || [],
      fingerprint: (item) => JSON.stringify(semLogosDeRuntimeDasMarcas([item || null])),
    };
    const patch = diffOtherTab(versions);
    tabListBasesRef.current[key] = { ...base, raw, list: rebaseOtherTab(versions) };
    if (!patch) return false;
    ref.current = applyOtherTab(ref.current, patch);
    setList((current) => applyOtherTab(current, patch));
    return true;
  };
  saveTabListRef.current = (key, list) => {
    const ref = key === SK.brands ? brandRosterPersistRef : libraryFoldersPersistRef;
    const value = receiveOtherTabList(key) || list === undefined ? ref.current : list;
    if (!lsSet(key, key === SK.brands ? semLogosDeRuntimeDasMarcas(value) : value)) return false;
    tabListBasesRef.current[key] = { owner: readDataOwner(), raw: readLocalRaw(key), list: value };
    return true;
  };

  /**
   * FE-60: conta grátis com duas abas. Traz o que outra aba gravou desde a
   * última leitura desta, sem perder a edição aberta aqui. Com assinatura quem
   * resolve é a fila da conta. Devolve `true` quando algo mudou nesta aba.
   */
  const receiveOtherTabProjects = () => {
    const base = tabLibraryBaseRef.current;
    if (!accessSessionRef.current?.free || base.owner !== readDataOwner()) return false;
    const raw = readLocalRaw(SK.library);
    if (!raw || raw === base.raw) return false;
    const disk = parseLocalLibrary(raw);
    if (!disk) return false;
    const editor = editorSyncStateRef.current;
    const mine = (libraryPersistRef.current || []).map((entry) => {
      if (entry.id !== editor.activeDocId || entry.doc === editor.doc) return entry;
      const live = { ...entry, doc: editor.doc };
      return projectCacheFingerprint(live) === projectCacheFingerprint(entry) ? entry : { ...live, updatedAt: Date.now() };
    });
    // Antes dos projetos: um deles pode estar numa pasta criada na outra aba.
    receiveOtherTabList(SK.libraryFolders);
    const deleted = new Set(readDeletedProjectIds());
    const versions = {
      mine, mineBase: base.list, disk, diskBase: parseLocalLibrary(base.raw) || [],
      fingerprint: projectCacheFingerprint,
      isDeleted: (id) => deleted.has(id),
      copy: (entry) => ({ ...entry, id: uid(), name: `${String(entry.name || 'Projeto').slice(0, 120)} (cópia de conflito)` }),
      shape: (entry) => normalizeLibraryEntry({ ...entry, doc: ensureDocShape(entry.doc || {}) }, libraryFoldersPersistRef.current),
    };
    const patch = diffOtherTab(versions);
    // Vale mesmo se a gravação seguinte falhar: a mesma mudança não entra duas vezes.
    tabLibraryBaseRef.current = { ...base, raw, list: rebaseOtherTab(versions) };
    if (!patch) return false;
    const next = applyOtherTab(mine, patch);
    libraryPersistRef.current = next;
    const live = mine.find((entry) => entry.id === editor.activeDocId);
    setLibrary((current) => applyOtherTab(
      patch.movedTo.has(live?.id) ? current : current.map((entry) => (entry.id === live?.id ? live : entry)), patch,
    ));
    const incoming = patch.replace.get(editor.activeDocId);
    if (incoming) {
      history.reset(incoming.doc);
      editorSyncStateRef.current = { ...editor, doc: incoming.doc };
    } else if (patch.drop.has(editor.activeDocId)) {
      const nextId = patch.movedTo.get(editor.activeDocId) || next[0]?.id || null;
      const nextDoc = next.find((entry) => entry.id === nextId)?.doc || ensureDocShape(DEFAULT_DOC);
      history.reset(nextDoc);
      setActiveDocId(nextId);
      editorSyncStateRef.current = { ...editor, activeDocId: nextId, doc: nextDoc };
      if (!patch.movedTo.has(editor.activeDocId)) setShellView('home');
    }
    if (patch.add.some((entry) => String(entry.name || '').endsWith('(cópia de conflito)'))) {
      toast('Este projeto também mudou em outra aba. Guardamos as duas versões: a outra está nos seus projetos como cópia de conflito.', 'info', 8000);
    }
    return true;
  };
  /** Única gravação da lista de projetos neste navegador. */
  saveLibraryRef.current = () => {
    receiveOtherTabProjects();
    const list = libraryPersistRef.current;
    if (!lsSet(SK.library, semImagensDeRuntime(list))) return false;
    tabLibraryBaseRef.current = { owner: readDataOwner(), raw: readLocalRaw(SK.library), list };
    return true;
  };
  const receiveOtherTabRef = useRef(null);
  receiveOtherTabRef.current = (listKey) => {
    if (!accountLibraryReadyRef.current || areAccountDataWritesLocked()) return;
    // O efeito que acompanha a lista grava a junção.
    if (listKey) { receiveOtherTabList(listKey); return; }
    // Ao voltar, marcas e pastas podem ter mudado sem nenhum projeto mudar.
    receiveOtherTabList(SK.libraryFolders);
    receiveOtherTabList(SK.brands);
    if (receiveOtherTabProjects()) saveLibraryRef.current();
  };
  useEffect(() => {
    const receive = () => receiveOtherTabRef.current();
    const onStorage = (event) => {
      if (event.key === SK.library) receive();
      else if (event.key === SK.libraryFolders || event.key === SK.brands) receiveOtherTabRef.current(event.key);
    };
    // Aba congelada (celular) não recebe `storage`: confere ao voltar.
    const onVisible = () => { if (document.visibilityState === 'visible') receive(); };
    window.addEventListener('storage', onStorage);
    window.addEventListener('pageshow', receive);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pageshow', receive);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  /** Grava agora, sem esperar os debounces do autosave. Devolve a biblioteca gravada. */
  const flushPersistNow = useCallback(({ requireSaved = false, returnSnapshot = false } = {}) => {
    if (!accountLibraryReadyRef.current || areAccountDataWritesLocked()) {
      if (requireSaved || returnSnapshot) throw new Error('A biblioteca ainda está sendo restaurada. Aguarde e tente novamente.');
      return libraryPersistRef.current || [];
    }
    // A edição pendente já entra neste flush. Seu debounce antigo não pode
    // reaplicar o mesmo doc com outro updatedAt durante o pull.
    clearTimeout(docAutosaveTimerRef.current);
    clearTimeout(libraryPersistTimerRef.current);
    const agora = Date.now();
    const liveDoc = editorSyncStateRef.current?.activeDocId === activeDocId
      ? editorSyncStateRef.current.doc
      : doc;
    let lib = (libraryPersistRef.current || []).map((e) => (
      e.id === activeDocId && e.doc !== liveDoc ? { ...e, doc: liveDoc, updatedAt: agora } : e
    ));
    libraryPersistRef.current = lib;
    const librarySaved = saveLibraryRef.current();
    lib = libraryPersistRef.current;
    const saved = [
      librarySaved,
      saveTabListRef.current(SK.libraryFolders),
      // Projeto aberto que outra aba excluiu: grava o que ficou no lugar.
      lsSet(SK.activeDocId, accessSessionRef.current?.free && !lib.some((entry) => entry.id === activeDocId) ? (editorSyncStateRef.current?.activeDocId ?? null) : activeDocId),
      saveTabListRef.current(SK.brands),
      lsSet(SK.activeBrandId, activeBrandId),
    ].every(Boolean);
    if (!saved && requireSaved) {
      throw new Error('Não foi possível gravar a biblioteca neste navegador. A sincronização não foi concluída.');
    }
    if (saved) setLastSavedAt(agora);
    if (returnSnapshot) {
      const documentFingerprint = JSON.stringify(projectContentSnapshot([{ doc }])[0].doc);
      const libraryFingerprint = JSON.stringify(projectContentSnapshot(lib));
      const foldersFingerprint = JSON.stringify(libraryFoldersPersistRef.current);
      const brandsFingerprint = JSON.stringify(accountBrandsContentSnapshot(brandRoster));
      const profileFingerprint = PROJECTS_V2 ? accountMetaFingerprint({
        brandRoster, libraryFolders: libraryFoldersPersistRef.current,
        activeBrandId, activeDocId,
        ...(v2UserProfileRef.current ? { userProfile: v2UserProfileRef.current } : {}),
      }) : '';
      return {
        snapshot: { library: lib, deletedIds: readDeletedProjectIds(), brandRoster, libraryFolders: libraryFoldersPersistRef.current, activeDocId, activeBrandId,
          ...(PROJECTS_V2 && v2UserProfileRef.current ? { userProfile: v2UserProfileRef.current } : {}),
        },
        localPersisted: saved,
        isCurrent: () => {
          const current = editorSyncStateRef.current;
          return current.activeDocId === activeDocId
            && current.activeBrandId === activeBrandId
            && JSON.stringify(projectContentSnapshot([{ doc: current.doc }])[0].doc) === documentFingerprint
            && JSON.stringify(projectContentSnapshot(libraryPersistRef.current)) === libraryFingerprint
            && JSON.stringify(libraryFoldersPersistRef.current) === foldersFingerprint
            && JSON.stringify(accountBrandsContentSnapshot(brandRosterPersistRef.current)) === brandsFingerprint
            && (!PROJECTS_V2 || accountMetaFingerprint({
              brandRoster: brandRosterPersistRef.current,
              libraryFolders: libraryFoldersPersistRef.current,
              activeBrandId: current.activeBrandId,
              activeDocId: current.activeDocId,
              ...(v2UserProfileRef.current ? { userProfile: v2UserProfileRef.current } : {}),
            }) === profileFingerprint);
        },
      };
    }
    return lib;
  }, [doc, activeDocId, brandRoster, activeBrandId]);
  flushPersistRef.current = flushPersistNow;

  const applyCloudLibrarySnapshot = useCallback((snapshot, result) => {
    if (!Array.isArray(snapshot?.library) || snapshot.library.length !== Number(result?.projectCount)) {
      throw new Error('A lista recebida não corresponde à biblioteca da nuvem. Tente sincronizar novamente.');
    }
    if (Array.isArray(snapshot.hookLibrary)) {
      const nextHooks = normalizeHookLibrary(snapshot.hookLibrary);
      lsSet(SK.hookLibrary, nextHooks);
      setHookLibrary(nextHooks);
    }
    if (Array.isArray(snapshot.customVisualPresets)) {
      const nextPresets = normalizeCustomVisualPresets(snapshot.customVisualPresets);
      writeCustomVisualPresets(nextPresets);
      setCustomVisualPresets(nextPresets);
    }
    if (!PROJECTS_V2) rememberDeletedProjectIds(snapshot.deletedIds || []);
    const folders = normalizeLibraryFolders(snapshot.libraryFolders || []);
    const restored = snapshot.library.map((entry) => normalizeLibraryEntry({
      ...entry, doc: ensureDocShape(entry.doc || {}),
    }, folders));
    const nextActiveId = restored.some((entry) => entry.id === snapshot.activeDocId)
      ? snapshot.activeDocId : (restored[0]?.id || null);
    const nextDoc = restored.find((entry) => entry.id === nextActiveId)?.doc || DEFAULT_DOC;
    const roster = snapshot.brandRoster?.length
      ? snapshot.brandRoster.map(hydrateBrandTextColors)
      : [hydrateBrandTextColors({ ...DEFAULT_BRAND })];

    // O pull mantém o storage protegido até todos os estados e refs apontarem
    // para a mesma lista. Só então pagehide e autosave podem gravar novamente.
    lockAccountDataWrites();
    flushSync(() => {
      libraryPersistRef.current = restored;
      libraryFoldersPersistRef.current = folders;
      brandRosterPersistRef.current = roster;
      setLibrary(restored);
      setLibraryFolders(folders);
      setBrandRoster(roster);
      setActiveDocId(nextActiveId);
      setActiveBrandId(snapshot.activeBrandId || nextDoc.brand?.id || 'default');
      history.reset(nextDoc);
      setLastSavedAt(Date.now());
    });
    unlockAccountDataWrites();
    if (!result?.assetsMissing && !result?.assetsFailed) acknowledgeCloudSave({ ...snapshot, library:restored, activeDocId:nextActiveId });
    return restored.length;
  }, [history.reset]);

  const applyCloudMediaAfterBoot = useCallback((owner, { entry, brands, expectedVersion } = {}) => {
    if (!PROJECTS_V2 || !owner || readDataOwner() !== owner
      || v2ObservedOwnerRef.current !== owner || !accountLibraryReadyRef.current) return;
    if (entry?.id) {
      const before = libraryPersistRef.current.find((project) => project.id === entry.id);
      const merged = mergeHydratedProjectMedia(before, entry);
      // Uma edição textual pode elevar a versão enquanto as fotos antigas
      // ainda chegam. Nesse caso só entram assets que continuam iguais no
      // projeto atual; o merge por slide+assetId faz essa verificação.
      if (expectedVersion != null && v2VersionsRef.current.get(entry.id) !== expectedVersion
        && merged === before) return;
      const editor = editorSyncStateRef.current;
      const baseline = v2BaselinesRef.current.get(entry.id);
      const unchanged = baseline && baseline === projectCacheFingerprint(before)
        && (editor.activeDocId !== entry.id
          || baseline === projectCacheFingerprint({ ...before, doc: editor.doc }));
      // Bytes que terminaram de chegar não são uma nova edição. Só mover a
      // baseline quando o usuário ainda não alterou este projeto.
      if (unchanged && merged !== before) {
        const beforeFingerprint = projectCacheFingerprint(before);
        const mergedFingerprint = projectCacheFingerprint(merged);
        v2BaselinesRef.current.set(entry.id, mergedFingerprint);
        setCloudReceipts(current => advanceReceiptAfterHydration(current, entry.id, beforeFingerprint, mergedFingerprint));
      }
      setLibrary((current) => current.map((project) => mergeHydratedProjectMedia(project, entry)));
      if (editorSyncStateRef.current.activeDocId === entry.id) {
        history.setSilent((currentDoc) => mergeHydratedProjectMedia({ id: entry.id, doc: currentDoc }, entry).doc);
      }
    }
    if (Array.isArray(brands)) {
      const hydrated = new Map(brands.map((brand) => [brand?.id, brand]));
      const currentBrands = brandRosterPersistRef.current;
      const mergedBrands = currentBrands.map((brand) => mergeHydratedBrandMedia(brand, hydrated.get(brand?.id)));
      const metadata = (brandRoster) => accountMetaFingerprint({
        brandRoster,
        libraryFolders: libraryFoldersPersistRef.current,
        activeBrandId: editorSyncStateRef.current.activeBrandId,
        activeDocId: editorSyncStateRef.current.activeDocId,
        userProfile: v2UserProfileRef.current,
      });
      if (v2MetaBaselineRef.current === metadata(currentBrands)) {
        v2MetaBaselineRef.current = metadata(mergedBrands);
      }
      setBrandRoster((current) => current.map((brand) => mergeHydratedBrandMedia(brand, hydrated.get(brand?.id))));
    }
  }, [history.setSilent]);

  const hydrateProjectMediaForAccount = useCallback((owner, entry, { localEntry, version } = {}) => {
    if (!entry?.id || !owner || readDataOwner() !== owner) return Promise.resolve(null);
    const currentVersion = version ?? v2VersionsRef.current.get(entry.id);
    const generation = v2RestoreGenerationRef.current;
    const flightKey = `${owner}:${generation}:${entry.id}:${currentVersion ?? 'local'}`;
    const existing = photoHydrationFlightsRef.current.get(flightKey);
    if (existing) {
      if (existing.progress) setPhotoLoad(existing.progress);
      return existing.promise;
    }
    const total = (entry.doc?.slides || []).filter((slide) => slide?.bgImageAssetId).length;
    const valid = () => readDataOwner() === owner
      && v2ObservedOwnerRef.current === owner
      && v2RestoreGenerationRef.current === generation
      && libraryPersistRef.current.some((project) => project.id === entry.id);
    const initial = total > 0 ? {
      key: flightKey, projectId: entry.id, completed: 0, total, loaded: 0, missing: 0, status: 'loading',
    } : null;
    const flight = { progress: initial, promise: null };
    photoHydrationFlightsRef.current.set(flightKey, flight);
    if (initial) setPhotoLoad(initial);
    else setPhotoLoad((current) => current?.projectId === entry.id ? null : current);
    const finishProgress = (status, result) => {
      if (!total || !valid()) return;
      const finalProgress = {
        ...(flight.progress || initial),
        ...(result || {}),
        status,
      };
      flight.progress = finalProgress;
      setPhotoLoad((current) => current?.key === flightKey ? finalProgress : current);
      setTimeout(() => {
        setPhotoLoad((current) => (
          current?.key === flightKey && current.status !== 'loading' && !(current.missing > 0) ? null : current
        ));
      }, 4000);
    };
    flight.promise = (async () => {
      const { hydrateProjectEntryFromCloud } = librarySync;
      const hydrated = await hydrateProjectEntryFromCloud(entry, {
        localEntry,
        onSlideHydrated: ({ projectId, slide }) => {
          if (!valid() || projectId !== entry.id || !slide?.id) return;
          // Só a mídia deste card entra; textos editados enquanto ela chegava
          // e novas fotos escolhidas pelo usuário continuam prevalecendo.
          applyCloudMediaAfterBoot(owner, {
            entry: { id: entry.id, doc: { slides: [slide] } },
            expectedVersion: currentVersion,
          });
        },
        onProgress: (progress) => {
          if (!valid()) return;
          const next = { ...flight.progress, ...progress, key: flightKey, status: 'loading' };
          flight.progress = next;
          setPhotoLoad((current) => current?.key === flightKey ? next : current);
        },
      });
      if (valid()) applyCloudMediaAfterBoot(owner, {
        entry: hydrated.entry, expectedVersion: currentVersion,
      });
      finishProgress('complete', {
        completed: total,
        missing: Math.max(flight.progress?.missing || 0, total - (flight.progress?.loaded || 0)),
      });
      return hydrated;
    })().catch((error) => {
      finishProgress('error');
      throw error;
    }).finally(() => {
      if (photoHydrationFlightsRef.current.get(flightKey) === flight) {
        photoHydrationFlightsRef.current.delete(flightKey);
      }
    });
    return flight.promise;
  }, [applyCloudMediaAfterBoot]);
  hydrateProjectMediaRef.current = hydrateProjectMediaForAccount;

  const observeCloudProjectsV2 = useCallback((owner, projects, snapshot, { preserveLocal = false } = {}) => {
    if (!PROJECTS_V2 || !owner || readDataOwner() !== owner || !Array.isArray(projects)) return;
    const ids = new Set((snapshot?.library || []).map((entry) => entry?.id));
    if (ids.size !== projects.length || projects.some((project) => !ids.has(project.id))) {
      throw new Error('A lista da conta mudou durante a restauração. Sincronize novamente.');
    }
    v2VersionsRef.current = new Map(projects.map((project) => [project.id, project.version]));
    v2BaselinesRef.current = new Map((preserveLocal ? [] : (libraryPersistRef.current || [])).map((entry) => [
      entry.id, projectCacheFingerprint(entry),
    ]));
    v2ObservedOwnerRef.current = owner;
    v2RecoveredProjectsRef.current.clear();
    v2RestoreGenerationRef.current += 1;
    setPhotoLoad(null);
  }, []);

  /** Devolve quantos projetos voltaram; `false` adia para a próxima carga. */
  const recoverFreePlanDrafts = useCallback((owner, drafts) => {
    if (!owner || readDataOwner() !== owner || areAccountDataWritesLocked()) return false;
    const current = libraryPersistRef.current || [];
    const additions = planFreePlanDraftRecovery(drafts, current, {
      newId: uid,
      sameContent: (a, b) => projectCacheFingerprint(a) === projectCacheFingerprint(b),
    }).map((entry) => normalizeLibraryEntry({
      ...entry, doc: ensureDocShape(entry.doc || {}), updatedAt: Date.now(),
    }, libraryFoldersPersistRef.current));
    if (!additions.length) return 0;
    const next = [...additions, ...current];
    flushSync(() => {
      libraryPersistRef.current = next;
      setLibrary(next);
    });
    return additions.length;
  }, []);

  const observeCloudMetadataV2 = useCallback((owner, metadata, snapshot) => {
    if (!PROJECTS_V2 || !owner || readDataOwner() !== owner) return;
    v2MetaRevisionRef.current = Number.isSafeInteger(metadata?.revision) ? metadata.revision : null;
    v2MetaObservedRef.current = metadata?.metadata || null;
    if (snapshot) {
      v2UserProfileRef.current = metadata.metadata.userProfile || null;
      if (Array.isArray(metadata.metadata.hookLibrary)) {
        const nextHooks = normalizeHookLibrary(metadata.metadata.hookLibrary);
        lsSet(SK.hookLibrary, nextHooks);
        setHookLibrary(nextHooks);
      }
      if (Array.isArray(metadata.metadata.customVisualPresets)) {
        const nextPresets = normalizeCustomVisualPresets(metadata.metadata.customVisualPresets);
        writeCustomVisualPresets(nextPresets);
        setCustomVisualPresets(nextPresets);
      }
      setProfileRevision((value) => value + 1);
    }
    v2MetaBaselineRef.current = snapshot ? accountMetaFingerprint({
      brandRoster: brandRosterPersistRef.current,
      libraryFolders: libraryFoldersPersistRef.current,
      activeBrandId: snapshot.activeBrandId,
      activeDocId: snapshot.activeDocId,
      userProfile: metadata.metadata.userProfile,
      onboardingDone: metadata.metadata.onboardingDone,
      modesIntroDone: metadata.metadata.modesIntroDone,
      hookLibrary: metadata.metadata.hookLibrary || [],
      customVisualPresets: metadata.metadata.customVisualPresets || [],
    }) : null;
  }, []);

  // Teste real 03/12: o projeto salva sem a referência que não está neste
  // navegador; a pessoa é avisada uma vez por projeto e conjunto ausente.
  const missingReferenceSaveWarningsRef = useRef(new Map());
  const warnMissingReferencesOnSave = useCallback((entry, names = []) => {
    const key = (names || []).join('|');
    if (!key) { missingReferenceSaveWarningsRef.current.delete(entry?.id); return; }
    if (missingReferenceSaveWarningsRef.current.get(entry?.id) === key) return;
    missingReferenceSaveWarningsRef.current.set(entry?.id, key);
    const list = names.map(name => `“${name}”`).join(', ');
    toast(`${entry?.name ? `“${entry.name}”: ` : ''}${names.length === 1 ? `a referência ${list} não está` : `as referências ${list} não estão`} neste navegador. O projeto foi salvo sem ${names.length === 1 ? 'ela' : 'elas'}; reenvie a imagem no painel do projeto.`, 'warning', 9000);
  }, [toast]);
  const persistProjectV2 = useCallback(async (entry, pending, { owner } = {}) => {
    if (!entry?.id || v2ObservedOwnerRef.current !== owner || readDataOwner() !== owner) {
      throw new Error('Confirme a biblioteca desta conta antes de salvar. Sincronize novamente.');
    }
    const baseVersion = v2VersionsRef.current.get(entry.id) ?? 0;
    const fingerprint = projectCacheFingerprint(entry);
    // O snapshot é imutável. Editar ou trocar de formato enquanto ele sobe
    // não o torna inseguro: a versão seguinte será enviada em seguida. Só
    // troca de conta ou remoção do projeto cancela esta escrita.
    const canPersistEntry = () => readDataOwner() === owner
      && v2ObservedOwnerRef.current === owner
      && (libraryPersistRef.current || []).some((item) => item?.id === entry.id);
    const { prepareProjectCloudPayload } = projectCloudSync;
    const { uploadAssetsBestEffort } = librarySync;
    const outbox = projectOutbox;
    let existing = null;
    let outboxAvailable = !v2OutboxUnavailableRef.current;
    if (outboxAvailable) {
      try {
        existing = await outbox.getPendingProjectOp(owner, entry.id);
      } catch (error) {
        if (!isProjectOutboxUnavailable(error)) throw error;
        outboxAvailable = false;
        v2OutboxUnavailableRef.current = true;
      }
    }
    // QA-2411: a edição retida por conflito espera a escolha da pessoa. A
    // versão da conta que esta aba acabou de receber não entra no lugar dela.
    if (existing?.kind === 'review_put_conflict' && v2BaselinesRef.current.get(entry.id) === fingerprint) {
      throw Object.assign(new Error(outbox.PROJECT_CONFLICT_REVIEW_MESSAGE), { code: 'project_conflict_review' });
    }
    if (v2BaselinesRef.current.get(entry.id) === fingerprint && !existing) {
      return { skipped: true, recoveredCopy: v2RecoveredProjectsRef.current.get(entry.id) };
    }
    const queuedBaseVersion = existing?.baseVersion ?? baseVersion;
    const prepared = await prepareProjectCloudPayload(entry, {
      snapshot: pending.snapshot, ownerId: owner, isCurrent: canPersistEntry,
    });
    warnMissingReferencesOnSave(entry, prepared.missingReferences);
    const confirmedFingerprint = projectCacheFingerprint(mergeConfirmedAssetIds(entry, prepared.entry));
    const recordProjectReceipt = () => {
      if (!canPersistEntry()) return;
      // Confirma só o snapshot enviado deste projeto, mesmo se outro projeto
      // da fila exigir revisão. Uma edição sucessora terá outro fingerprint
      // e não será anunciada como salva pelo recibo desta versão.
      setCloudReceipts(current => ({ ...current, [entry.id]: { owner, at: Date.now(), fingerprint: confirmedFingerprint } }));
    };
    if (!canPersistEntry()) {
      throw new Error('O projeto mudou durante o envio. As alterações continuam no editor; salve novamente.');
    }
    // A fila fica durável antes das fotos. Recarregar ou fechar a aba no meio
    // do envio não devolve a revisão antiga da nuvem.
    if (outboxAvailable) {
      try {
        await outbox.queueProjectPut(owner, prepared.entry, { baseVersion, assets: prepared.assets });
      } catch (error) {
        if (!isProjectOutboxUnavailable(error)) throw error;
        outboxAvailable = false;
        v2OutboxUnavailableRef.current = true;
      }
    }
    const uploaded = await uploadAssetsBestEffort(prepared.assets, {
      owner,
      assertCurrent: () => {
        if (!canPersistEntry()) {
          throw new Error('O projeto mudou durante o envio. Salve novamente.');
        }
      },
    });
    if (uploaded.failed) {
      throw new Error(`${uploaded.failed} imagem(ns) não foram enviadas. O texto ficou na fila desta conta; tente salvar novamente.`);
    }
    if (!canPersistEntry()) {
      throw new Error('O projeto foi removido ou a conta mudou durante o envio. Nenhuma edição foi substituída.');
    }
    let flushed = { recoveries: [] };
    let confirmedVersion = null;
    const onConfirmed = ({ projectId, version, entry: confirmedEntry }) => {
      if (readDataOwner() !== owner || v2ObservedOwnerRef.current !== owner) return;
      v2VersionsRef.current.set(projectId, Math.max(v2VersionsRef.current.get(projectId) || 0, version));
      if (projectId === entry.id && projectCacheFingerprint(confirmedEntry) === projectCacheFingerprint(prepared.entry)) {
        confirmedVersion = version;
        recordProjectReceipt();
      }
    };
    if (outboxAvailable) {
      try {
        await outbox.queueProjectPut(owner, prepared.entry, { baseVersion, assets: prepared.assets });
        // Com IndexedDB funcional, a fila protege a edição se a rede cair.
        flushed = await outbox.flushProjectOutbox(owner, { onConfirmed, reviewConflicts: true });
        const stillPending = await outbox.getPendingProjectOp(owner, entry.id);
        if (stillPending?.kind === 'review_put_conflict') {
          throw Object.assign(new Error(outbox.PROJECT_CONFLICT_REVIEW_MESSAGE), { code: 'project_conflict_review' });
        }
        if (stillPending?.kind === 'review_put_deleted') {
          throw Object.assign(
            new Error('Este projeto foi excluído em outro dispositivo. Sua edição continua guardada neste navegador: escolha entre manter como projeto novo ou descartar.'),
            { code: 'project_deleted_elsewhere' },
          );
        }
        if (stillPending?.kind === 'review_put_billing') {
          throw new Error('A assinatura não confirmou este envio. A edição continua neste editor.');
        }
        if (stillPending) {
          throw new Error(outbox.retainedProjectMessage(stillPending));
        }
      } catch (error) {
        if (!isProjectOutboxUnavailable(error)) throw error;
        outboxAvailable = false;
        v2OutboxUnavailableRef.current = true;
      }
    }
    if (!outboxAvailable) {
      // IndexedDB pode bloquear indefinidamente em Safari/Chrome. Nesse caso
      // a confirmação passa a ser a resposta versionada da própria conta.
      if (!canPersistEntry()) {
        throw new Error('O projeto mudou durante o envio. Salve novamente.');
      }
      // A confirmação pode ter chegado antes de uma falha posterior do IDB.
      // Não repetir um PUT já confirmado com a versão antiga.
      if (Number.isSafeInteger(confirmedVersion)) {
        adoptConfirmedAssetIdsRef.current?.(entry.id, prepared.entry);
        v2BaselinesRef.current.set(entry.id, confirmedFingerprint);
        v2RecoveredProjectsRef.current.delete(entry.id);
        return { saved: true, version: confirmedVersion };
      }
      const expectedOwnerId = accessSessionRef.current?.customerId;
      if (!expectedOwnerId) throw new Error('Não foi possível confirmar a conta para salvar.');
      const client = projectClient;
      const saved = await putProjectDirectly(prepared.entry, {
        baseVersion: queuedBaseVersion, expectedOwnerId,
        putProject: client.putProject, getProject: client.getProject,
        isProjectConflict: client.isProjectConflict,
        fingerprint: projectCacheFingerprint,
      });
      if (readDataOwner() !== owner) {
        throw new Error('A conta mudou durante o envio. Sincronize novamente.');
      }
      v2VersionsRef.current.set(entry.id, saved.version);
      adoptConfirmedAssetIdsRef.current?.(entry.id, prepared.entry);
      v2BaselinesRef.current.set(entry.id, confirmedFingerprint);
      v2RecoveredProjectsRef.current.delete(entry.id);
      recordProjectReceipt();
      return { saved: true, direct: true, version: saved.version };
    }
    const recovery = flushed.recoveries?.find((item) => item.sourceProjectId === entry.id);
    if (recovery) {
      v2BaselinesRef.current.set(entry.id, fingerprint);
      v2RecoveredProjectsRef.current.set(entry.id, recovery.copyName);
      return { recoveredCopy: recovery.copyName };
    }
    if (!Number.isSafeInteger(confirmedVersion)) {
      throw new Error('A conta ainda não confirmou a versão deste projeto. Suas alterações continuam no editor.');
    }
    v2VersionsRef.current.set(entry.id, confirmedVersion);
    adoptConfirmedAssetIdsRef.current?.(entry.id, prepared.entry);
    v2BaselinesRef.current.set(entry.id, confirmedFingerprint);
    v2RecoveredProjectsRef.current.delete(entry.id);
    return { saved: true, version: confirmedVersion };
  }, []);

  /** O documento local passa a conhecer os assets confirmados pela conta. */
  const adoptConfirmedAssetIds = useCallback((projectId, confirmedEntry) => {
    const before = (libraryPersistRef.current || []).find((project) => project?.id === projectId);
    if (!before) return null;
    const merged = mergeConfirmedAssetIds(before, confirmedEntry);
    if (merged !== before) {
      libraryPersistRef.current = libraryPersistRef.current.map((project) => (project?.id === projectId ? merged : project));
      setLibrary((current) => current.map((project) => (project?.id === projectId ? mergeConfirmedAssetIds(project, confirmedEntry) : project)));
      if (editorSyncStateRef.current.activeDocId === projectId) {
        history.setSilent((currentDoc) => mergeConfirmedAssetIds({ id: projectId, doc: currentDoc }, confirmedEntry).doc);
      }
    }
    return projectCacheFingerprint(merged);
  }, [history.setSilent]);
  adoptConfirmedAssetIdsRef.current = adoptConfirmedAssetIds;

  const persistAccountMetadataV2 = useCallback(async (pending, { owner, expectedOwnerId } = {}) => {
    if (v2ObservedOwnerRef.current !== owner || !Number.isSafeInteger(v2MetaRevisionRef.current)) {
      return { skipped: true };
    }
    const fingerprint = accountMetaFingerprint(pending.snapshot);
    if (fingerprint === v2MetaBaselineRef.current) return { skipped: true };
    const { saveAccountLibraryMetadata, ACCOUNT_META_CONFLICT_HELP } = accountLibraryMeta;
    let saved;
    try {
      saved = await saveAccountLibraryMetadata(pending.snapshot, {
        baseRevision: v2MetaRevisionRef.current,
        expectedOwnerId,
        localOwnerId: owner,
        isCurrent: () => readDataOwner() === owner && v2ObservedOwnerRef.current === owner,
        resolveRevisionConflict: true,
        baseMetadata: v2MetaObservedRef.current,
      });
    } catch (error) {
      if (error?.code !== 'account_meta_conflict') throw error;
      throw Object.assign(new Error(ACCOUNT_META_CONFLICT_HELP), { code: error.code, status: error.status });
    }
    v2MetaRevisionRef.current = saved.revision;
    v2MetaObservedRef.current = saved.metadata;
    v2MetaBaselineRef.current = fingerprint;
    return { saved: true, adoptedFolders: saved.adoptedFolders };
  }, []);

  // Edições que ficaram só neste navegador porque o projeto foi excluído em
  // outro dispositivo. A fila as retém; esta lista alimenta a tela de escolha.
  const [deletedEditReviews, setDeletedEditReviews] = useState([]);
  const [deletedEditReviewOpen, setDeletedEditReviewOpen] = useState(false);
  const [deletedEditBusyId, setDeletedEditBusyId] = useState(null);
  const deletedEditPromptedRef = useRef(new Set());
  const refreshDeletedEditReviews = useCallback(async ({ open = false } = {}) => {
    if (!PROJECTS_V2 || accessSessionRef.current?.free) return [];
    const owner = readDataOwner();
    if (!owner) return [];
    try {
      const reviews = await projectOutbox.listProjectEditReviews(owner);
      if (readDataOwner() !== owner) return [];
      setDeletedEditReviews(reviews);
      // Abre sozinha uma vez por edição; depois, só quando a pessoa pede
      // para salvar, sincronizar ou sair.
      const unseen = reviews.some((review) => !deletedEditPromptedRef.current.has(review.projectId));
      if (reviews.length && (open || unseen)) {
        for (const review of reviews) deletedEditPromptedRef.current.add(review.projectId);
        setDeletedEditReviewOpen(true);
      }
      if (!reviews.length) setDeletedEditReviewOpen(false);
      return reviews;
    } catch {
      return [];
    }
  }, []);

  // DB-03: projeto cujo envio a conta recusou continua só na fila deste
  // navegador. Ele volta para a lista ao abrir a conta (e depois de um Sync),
  // em vez de sumir atrás da versão da nuvem, e aparece como "não enviado".
  const [unsentProjects, setUnsentProjects] = useState({});
  const refreshRetainedProjectEdits = useCallback(async ({ overlay = false } = {}) => {
    if (!PROJECTS_V2 || accessSessionRef.current?.free) return;
    const owner = readDataOwner();
    if (!owner) return;
    try {
      const retained = await projectOutbox.listRetainedProjectEdits(owner);
      if (readDataOwner() !== owner || v2ObservedOwnerRef.current !== owner) return;
      const current = libraryPersistRef.current || [];
      const editor = editorSyncStateRef.current;
      // Só troca o que ainda é a versão recebida da conta: uma edição feita
      // nesta sessão é mais nova que a retida e continua valendo.
      const untouched = (entry) => {
        const baseline = v2BaselinesRef.current.get(entry.id);
        const live = entry.id === editor.activeDocId ? { ...entry, doc: editor.doc } : entry;
        return baseline === projectCacheFingerprint(entry) && baseline === projectCacheFingerprint(live);
      };
      const replaceable = !overlay || areAccountDataWritesLocked() ? [] : retained.filter((item) => {
        const existing = current.find((entry) => entry.id === item.projectId);
        return existing ? untouched(existing) : true;
      }).map((item) => ({ ...item, entry: normalizeLibraryEntry({
        ...item.entry, doc: ensureDocShape(item.entry.doc || {}),
      }, libraryFoldersPersistRef.current) }));
      const result = projectOutbox.overlayRetainedProjectEdits(current, replaceable);
      if (result.changed) {
        const activeEntry = result.library.find((entry) => entry.id === editor.activeDocId);
        flushSync(() => {
          libraryPersistRef.current = result.library;
          setLibrary(result.library);
          if (activeEntry && result.unsent[activeEntry.id]) history.reset(activeEntry.doc);
        });
      }
      const unsent = Object.fromEntries(retained.map((item) => [item.projectId, { message: item.message }]));
      setUnsentProjects((before) => (JSON.stringify(before) === JSON.stringify(unsent) ? before : unsent));
    } catch { /* a fila continua guardando a edição; a lista segue como está */ }
  }, [history.reset]);
  const refreshRetainedProjectEditsRef = useRef(refreshRetainedProjectEdits);
  refreshRetainedProjectEditsRef.current = refreshRetainedProjectEdits;

  const finishCloudSync = useCallback(() => {
    cloudSyncInFlightRef.current = false;
    setCloudSyncBusy(false);
    // DB-05: o que acabou de ser confirmado sai do marcador.
    writeUnsentMarkerRef.current?.();
    void refreshRetainedProjectEditsRef.current?.();
    if (cloudAutoPushAfterFlightRef.current) {
      cloudAutoPushAfterFlightRef.current = false;
      queueMicrotask(() => cloudAutoPushScheduleRef.current?.({ immediate: true }));
    }
  }, []);

  // Salvar e Sync usam a mesma transação: flush → merge → pull → React → toast.
  // O ref bloqueia também dois cliques antes de o estado busy renderizar.
  const syncProjectLibrary = useCallback(async (source = 'sync') => {
    // Plano grátis: salvar é gravar neste aparelho. Não há conta para onde enviar.
    if (accessSessionRef.current?.free) {
      try {
        const pending = flushPersistNow({ returnSnapshot: true });
        flushSync(() => setLibrary(pending.snapshot.library));
        // FE-19: a hora de "salvo" e o aviso só valem para gravação confirmada.
        const feedback = freePlanSaveFeedback({ localPersisted: pending.localPersisted });
        if (feedback.saved) setLastSavedAt(Date.now());
        if (source === 'salvar' || !feedback.saved) toast(feedback.message, feedback.kind, feedback.duration);
        return { localSaved: feedback.saved, cloudSaved: false };
      } catch (error) {
        toast(error?.message || 'Não foi possível salvar neste aparelho.', 'error', 5000);
        return { localSaved: false, cloudSaved: false };
      }
    }
    if (cloudSyncInFlightRef.current) return;
    cloudSyncInFlightRef.current = true;
    setCloudSyncBusy(true);
    let localSaved = false;
    if (PROJECTS_V2) {
      let cloudSaved = false;
      try {
        const pending = flushPersistNow({ returnSnapshot: true });
        // O flush já contém a edição ativa. Alinhe também o estado React antes
        // de qualquer await, para um render pendente não repor a lista antiga
        // sobre a referência que o envio está a validar.
        flushSync(() => setLibrary(pending.snapshot.library));
        const owner = readDataOwner();
        const session = accessSessionRef.current;
        const expectedOwnerId = session?.customerId;
        if (!session?.active || !expectedOwnerId || v2ObservedOwnerRef.current !== owner) {
          throw new Error('Confirme a biblioteca desta conta antes de salvar. Recarregue e tente novamente.');
        }
        localSaved = pending.localPersisted;
        const selectedId = pending.snapshot.activeDocId || pending.snapshot.library[0]?.id;
        const entries = source === 'salvar'
          ? pending.snapshot.library.filter((entry) => entry.id === selectedId)
          : pending.snapshot.library;
        if (source === 'salvar' && entries.length !== 1) {
          throw new Error('Selecione um projeto antes de salvar.');
        }
        const recoveredCopies = new Set();
        let deletedElsewhere = false;
        // Cada card é salvo com a versão que esta aba observou no último pull.
        // O servidor devolve 409 se outro dispositivo o alterou primeiro.
        // FE-18: fora do "Salvar", a falha de um projeto não barra os demais.
        const persisted = await persistProjectsIndependently(entries,
          (entry) => persistProjectV2(entry, pending, { owner }), { failFast: source === 'salvar' });
        for (const { result } of persisted.results) {
          if (result?.recoveredCopy) recoveredCopies.add(result.recoveredCopy);
        }
        // Um projeto excluído em outro lugar fica retido para a escolha da
        // pessoa; ele não pode impedir o envio dos demais projetos.
        const sendFailures = persisted.failures.filter(({ error }) => error?.code !== 'project_deleted_elsewhere'
          && error?.code !== 'project_conflict_review');
        if (sendFailures.length < persisted.failures.length) deletedElsewhere = true;
        const sendFailure = combinedProjectSyncError(sendFailures, { activeId: selectedId });
        if (sendFailure) throw sendFailure;
        const metaSaved = await persistAccountMetadataV2(pending, { owner, expectedOwnerId });
        let outbox = { pending: 0, needsReview: [] };
        let verifyWithoutOutbox = v2OutboxUnavailableRef.current;
        if (!verifyWithoutOutbox) {
          try {
            const { flushProjectOutbox } = projectOutbox;
            outbox = await flushProjectOutbox(owner, { reviewConflicts: true });
            for (const recovery of outbox.recoveries || []) {
              if (recovery?.copyName) recoveredCopies.add(recovery.copyName);
            }
          } catch (error) {
            if (!isProjectOutboxUnavailable(error)) throw error;
            v2OutboxUnavailableRef.current = true;
            verifyWithoutOutbox = true;
          }
        }
        if (verifyWithoutOutbox) {
          // Sem acesso à fila, compare a lista da conta antes de anunciar
          // sucesso. Em Sync/Logout, um projeto remoto extra pode ser uma
          // exclusão pendente que não se deve ocultar.
          const { listProjects } = projectClient;
          const remote = await listProjects({ expectedOwnerId });
          const remoteById = new Map(remote.map((project) => [project.id, project]));
          const exactListRequired = source === 'sync' || source === 'logout';
          if ((exactListRequired && remote.length !== pending.snapshot.library.length)
            || entries.some((entry) => {
              const project = remoteById.get(entry.id);
              return !project || project.version < (v2VersionsRef.current.get(entry.id) ?? 0);
            })) {
            throw new Error('A conta ainda não confirmou a lista completa. Suas edições continuam no editor; sincronize novamente.');
          }
        }
        const reviewCount = outbox.needsReview?.length || 0;
        if (outbox.pending > reviewCount) {
          throw new Error('Há projetos ainda aguardando envio. Sincronize novamente antes de sair da conta.');
        }
        if (deletedElsewhere || outbox.needsReview?.some((item) => item.kind === 'put_deleted' || item.kind === 'put_conflict')) {
          // Sync e salvamento automático seguem; a edição retida vira uma
          // escolha na tela. Só a saída da conta espera a decisão, porque
          // sair apagaria a única cópia.
          void refreshDeletedEditReviews({ open: source !== 'auto' });
          if (source === 'logout') {
            throw new Error(outbox.needsReview?.some((item) => item.kind === 'put_deleted') || !outbox.needsReview?.length
              ? 'Há uma edição de projeto excluído em outro dispositivo. Escolha entre manter como projeto novo ou descartar antes de sair da conta.'
              : 'Há uma edição esperando a sua escolha. Decida qual versão do projeto fica antes de sair da conta.');
          }
        }
        const continuation = cloudSaveContinuation({
          source, current: pending.isCurrent(), sameOwner: readDataOwner() === owner,
        });
        if (continuation === 'owner_changed' || continuation === 'changed_before_restore') {
          throw new Error('A biblioteca mudou durante a sincronização. Suas alterações foram preservadas; salve novamente.');
        }
        // DB-04: o conflito dos dados da conta foi resolvido com pastas criadas
        // em outro dispositivo. No Sync o pull abaixo as traz; aqui a aba as
        // adota, para a próxima gravação não apagá-las da conta.
        if (metaSaved?.adoptedFolders && source !== 'sync') {
          const adopted = normalizeLibraryFolders(metaSaved.adoptedFolders);
          const adoptedIds = new Set(adopted.map((folder) => folder.id));
          const folders = normalizeLibraryFolders([
            ...adopted, ...(libraryFoldersPersistRef.current || []).filter((folder) => !adoptedIds.has(folder.id)),
          ]);
          libraryFoldersPersistRef.current = folders;
          setLibraryFolders(folders);
          v2MetaBaselineRef.current = accountMetaFingerprint({ ...pending.snapshot, libraryFolders: adopted });
        }
        const newerChanges = continuation === 'send_latest';
        if (newerChanges) {
          cloudAutoPushAfterFlightRef.current = true;
          // B precisa sobreviver a um reload depois do recibo de A, sem
          // aguardar outro debounce. Bytes novos viajam na fila e só serão
          // publicados depois de seu upload confirmado.
          const latest = flushPersistRef.current({ returnSnapshot: true });
          flushSync(() => setLibrary(latest.snapshot.library));
          const { prepareProjectCloudPayload } = projectCloudSync;
          const latestOutbox = projectOutbox;
          for (const entry of latest.snapshot.library) {
            if (v2BaselinesRef.current.get(entry.id) === projectCacheFingerprint(entry)) continue;
            if (!v2OutboxUnavailableRef.current) {
              try {
                // eslint-disable-next-line no-await-in-loop
                const prepared = await prepareProjectCloudPayload(entry, {
                  snapshot: latest.snapshot, ownerId: owner,
                  isCurrent: () => readDataOwner() === owner
                    && (libraryPersistRef.current || []).some((item) => item?.id === entry.id),
                });
                // eslint-disable-next-line no-await-in-loop
                await latestOutbox.queueProjectPut(owner, prepared.entry, {
                  baseVersion: v2VersionsRef.current.get(entry.id) ?? 0, assets: prepared.assets,
                });
                continue;
              } catch (error) {
                if (!isProjectOutboxUnavailable(error)) throw error;
                v2OutboxUnavailableRef.current = true;
              }
            }
            // Sem fila, conclui no máximo este snapshot adicional pela API.
            // Novas edições posteriores continuam para a próxima passagem.
            // eslint-disable-next-line no-await-in-loop
            await persistProjectV2(entry, latest, { owner });
          }
        }
        if (recoveredCopies.size) {
          setRemoteProjectNotice({ kind: 'copy', copyName: [...recoveredCopies][0] });
        }
        cloudSaved = true;
        if (source === 'sync') {
          const { listProjects } = projectClient;
          const { pullAccountLibraryAuthoritative } = librarySync;
          const { restoreAccountLibraryMetadata } = accountLibraryMeta;
          const projects = await listProjects({ expectedOwnerId });
          const restored = await pullAccountLibraryAuthoritative({
            expectedOwnerId, localOwnerId: owner,
            selectedProjectId: pending.snapshot.activeDocId,
            hydrateImages: 'selected', localSnapshot: pending.snapshot,
            onBeforeApply: () => {
              if (!pending.isCurrent() || readDataOwner() !== owner) {
                throw new Error('Um projeto mudou durante a sincronização. Salve novamente antes de atualizar a lista.');
              }
            },
          });
          const ids = new Set(projects.map((project) => project.id));
          if (restored.projectCount !== projects.length
            || (restored.snapshot?.library || []).some((entry) => !ids.has(entry.id))) {
            throw new Error('A lista mudou durante a sincronização. Tente novamente.');
          }
          const metadata = await restoreAccountLibraryMetadata({
            expectedOwnerId, localOwnerId: owner,
            localBrands: restored.snapshot.brandRoster,
          });
          if (!pending.isCurrent() || readDataOwner() !== owner) {
            throw new Error('Um projeto mudou durante a sincronização. Salve novamente.');
          }
          const snapshot = {
            ...restored.snapshot,
            brandRoster: metadata.metadata.brands || restored.snapshot.brandRoster,
            libraryFolders: metadata.metadata.folders || restored.snapshot.libraryFolders,
            activeBrandId: metadata.metadata.activeBrandId || restored.snapshot.activeBrandId,
            activeDocId: metadata.metadata.activeDocId || restored.snapshot.activeDocId,
          };
          const count = applyCloudLibrarySnapshot(snapshot, restored);
          observeCloudProjectsV2(owner, projects, snapshot);
          observeCloudMetadataV2(owner, metadata, snapshot);
          await refreshRetainedProjectEdits({ overlay: true });
          toast(recoveredCopies.size
            ? `Este projeto mudou em outro lugar. Sua edição ficou na cópia “${[...recoveredCopies][0]}”. Lista atualizada · ${count} projeto(s).`
            : reviewCount
              ? `Lista atualizada · ${count} projeto(s). ${reviewCount} alteração(ões) pendentes exigem revisão.`
              : `Lista sincronizada · ${count} projeto(s).`,
          recoveredCopies.size || reviewCount || restored.assetsMissing ? 'warning' : 'success', 5200);
        } else if (source !== 'auto' && source !== 'logout') {
          toast(recoveredCopies.size
            ? `Este projeto mudou em outro lugar. Sua edição ficou na cópia “${[...recoveredCopies][0]}”. Toque em Atualizar para ver as duas versões.`
            : reviewCount
              ? `${reviewCount} alteração(ões) pendentes exigem revisão na conta.`
              : newerChanges ? 'Versão salva na conta. Enviando suas alterações mais recentes…'
                : source === 'profile' ? 'Perfil salvo na sua conta.' : 'Projeto salvo na sua conta.',
          recoveredCopies.size || reviewCount ? 'warning' : 'success', 5200);
        } else if (recoveredCopies.size || reviewCount) {
          toast(recoveredCopies.size
            ? `Este projeto mudou em outro lugar. Sua edição ficou na cópia “${[...recoveredCopies][0]}”. Toque em Atualizar para ver as duas versões.`
            : `${reviewCount} alteração(ões) pendentes exigem revisão na conta.`,
          'warning', 6000);
        }
        if (!recoveredCopies.size && !reviewCount && source !== 'sync' && !newerChanges) {
          acknowledgeCloudSave({ ...pending.snapshot, library:entries });
        }
        return { cloudSaved: true, outboxSaved: !newerChanges && !verifyWithoutOutbox && outbox.pending === 0,
          ...(newerChanges ? { pendingChanges: true } : {}) };
      } catch (error) {
        setCloudUnsaved(true);
        if (error?.code === 'project_deleted_elsewhere' || error?.code === 'project_conflict_review') {
          void refreshDeletedEditReviews({ open: true });
        }
        if (source !== 'logout') {
          toast(
            cloudSyncFailureMessage(error, { localSaved, cloudSaved }),
            'warning', isModuleLoadError(error) ? 14000 : 7000,
          );
        }
        return { cloudSaved, outboxSaved: false };
      } finally {
        finishCloudSync();
      }
    }
    try {
      await stopCloudAutoPush();
      const pending = flushPersistNow({ returnSnapshot: true });
      const lib = pending.snapshot.library;
      setLibrary(lib);
      localSaved = pending.localPersisted;
      const owner = readDataOwner();
      const session = accessSessionRef.current;
      const owners = [...new Set([owner, ...sessionDataOwnerAliases(session?.email, session?.customerId)].filter(Boolean))];
      await snapshotAccountVaultForOwners(owners, { snapshot: pending.snapshot });

      const { pushLibraryToCloud } = librarySync;
      const result = await pushLibraryToCloud({
        force: true,
        allowShrink: false,
        pullAfter: true,
        snapshot: pending.snapshot,
        beforeApply: () => {
          if (!pending.isCurrent()) {
            // Inclui texto digitado há menos de 400 ms, ainda fora do storage.
            setLibrary(flushPersistRef.current());
            throw new Error('Você editou um projeto durante a sincronização. As alterações foram preservadas; salve novamente.');
          }
        },
      });
      if (!result?.ok || result.pullError || !result.snapshot) {
        throw new Error(result?.pullError || 'Não foi possível confirmar a lista completa da conta. Tente sincronizar novamente.');
      }
      const count = applyCloudLibrarySnapshot(result.snapshot, result);
      // O cofre do logout também deve conter a união restaurada da nuvem.
      await snapshotAccountVaultForOwners(owners, { snapshot: result.snapshot });
      trackEvent('library_cloud_push', { project_count: String(count), source });
      const photosPending = Number(result.assetsFailed || 0) + Number(result.assetsMissing || 0);
      if (!photosPending) acknowledgeCloudSave(result.snapshot);
      else setCloudUnsaved(true);
      const cachePending = result.localPersisted === false;
      toast(
        cachePending
          ? `Lista atualizada: ${count} projeto(s). ${photosPending ? 'Algumas fotos ainda não foram confirmadas na nuvem.' : 'Cópia confirmada na nuvem.'} O navegador continua sem espaço para a cópia local.`
          : photosPending
          ? `Lista sincronizada: ${count} projeto(s). Algumas fotos estão indisponíveis; os textos foram restaurados.`
          : `${source === 'salvar' ? 'Projeto salvo na sua conta' : 'Lista sincronizada'} · ${count} projeto(s).`,
        photosPending || cachePending ? 'warning' : 'success',
        photosPending || cachePending ? 6500 : 3500,
      );
    } catch (e) {
      setCloudUnsaved(true);
      toast(
        cloudSyncFailureMessage(e, { localSaved, legacy: true }),
        'warning',
        isModuleLoadError(e) ? 14000 : 7000,
      );
    } finally {
      finishCloudSync();
    }
  }, [flushPersistNow, applyCloudLibrarySnapshot, stopCloudAutoPush, toast,
    persistProjectV2, persistAccountMetadataV2, observeCloudProjectsV2, observeCloudMetadataV2,
    finishCloudSync, refreshDeletedEditReviews, refreshRetainedProjectEdits]);

  // Abertura da conta: se já havia edição retida de um projeto excluído em
  // outro dispositivo, a escolha aparece em vez de ficar só num aviso.
  useEffect(() => {
    if (accountLibraryReady) void refreshDeletedEditReviews();
  }, [accountLibraryReady, refreshDeletedEditReviews]);
  useEffect(() => {
    if (accountLibraryReady) void refreshRetainedProjectEdits({ overlay: true });
  }, [accountLibraryReady, refreshRetainedProjectEdits]);

  const syncProjectLibraryRef = useRef(syncProjectLibrary);
  syncProjectLibraryRef.current = syncProjectLibrary;
  const resolveDeletedEditReview = useCallback(async (projectId, action) => {
    const owner = readDataOwner();
    if (!owner || !accountLibraryReadyRef.current || areAccountDataWritesLocked()) {
      toast('Aguarde a sincronização terminar e tente de novo.', 'warning', 5000);
      return false;
    }
    setDeletedEditBusyId(projectId);
    try {
      const result = await projectOutbox.resolveDeletedProjectEdit(owner, projectId, action);
      if (readDataOwner() !== owner) return false;
      if (!result?.resolved && !result?.recoveredCopy) {
        toast('Essa edição mudou enquanto você decidia. Confira a lista de novo.', 'warning', 6000);
        await refreshDeletedEditReviews({ open: true });
        return false;
      }
      // O projeto já não existe na conta: sai da lista deste navegador sem
      // gerar uma exclusão nova, e antes de qualquer envio para não voltar à fila.
      if ((libraryPersistRef.current || []).some((entry) => entry?.id === projectId)) {
        flushSync(() => deleteDocLocal(projectId));
      }
      const remaining = await refreshDeletedEditReviews();
      if (action === 'copy') {
        toast(`Edição guardada na sua conta como “${result.recoveredCopy?.copyName || 'cópia'}”.`, 'success', 6000);
        // Traz o projeto novo para a lista deste navegador. Espera a lista
        // local assentar: sincronizar no mesmo instante da remoção acima é
        // recusado como "a biblioteca mudou durante a sincronização".
        if (!remaining.length) {
          setTimeout(() => {
            if (readDataOwner() === owner) void syncProjectLibraryRef.current?.('sync');
          }, 900);
        }
      } else {
        toast('Edição descartada.', 'info', 4000);
      }
      return true;
    } catch (error) {
      toast(`${error?.message || 'Não foi possível concluir.'} A edição continua guardada neste navegador.`, 'warning', 7000);
      return false;
    } finally {
      setDeletedEditBusyId(null);
    }
  }, [deleteDocLocal, refreshDeletedEditReviews, toast]);


  // QA-2411: escolha da pessoa para a edição feita sobre uma versão antiga.
  const resolveConflictEditReview = useCallback(async (projectId, action) => {
    const owner = readDataOwner();
    if (!owner || !accountLibraryReadyRef.current || areAccountDataWritesLocked() || cloudSyncInFlightRef.current) {
      toast('Aguarde a sincronização terminar e tente de novo.', 'warning', 5000);
      return false;
    }
    setDeletedEditBusyId(projectId);
    try {
      const result = await projectOutbox.resolveProjectConflictEdit(owner, projectId, action);
      if (readDataOwner() !== owner) return false;
      if (!result?.resolved && !result?.recoveredCopy) {
        toast('Essa edição mudou enquanto você decidia. Confira a lista de novo.', 'warning', 6000);
        await refreshDeletedEditReviews({ open: true });
        return false;
      }
      // Um conflito novo neste projeto volta a abrir a tela sozinho.
      deletedEditPromptedRef.current.delete(projectId);
      if (action === 'mine') {
        // A edição segue pelo salvamento de sempre, agora sobre a versão vista.
        v2VersionsRef.current.set(projectId, result.baseVersion);
        await refreshDeletedEditReviews();
        await syncProjectLibraryRef.current?.('auto');
        await refreshDeletedEditReviews({ open: true });
        // Só anuncia quando a fila confirma que o envio saiu.
        const still = await projectOutbox.getPendingProjectOp(owner, projectId).catch(() => undefined);
        if (still === null) toast('Sua edição foi salva na conta.', 'success', 5000);
        return true;
      }
      // A versão da conta passa a valer para este projeto: a edição local não
      // é reenviada e a lista é atualizada em seguida.
      const editor = editorSyncStateRef.current;
      const local = (libraryPersistRef.current || []).find((entry) => entry?.id === projectId);
      if (local) {
        v2BaselinesRef.current.set(projectId, projectCacheFingerprint(
          local.id === editor.activeDocId ? { ...local, doc: editor.doc } : local,
        ));
      }
      await refreshDeletedEditReviews();
      toast(action === 'copy'
        ? `Edição guardada na sua conta como “${result.recoveredCopy?.copyName || 'cópia'}”. Este projeto volta a mostrar a versão da conta.`
        : 'Edição descartada. Este projeto volta a mostrar a versão da conta.', action === 'copy' ? 'success' : 'info', 6000);
      setRemoteProjectNotice(null);
      await syncProjectLibraryRef.current?.('sync');
      return true;
    } catch (error) {
      toast(`${error?.message || 'Não foi possível concluir.'} A edição continua guardada neste navegador.`, 'warning', 7000);
      return false;
    } finally {
      setDeletedEditBusyId(null);
    }
  }, [refreshDeletedEditReviews, toast]);

  const salvarProjeto = useCallback(() => syncProjectLibrary('salvar'), [syncProjectLibrary]);

  useEffect(() => {
    if (!accountLibraryReady || activeDocId || library.length || isDefault(slides)) return;
    const entry = mkLibEntry(doc, doc.productKind === 'apresentacao' ? 'Nova apresentação' : 'Nova comunicação');
    setLibrary([entry]);
    setActiveDocId(entry.id);
  }, [accountLibraryReady, activeDocId, library.length, doc]);

  // Autosave: salva o doc atual na entrada da biblioteca (debounced)
  useEffect(() => {
    if (!activeDocId || !accountLibraryReady) return;
    const t = setTimeout(() => {
      if (areAccountDataWritesLocked()) return;
      setLibrary(prev => prev.map((entry) => {
        if (entry.id !== activeDocId) return entry;
        // Abrir/hidratar um projeto pode criar um novo objeto React sem mudar
        // o conteúdo persistente. Não transforme navegação em edição.
        if (projectCacheFingerprint(entry) === projectCacheFingerprint({ ...entry, doc })) {
          return entry;
        }
        return { ...entry, doc, updatedAt: Date.now() };
      }));
    }, 400);
    docAutosaveTimerRef.current = t;
    return () => clearTimeout(t);
  }, [doc, activeDocId, accountLibraryReady]);

  const [activeIdx, setActiveIdx] = useState(0);
  const activeIdxRef = useRef(0);
  activeIdxRef.current = activeIdx;
  const shellViewRef = useRef(shellView);
  shellViewRef.current = shellView;
  /** Recurso pago que levou a conta grátis à página de assinatura ('' = nenhum). */
  const [upgradeFeature, setUpgradeFeature] = useState('');
  const [selectedCardElement, setSelectedCardElement] = useState(null);
  const [editorFocus, setEditorFocus] = useState(null);
  const [editingTextArea, setEditingTextArea] = useState(null);
  useEffect(() => {
    setActiveIdx(0);
    setSelectedCardElement(null);
    setEditorFocus(null);
    setEditingTextArea(null);
  }, [activeDocId]);
  useEffect(() => {
    setActiveIdx((index) => Math.min(index, Math.max(0, slides.length - 1)));
  }, [slides.length]);
  const activeCardId = slides[activeIdx]?.id;
  useEffect(() => {
    // Clicar em um texto de outro card ativa o card e seleciona o texto juntos.
    setSelectedCardElement(current => current?.slideId === activeCardId ? current : null);
  }, [activeCardId]);
  const saveCustomVisualPreset = useCallback((label) => {
    const preset = createCustomVisualPreset({
      label,
      brand,
      slide: slides[activeIdx] || slides[0] || {},
      creativePreset,
      productKind: activeProductKind,
      // Mesma captura do "Publicar como modelo": o projeto inteiro, sem conteúdo.
      template: captureCustomPresetTemplate(doc),
    });
    setCustomVisualPresets((current) => [...current, preset]);
    setVisualPreset(preset.id);
    toast(`Padrão “${preset.label}” salvo na biblioteca visual.`, 'success', 5200);
    trackEvent('custom_visual_preset_saved', { preset: preset.id });
  }, [activeIdx, activeProductKind, brand, creativePreset, doc, setVisualPreset, slides, toast]);
  /**
   * Quadro do desktop: os cards quebram em várias linhas. Clicar na miniatura
   * só mudava o contorno — o card correspondente continuava fora da janela.
   * Aqui trazemos esse card para a vista, na horizontal e na vertical.
   */
  const boardScrollRef = useRef(null);
  const boardCardRefs = useRef([]);
  const thumbnailStripRef = useRef(null);
  // Miniatura sob o arrasto: mostra onde a página vai cair.
  const [thumbDrop, setThumbDrop] = useState(null);
  const thumbnailRefs = useRef([]);
  const [boardJump, setBoardJump] = useState(0);
  const revealBoardCard = useCallback((index) => {
    const alvo = boardCardRefs.current[index];
    const quadro = boardScrollRef.current;
    if (!alvo || !quadro) return;
    const rc = quadro.getBoundingClientRect();
    const ra = alvo.getBoundingClientRect();
    const foraX = ra.left < rc.left - 8 || ra.right > rc.right + 8;
    const foraY = ra.top < rc.top - 8 || ra.bottom > rc.bottom + 8;
    if (!foraX && !foraY) return;
    quadro.scrollBy({
      left: foraX ? (ra.left + ra.width / 2) - (rc.left + rc.width / 2) : 0,
      top: foraY ? (ra.top + ra.height / 2) - (rc.top + rc.height / 2) : 0,
      behavior: 'smooth',
    });
  }, []);
  const [tab, setTab] = useState('home');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [canvasEditMode, setCanvasEditMode] = useState(false);
  const [showPreviewAlignGrid, setShowPreviewAlignGrid] = useState(() => {
    try { return localStorage.getItem(SK.previewGrid) === '1'; } catch { return false; }
  });
  useEffect(() => {
    revealBoardCard(activeIdx);
  }, [activeIdx, boardJump, revealBoardCard]);

  // Um projeto novo pode começar no mesmo índice do anterior (normalmente 0).
  // Nesse caso o efeito acima não dispara e a fila conserva o scrollLeft antigo,
  // abrindo o deck com os primeiros slides escondidos. A identidade do primeiro
  // slide também muda ao gerar novamente no mesmo projeto, por isso participa da
  // dependência.
  const boardProjectRef = useRef(activeDocId);
  useLayoutEffect(() => {
    const projectChanged = boardProjectRef.current !== activeDocId;
    boardProjectRef.current = activeDocId;
    // Desfazer pode restaurar outro conjunto de IDs sem trocar de projeto.
    // Nesse caso preserve o card ativo em vez de jogar a visão para o card 1.
    if (!projectChanged && activeIdx > 0) {
      const frame = requestAnimationFrame(() => revealBoardCard(activeIdx));
      return () => cancelAnimationFrame(frame);
    }
    const quadro = boardScrollRef.current;
    if (quadro) quadro.scrollTo({ left: 0, behavior: 'auto' });
    const faixa = thumbnailStripRef.current;
    if (faixa) faixa.scrollTo({ left: 0, behavior: 'auto' });
    return undefined;
  }, [activeDocId, slides[0]?.id, activeIdx, revealBoardCard]);

  // A miniatura ativa precisa acompanhar a navegação em decks longos.
  useEffect(() => {
    const faixa = thumbnailStripRef.current;
    const alvo = thumbnailRefs.current[activeIdx];
    if (!faixa || !alvo) return;
    const left = alvo.offsetLeft;
    const right = left + alvo.offsetWidth;
    if (left >= faixa.scrollLeft && right <= faixa.scrollLeft + faixa.clientWidth) return;
    faixa.scrollTo({
      left: Math.max(0, left - (faixa.clientWidth - alvo.offsetWidth) / 2),
      behavior: 'smooth',
    });
  }, [activeIdx, activeDocId, slides.length]);

  /** QA: simula leitura à distância do polegar (tipo menor no preview). */
  const [thumbQaMode, setThumbQaMode] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [setupProductKind, setSetupProductKind] = useState(activeProductKind);
  const openGenerationSetup = useCallback((kind = activeProductKind) => {
    // Grátis: avisar antes de a pessoa preencher o pedido, não depois.
    if (accessSessionRef.current?.free) { openUpgradeRef.current?.('text'); return; }
    const normalizedKind = kind === 'apresentacao' ? 'apresentacao' : 'carrossel';
    setSetupProductKind(normalizedKind);
    setSetupOpen(true);
  }, [activeProductKind]);
  // QA 24/11: gerar de novo abre com tema, quantidade e idioma do projeto atual.
  const regenerationSetup = useMemo(() => regenerationDefaults({
    slides: setupProductKind === activeProductKind ? slides : [],
    editorialContext: doc.editorialContext,
  }), [setupProductKind, activeProductKind, slides, doc.editorialContext]);
  const generateProjectByKind = useCallback((kind = activeProductKind) => (
    createProjectByKind(kind)
  ), [activeProductKind, createProjectByKind]);

  const setSetupOpenForSidebar = useCallback((open, kind = activeProductKind) => {
    if (open) openGenerationSetup(kind);
    else setSetupOpen(false);
  }, [activeProductKind, openGenerationSetup]);
  const [researchOpen, setResearchOpen] = useState(false);
  const [seriesOpen, setSeriesOpen] = useState(false);
  const [resultsOpen, setResultsOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  /** Galeria de modelos publicados: '' fechada, ou a aba aberta. */
  const [templateGalleryTab, setTemplateGalleryTab] = useState('');
  const [hookVarsOpen, setHookVarsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const {
    landingOpen, setLandingOpen,
    paywallOpen, setPaywallOpen,
    loginOpen, setLoginOpen,
    paywallEmail, setPaywallEmail,
    loginHint, setLoginHint,
    billingUnconfirmed,
    access, setAccess,
    accessActive,
    accessFree,
    canUseStudio,
    accountTab, setAccountTab,
    enterStudio,
    goAccount,
    refreshAccess,
    refreshImageUsage,
    completeLanding,
    reopenLanding,
    openPortal,
    handleLogout,
  } = useAccess({
    setShellView,
    onLeaveEditor: () => setDrawerOpen(false),
    onBeforeLogout: async () => {
      await stopCloudAutoPush();
      // No grátis não há envio à conta a confirmar: o cofre local guarda os projetos.
      if (PROJECTS_V2 && !accessSessionRef.current?.free) {
        const receipt = await syncProjectLibrary('logout');
        if (receipt?.cloudSaved !== true) {
          throw new Error('As últimas alterações ainda não foram confirmadas na sua conta. Salve ou sincronize antes de sair.');
        }
      }
      const pending = flushPersistRef.current({ returnSnapshot: true });
      setLibrary(pending.snapshot.library);
      return PROJECTS_V2 && !accessSessionRef.current?.free ? { ...pending, v2CloudSaved: true } : pending;
    },
    onCloudLibraryApplied: applyCloudLibrarySnapshot,
    onCloudProjectsObserved: observeCloudProjectsV2,
    onCloudMetadataObserved: observeCloudMetadataV2,
    onCloudMediaHydrated: applyCloudMediaAfterBoot,
    onHydrateCloudProjectMedia: hydrateProjectMediaForAccount,
    onLibraryReady: markAccountLibraryReady,
    onLibraryBlocked: setAccountRestoreError,
    onFreeDraftsRecovered: recoverFreePlanDrafts,
    toast,
  });
  accessSessionRef.current = access;

  /**
   * Único caminho para a página de assinatura a partir do editor. Grava antes
   * o que está aberto: depois do pagamento a pessoa volta ao mesmo projeto e
   * card. Nada é descartado — o editor continua montado por trás dos planos.
   */
  const openUpgrade = useCallback((feature = 'text') => {
    try { flushPersistRef.current?.(); } catch { /* o autosave grava em seguida */ }
    const editor = editorSyncStateRef.current || {};
    rememberUpgradeReturn({
      owner: readDataOwner(),
      docId: shellViewRef.current === 'project' ? editor.activeDocId : '',
      slideIndex: activeIdxRef.current,
      feature,
    });
    setLoginHint(PLAN_REQUIRED_MESSAGES[feature] || PLAN_REQUIRED_MESSAGES.text);
    setPaywallEmail(accessSessionRef.current?.email || '');
    setUpgradeFeature(feature);
    setPaywallOpen(true);
    trackEvent('free_plan_upgrade_prompt', { feature });
  }, [setLoginHint, setPaywallEmail, setPaywallOpen]);
  openUpgradeRef.current = openUpgrade;
  /** Configurar IA (chave própria) é recurso pago: no grátis leva aos planos. */
  const openKeys = useCallback(() => {
    if (accessSessionRef.current?.free) { openUpgrade('keys'); return; }
    setKeysOpen(true);
  }, [openUpgrade]);
  // O portão vale a partir deste render: funções de IA consultam o módulo.
  setPaidFeatureGate({ blocked: accessFree, onBlocked: openUpgrade });
  useEffect(() => () => setPaidFeatureGate({ blocked: false }), []);

  const handleSyncCloud = useCallback(() => {
    if (accessSessionRef.current?.free) {
      openUpgrade('cloud');
      return;
    }
    if (!access?.active) {
      toast('Entre na conta para sincronizar seus projetos.', 'warning', 4500);
      return;
    }
    return syncProjectLibrary('sync');
  }, [access?.active, syncProjectLibrary, toast, openUpgrade]);

  /** Fechar a página de assinatura sem assinar: segue no grátis, no mesmo lugar. */
  const continueOnFreePlan = useCallback(() => {
    takeUpgradeReturn(readDataOwner()); // não houve saída: o retorno guardado perde a função
    setLoginHint('');
    setUpgradeFeature('');
    setPaywallOpen(false);
  }, [setLoginHint, setPaywallOpen]);

  // Volta do checkout (ou de um checkout cancelado): reabre o projeto e o card
  // que estavam abertos quando a pessoa foi para a assinatura. Uma vez por carga.
  const upgradeReturnDoneRef = useRef(false);
  useEffect(() => {
    if (upgradeReturnDoneRef.current || !accountLibraryReady || !canUseStudio
      || paywallOpen || landingOpen || access.status === 'loading') return;
    upgradeReturnDoneRef.current = true;
    const target = takeUpgradeReturn(readDataOwner());
    if (!target || !(libraryPersistRef.current || []).some((entry) => entry.id === target.docId)) return;
    const paid = !!accessSessionRef.current?.active;
    void Promise.resolve(openDocRef.current?.(target.docId)).then((opened) => {
      if (opened === false) return;
      setShellView('project');
      const total = (libraryPersistRef.current || []).find((entry) => entry.id === target.docId)?.doc?.slides?.length || 1;
      setActiveIdx(Math.max(0, Math.min(target.slideIndex, total - 1)));
      if (paid) toast('Assinatura ativa. Você voltou ao projeto em que estava.', 'success', 6000);
    }).catch(() => { /* o projeto continua na biblioteca */ });
  }, [accountLibraryReady, canUseStudio, paywallOpen, landingOpen, access.status, setShellView, toast]);
  // Auto-push na nuvem ~4s após uma edição real, inclusive durante outro envio.
  const cloudAutoPushSkipFirstRef = useRef(true);
  const scheduleCloudAutoPush = useCallback(({ immediate = false } = {}) => {
    if (!accessSessionRef.current?.active || !accountLibraryReadyRef.current
      || areAccountDataWritesLocked() || (PROJECTS_V2 && !cloudAutoPushSnapshot().dirty)) return;
    if (cloudAutoPushTimerRef.current) clearTimeout(cloudAutoPushTimerRef.current);
    cloudAutoPushTimerRef.current = setTimeout(() => {
      cloudAutoPushTimerRef.current = null;
      if (areAccountDataWritesLocked()) return;
      if (cloudSyncInFlightRef.current) {
        cloudAutoPushAfterFlightRef.current = true;
        return;
      }
      if (PROJECTS_V2 && !cloudAutoPushSnapshot().dirty) return;
      void syncProjectLibrary('auto');
    }, immediate ? 0 : 4_000);
  }, [cloudAutoPushSnapshot, syncProjectLibrary]);
  cloudAutoPushScheduleRef.current = scheduleCloudAutoPush;
  useEffect(() => {
    if (!access?.active || !accountLibraryReady) {
      if (PROJECTS_V2 && cloudAutoPushTimerRef.current) clearTimeout(cloudAutoPushTimerRef.current);
      return undefined;
    }
    if (PROJECTS_V2) {
      const { key, dirty } = cloudAutoPushSnapshot();
      if (!key) return undefined;
      const decision = decideCloudAutoPush({
        key, lastKey: cloudAutoPushLastKeyRef.current, dirty,
        inFlight: cloudSyncInFlightRef.current,
      });
      cloudAutoPushLastKeyRef.current = decision.lastKey;
      if (!dirty && cloudAutoPushTimerRef.current) {
        clearTimeout(cloudAutoPushTimerRef.current);
        cloudAutoPushTimerRef.current = null;
      }
      if (decision.defer) cloudAutoPushAfterFlightRef.current = true;
      if (decision.schedule) scheduleCloudAutoPush();
      return undefined;
    }
    if (cloudSyncBusy) return undefined;
    if (cloudAutoPushSkipFirstRef.current) {
      cloudAutoPushSkipFirstRef.current = false;
      return undefined;
    }
    if (areAccountDataWritesLocked()) return undefined;
    if (cloudAutoPushTimerRef.current) clearTimeout(cloudAutoPushTimerRef.current);
    const controller = new AbortController();
    cloudAutoPushTimerRef.current = setTimeout(() => {
      Promise.resolve(librarySync)
        .then(async ({ pushLibraryToCloudBestEffort }) => {
          if (controller.signal.aborted || areAccountDataWritesLocked() || cloudSyncInFlightRef.current) return;
          await stopCloudAutoPush();
          if (controller.signal.aborted || areAccountDataWritesLocked() || cloudSyncInFlightRef.current) return;
          const pending = flushPersistRef.current({ returnSnapshot: true });
          const task = { controller, promise: pushLibraryToCloudBestEffort(12_000, {
            snapshot: pending.snapshot, signal: controller.signal,
          }) };
          cloudAutoPushRef.current = task;
          setAutoSaveBusy(true);
          try {
            const result = await task.promise;
            if (!controller.signal.aborted && result?.ok && !result.assetsFailed && !result.assetsMissing) {
              acknowledgeCloudSave(pending.snapshot);
            } else if (!controller.signal.aborted) {
              setCloudUnsaved(true);
              if (!legacySyncWarningShownRef.current) {
                legacySyncWarningShownRef.current = true;
                toast('A conta não confirmou esta edição. O projeto está salvo neste aparelho; use Salvar para tentar novamente.', 'error', 0);
              }
            }
          } finally {
            setAutoSaveBusy(false);
            if (cloudAutoPushRef.current === task) cloudAutoPushRef.current = null;
          }
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          setCloudUnsaved(true);
          if (!legacySyncWarningShownRef.current) {
            legacySyncWarningShownRef.current = true;
            toast('A sincronização falhou. O projeto está salvo neste aparelho; use Salvar para tentar novamente.', 'error', 0);
          }
        });
    }, 4_000);
    return () => {
      controller.abort();
      if (cloudAutoPushTimerRef.current) clearTimeout(cloudAutoPushTimerRef.current);
    };
  }, [library, libraryFolders, brandRoster, activeDocId, activeBrandId, profileRevision, doc,
    access?.active, accountLibraryReady, PROJECTS_V2 ? null : cloudSyncBusy,
    stopCloudAutoPush, cloudAutoPushSnapshot, scheduleCloudAutoPush, toast]);
  useEffect(() => {
    if (!PROJECTS_V2) return undefined;
    const retryWhenOnline = () => cloudAutoPushScheduleRef.current?.();
    window.addEventListener('online', retryWhenOnline);
    return () => {
      window.removeEventListener('online', retryWhenOnline);
      if (cloudAutoPushTimerRef.current) clearTimeout(cloudAutoPushTimerRef.current);
    };
  }, []);
  const [tourOpen, setTourOpen] = useState(false);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  /** Índice do card cuja legenda está aberta no painel (null = fechado). */
  const [captionEditorIdx, setCaptionEditorIdx] = useState(null);
  const [loginMode, setLoginMode] = useState('login');
  const [brandsOpen, setBrandsOpen] = useState(false);
  const [imgPrompt, setImgPrompt] = useState({ open:false, mode:null, defaultValue:'' });
  const [replaceCardsPrompt, setReplaceCardsPrompt] = useState(null);
  // Roteiro em revisão: confirmação antes de descartá-lo por uma escolha nova.
  const [planDiscardPrompt, setPlanDiscardPrompt] = useState(null);
  const [imageCropOpen, setImageCropOpen] = useState(false);
  const [photoPositionOpen, setPhotoPositionOpen] = useState(false);
  const { aiSettings, setAISettings, openaiKey, anthropicKey } = useAiSettings();
  // Biblioteca de hooks aprovados (B2)
  const [hookLibrary, setHookLibrary] = useState(() => lsGet(SK.hookLibrary, []));
  // FASE 2 Narrative OS: Sistema de Modos (Criador/Diretor/Studio).
  // Default Criador até a sessão estar resolvida — evita herdar o modo do
  // utilizador anterior no mesmo browser antes do logout limpar (FE-015).
  const [appMode, setAppModeState] = useState('criador');
  const appModeHydratedRef = useRef(false);
  useEffect(() => {
    if (appModeHydratedRef.current) return;
    if (access.status === 'loading') return;
    appModeHydratedRef.current = true;
    if (!access.active) return;
    const saved = lsGet(SK.appMode, 'criador');
    if (['criador', 'diretor', 'studio'].includes(saved)) setAppModeState(saved);
  }, [access.status, access.active]);
  const setAppMode = useCallback((next) => {
    if (!['criador', 'diretor', 'studio'].includes(next)) return;
    setAppModeState(next);
    // Nunca deixe ativa uma aba que o modo recém-selecionado esconde.
    setTab((current) => (
      visibleEditorTabs(next).some(({ id }) => id === current) ? current
        : next === 'criador' ? 'ajustes' : 'home'
    ));
    lsSet(SK.appMode, next);
    trackEvent('app_mode_change', { mode: next });
  }, []);
  const creatorIdentitySnapshot = useMemo(() => ({
    name: brand.name,
    handle: brand.handle,
    bio: brand.bio,
    positioning: brand.positioning,
    defaultTone: brand.defaultTone,
    defaultAudience: brand.defaultAudience,
    signature: brand.signature,
    brandTone: brand.brandTone,
    useBrandVoice: brand.useBrandVoice !== false,
    voiceSourceUrls: brand.voiceSourceUrls,
    voiceSampleText: brand.voiceSampleText,
    voiceImageTexts: brand.voiceImageTexts,
    logo: brand.logo,
    logoImageId: brand.logoImageId,
    logoPosition: brand.logoPosition,
    logoSize: brand.logoSize,
    logoOpacity: brand.logoOpacity,
  }), [
    brand.name, brand.handle, brand.bio, brand.positioning, brand.defaultTone,
    brand.defaultAudience, brand.signature, brand.brandTone, brand.useBrandVoice,
    brand.voiceSourceUrls, brand.voiceSampleText, brand.voiceImageTexts, brand.logo, brand.logoImageId, brand.logoPosition,
    brand.logoSize, brand.logoOpacity,
  ]);
  const creatorIdentitySyncRef = useRef({ projectId: null, serialized: '' });
  const skipCreatorIdentitySyncRef = useRef(false);
  useEffect(() => {
    const projectId = activeEntry?.id || null;
    const serialized = JSON.stringify(creatorIdentitySnapshot);
    if (creatorIdentitySyncRef.current.projectId !== projectId) {
      creatorIdentitySyncRef.current = { projectId, serialized };
      return;
    }
    if (skipCreatorIdentitySyncRef.current) {
      skipCreatorIdentitySyncRef.current = false;
      creatorIdentitySyncRef.current = { projectId, serialized };
      return;
    }
    if (creatorIdentitySyncRef.current.serialized === serialized) return;
    creatorIdentitySyncRef.current = { projectId, serialized };
    if (appMode !== 'criador' || !activeBrandId || (brand.id && brand.id !== activeBrandId)) return;
    setBrandRoster((currentRoster) => {
      const index = currentRoster.findIndex((item) => item.id === activeBrandId);
      if (index < 0) return currentRoster;
      const current = currentRoster[index];
      const changed = Object.entries(creatorIdentitySnapshot).some(([key, value]) => (
        key === 'brandTone' || key === 'voiceSourceUrls' || key === 'voiceImageTexts'
          ? JSON.stringify(current[key] ?? null) !== JSON.stringify(value ?? null)
          : current[key] !== value
      ));
      if (!changed) return currentRoster;
      const identity = { ...creatorIdentitySnapshot };
      if (current.id === 'default' && defaultBrandHandleIsLeaked({ ...current, handle: identity.handle }, currentRoster)) {
        identity.handle = '';
        identity.showHandle = false;
      }
      const nextRoster = [...currentRoster];
      nextRoster[index] = hydrateBrandTextColors({
        ...current,
        ...identity,
        id: current.id,
      });
      return nextRoster;
    });
  }, [appMode, activeBrandId, activeEntry?.id, creatorIdentitySnapshot]);
  // A explicação dos modos continua disponível pela ajuda do editor.
  const [modesIntroOpen, setModesIntroOpen] = useState(false);
  // A entrada já orienta a criação. A escolha de profundidade das ferramentas
  // fica no editor; não interrompe a primeira visita com outro onboarding.
  // Identidade estável: como props inline, entravam nas deps do layout effect do
  // tour e realimentavam o ciclo render → effect → setState → render (React #185).
  const tourEnterEditor = useCallback(() => setShellView('project'), [setShellView]);
  const tourPrepareRefsStep = useCallback(() => {
    openGenerationSetup('carrossel');
  }, [openGenerationSetup]);
  const closeModesIntro = useCallback(() => {
    setModesIntroOpen(false);
    try { localStorage.setItem(SK.modesIntro, '1'); } catch { /* */ }
  }, []);
  useEffect(() => {
    lsSet(SK.hookLibrary, hookLibrary);
    if (PROJECTS_V2) queueMicrotask(() => cloudAutoPushScheduleRef.current?.());
  }, [hookLibrary]);
  // ── IMAGENS — bytes em IndexedDB, object URL em runtime ─────────────────────
  // O documento guarda `bgImageId`; `bgImage` é recriado a cada load. Também
  // migramos aqui as data URLs de projetos antigos: ficavam no localStorage e
  // eram apagadas quando a quota enchia.
  // Mapa id → object URL. NÃO é um marcador de "já feito": no boot o
  // `history.reset` troca o documento depois de o patch entrar, logo a hidratação
  // tem de poder repetir-se. Com o mapa, repetir é de graça (sem ler o disco).
  const imagemUrlsRef = useRef(new Map());
  const legacyBrandLogoJobsRef = useRef(new Set());
  useEffect(() => {
    const targets = (brandRoster || []).filter((profile) => (
      !profile?.logoImageId
      && typeof profile?.logo === 'string'
      && profile.logo.startsWith('data:image/png;base64,')
    ));
    for (const profile of targets) {
      const portableLogo = profile.logo;
      const jobKey = `${profile.id || 'sem-id'}:${portableLogo.length}:${portableLogo.slice(-24)}`;
      if (legacyBrandLogoJobsRef.current.has(jobKey)) continue;
      legacyBrandLogoJobsRef.current.add(jobKey);
      (async () => {
        const blob = dataUrlParaBlob(portableLogo);
        if (!blob) return;
        const stored = await storeSlideLogo(blob);
        if (!stored.logoImageId) return; // PNG já persistível no documento; não repetir a mesma migração.
        imagemUrlsRef.current.set(stored.logoImageId, stored.logoImage);
        setBrandRoster((current) => current.map((item) => (
          item?.id === profile.id && item.logo === portableLogo && !item.logoImageId
            ? { ...item, logo: stored.logoImage, logoImageId: stored.logoImageId }
            : item
        )));
        history.setSilent((current) => {
          if (
            current.brand?.id !== profile.id
            || current.brand?.logo !== portableLogo
            || current.brand?.logoImageId
          ) return current;
          skipCreatorIdentitySyncRef.current = true;
          return {
            ...current,
            brand: {
              ...current.brand,
              logo: stored.logoImage,
              logoImageId: stored.logoImageId,
            },
          };
        });
      })().catch(() => {}).finally(() => {
        legacyBrandLogoJobsRef.current.delete(jobKey);
      });
    }
  }, [brandRoster, history.setSilent]);

  useEffect(() => {
    const projectId = activeEntry?.id;
    const portableLogo = typeof brand.logo === 'string' ? brand.logo : '';
    const rosterWillMigrate = (brandRoster || []).some((profile) => (
      profile?.id === brand.id
      && !profile.logoImageId
      && profile.logo === portableLogo
    ));
    if (
      rosterWillMigrate
      || brand.logoImageId
      || !portableLogo.startsWith('data:image/png;base64,')
    ) return undefined;
    let cancelled = false;
    (async () => {
      const blob = dataUrlParaBlob(portableLogo);
      if (!blob) return;
      const stored = await storeSlideLogo(blob);
      if (!stored.logoImageId) return;
      if (cancelled || activeProjectRef.current !== projectId) {
        URL.revokeObjectURL(stored.logoImage);
        return;
      }
      history.setSilent((current) => {
        if (current.brand?.logo !== portableLogo || current.brand?.logoImageId) {
          URL.revokeObjectURL(stored.logoImage);
          return current;
        }
        skipCreatorIdentitySyncRef.current = true;
        imagemUrlsRef.current.set(stored.logoImageId, stored.logoImage);
        return {
          ...current,
          brand: {
            ...current.brand,
            logo: stored.logoImage,
            logoImageId: stored.logoImageId,
          },
        };
      });
    })().catch(() => {});
    return () => { cancelled = true; };
  }, [activeEntry?.id, brand.id, brand.logo, brand.logoImageId, brandRoster, history.setSilent]);

  useEffect(() => {
    const projectId = activeEntry?.id;
    // A logo do kit é uma biblioteca por projeto e só vira padrão global
    // quando a marca aponta para ela. Isto mantém “aplicar neste card” isolado.
    // O fallback migra apenas o formato antigo, que guardava ID no kit e a
    // mesma imagem em base64 na marca.
    const logoImageId = brand.logoImageId;
    if (!logoImageId || (brand.logo && String(brand.logo).startsWith('blob:'))) return undefined;
    let cancelled = false;
    (async () => {
      let url = imagemUrlsRef.current.get(logoImageId);
      if (!url) {
        const entry = await imageGet(logoImageId);
        if (!entry?.blob) return;
        url = URL.createObjectURL(entry.blob);
        imagemUrlsRef.current.set(logoImageId, url);
      }
      if (cancelled || activeProjectRef.current !== projectId) return;
      history.setSilent((current) => {
        const currentId = current.brand?.logoImageId;
        if (currentId !== logoImageId || current.brand?.logo === url) return current;
        skipCreatorIdentitySyncRef.current = true;
        return {
          ...current,
          brand: { ...current.brand, logo: url, logoImageId },
        };
      });
    })().catch(() => {});
    return () => { cancelled = true; };
  }, [activeEntry?.id, brand.logo, brand.logoImageId, history.setSilent]);

  useEffect(() => {
    let cancelled = false;
    const targets = slides.filter(sl => sl.logoImageId && !sl.logoImage);
    if (!targets.length) return;
    Promise.all(targets.map(async sl => {
      let url = imagemUrlsRef.current.get(sl.logoImageId);
      if (!url) {
        const entry = await imageGet(sl.logoImageId);
        if (!entry?.blob) return null;
        url = URL.createObjectURL(entry.blob);
        imagemUrlsRef.current.set(sl.logoImageId, url);
      }
      return { id: sl.id, imageId: sl.logoImageId, url };
    })).then(patches => {
      if (cancelled || !patches.some(Boolean)) return;
      history.setSilent(d => {
        let changed = false;
        const next = d.slides.map(sl => {
          const patch = patches.find(p => p?.id === sl.id && p.imageId === sl.logoImageId);
          if (!patch || sl.logoImage) return sl;
          changed = true;
          return { ...sl, logoImage: patch.url };
        });
        return changed ? { ...d, slides: next } : d;
      });
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [slides, activeEntry?.id, history.setSilent]);

  // Direção de arte, parte 4: a arte de fundo do deck vive no IndexedDB como as
  // fotos; o documento guarda só o id. Sem os bytes, a página fica na cor base.
  useEffect(() => {
    let cancelled = false;
    const ids = [...new Set(slides.filter(sl => sl.presentationArtImageId && !sl.presentationArtImage).map(sl => sl.presentationArtImageId))];
    if (!ids.length) return undefined;
    Promise.all(ids.map(async (id) => {
      let url = imagemUrlsRef.current.get(id);
      if (!url) {
        const entry = await imageGet(id).catch(() => null);
        if (!entry?.blob) return null;
        url = URL.createObjectURL(entry.blob);
        imagemUrlsRef.current.set(id, url);
      }
      return [id, url];
    })).then((pairs) => {
      const urls = new Map(pairs.filter(Boolean));
      if (cancelled || !urls.size) return;
      history.setSilent((d) => {
        let changed = false;
        const next = (d.slides || []).map((sl) => {
          const url = sl.presentationArtImageId && !sl.presentationArtImage ? urls.get(sl.presentationArtImageId) : null;
          if (!url) return sl;
          changed = true;
          return { ...sl, presentationArtImage: url };
        });
        return changed ? { ...d, slides: next } : d;
      });
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [slides, activeEntry?.id, history.setSilent]);

  // Fotos extras do card (09/12): o documento guarda só o imageId; o endereço
  // de uso é refeito do IndexedDB ao abrir o projeto.
  useEffect(() => {
    let cancelled = false;
    const ids = [...new Set(slides.flatMap(cardPhotosToHydrate))];
    if (!ids.length) return undefined;
    Promise.all(ids.map(async (id) => {
      let url = imagemUrlsRef.current.get(id);
      if (!url) {
        const entry = await imageGet(id).catch(() => null);
        if (!entry?.blob) return null;
        url = URL.createObjectURL(entry.blob);
        imagemUrlsRef.current.set(id, url);
      }
      return [id, url];
    })).then((pairs) => {
      const urls = new Map(pairs.filter(Boolean));
      if (cancelled || !urls.size) return;
      history.setSilent((d) => {
        let changed = false;
        const next = (d.slides || []).map((sl) => {
          const hydrated = applyCardPhotoUrls(sl, urls);
          if (hydrated !== sl) changed = true;
          return hydrated;
        });
        return changed ? { ...d, slides: next } : d;
      });
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [slides, activeEntry?.id, history.setSilent]);

  useEffect(() => {
    let cancelado = false;
    (async () => {
      const alvo = (slidesLiveRef.current || []).map((sl) => ({ sl, id: sl.id }));
      const paraMigrar = alvo.filter(({ sl }) => typeof sl.bgImage === 'string' && sl.bgImage.startsWith('data:') && !sl.bgImageId);
      // O asset da nuvem será carregado depois do boot. Não tratar o ID de
      // outro navegador como uma falha local nem reabrir o cache para 23 cards.
      const paraHidratar = alvo.filter(({ sl }) => sl.bgImageId && !sl.bgImage
        && !sl.bgImageFailed && !(PROJECTS_V2 && sl.bgImageAssetId));
      if (!paraMigrar.length && !paraHidratar.length) return;

      const patches = [];
      for (const { sl, id } of paraMigrar) {
        try {
          const patch = await guardarImagemDoSlide(sl.bgImage);
          if (patch.bgImageId) {
            imagemUrlsRef.current.set(patch.bgImageId, patch.bgImage);
            patches.push({ id, expectedImageId: null, expectedSource: sl.bgImage, patch });
          }
        } catch (e) { console.warn('[imagem] migração falhou:', e?.message || e); }
      }
      const imageReadErrors = [];
      await Promise.all(paraHidratar.map(async ({ sl, id }) => {
        const cache = imagemUrlsRef.current.get(sl.bgImageId);
        if (cache) {
          patches.push({ id, expectedImageId: sl.bgImageId, patch: { bgImage: cache, bgImageFailed: false, bgImageError: null } });
          return;
        }
        try {
          const entry = await Promise.race([
            imageGet(sl.bgImageId),
            new Promise((_, reject) => setTimeout(() => reject(new Error('hydrate timeout')), 8_000)),
          ]);
          if (entry?.blob) {
            const url = URL.createObjectURL(entry.blob);
            imagemUrlsRef.current.set(sl.bgImageId, url);
            patches.push({ id, expectedImageId: sl.bgImageId, patch: { bgImage: url, bgImageFailed: false, bgImageError: null } });
          } else {
            // Um ID sem bytes no IndexedDB deixava o slide num limbo: parecia
            // sem imagem e também era excluído do lote de reparação para sempre.
            patches.push({
              id,
              expectedImageId: sl.bgImageId,
              patch: {
                bgImage: null,
                bgImageId: null,
                bgImageFailed: true,
                bgImageError: 'stored_image_missing',
              },
            });
          }
        } catch (e) {
          imageReadErrors.push(e?.message || String(e));
          // Timeout/bloqueio: tirar do spinner eterno. O utilizador reimporta.
          patches.push({
            id,
            expectedImageId: sl.bgImageId,
            patch: {
              bgImageFailed: true,
              bgImageError: e?.message?.includes('timeout') ? 'hydrate_timeout' : 'stored_image_unavailable',
            },
          });
        }
      }));
      if (imageReadErrors.length) {
        console.warn(`[imagem] ${imageReadErrors.length} leitura(s) do cache falharam:`, imageReadErrors[0]);
      }
      if (cancelado || !patches.length) return;
      // `setSilent`: hidratar não é edição do utilizador, não entra no undo.
      history.setSilent((d) => {
        const slidesAtuais = d.slides || [];
        const proximos = applyPersistedImagePatches(slidesAtuais, patches);
        return proximos === slidesAtuais ? d : { ...d, slides: proximos };
      });
    })();
    return () => { cancelado = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDocId, slides]);

  // Migra moodboards antigos sem substituir edições feitas enquanto o disco grava.
  useEffect(() => {
    const projectId = activeEntry?.id;
    const source = doc.styleKit;
    if (!(source?.refImages || []).some(r => r.dataUrl && !r.imageId) && !source?.logo?.dataUrl) return;
    let cancelled = false;
    migrateProjectReferences(source).then(migrated => {
      if (cancelled || activeProjectRef.current !== projectId) return;
      // O fallback mantém o PNG portátil; isso não é uma nova edição do kit.
      if (JSON.stringify(migrated) === JSON.stringify(source)) return;
      history.setSilent(current => current.styleKit === source ? { ...current, styleKit: migrated } : current);
    }).catch(() => toast('As referências antigas ainda não puderam ser migradas. Exporte um backup antes de limpar o navegador.', 'warning'));
    return () => { cancelled = true; };
  }, [activeEntry?.id, doc.styleKit]);

  // Referências antigas também saem do JSON. Só removemos os bytes embutidos
  // após confirmar o IndexedDB; edições feitas durante a migração prevalecem.
  const referenceMigrationsRef = useRef(new Map());
  useEffect(() => {
    if (!accountLibraryReady || areAccountDataWritesLocked()) return;
    const owner = readDataOwner();
    for (const entry of library) {
      for (const slide of entry.doc?.slides || []) {
        if (!slide.refImage?.startsWith('data:image/')) continue;
        const key = `${entry.id}:${slide.id}`;
        if (referenceMigrationsRef.current.get(key) === slide.refImage) continue;
        referenceMigrationsRef.current.set(key, slide.refImage);
        importSlideReference(slide).then(migrated => {
          if (migrated === slide || readDataOwner() !== owner || areAccountDataWritesLocked()) return;
          const patchSlide = current => current.id === slide.id && current.refImage === slide.refImage
            && current.refImageId === slide.refImageId
            ? { ...current, refImage: null, refImageId: migrated.refImageId, refImageFailed: false, refImageError: null }
            : current;
          setLibrary(current => current.map(project => project.id === entry.id
            ? { ...project, doc: { ...project.doc, slides: project.doc.slides.map(patchSlide) } }
            : project));
          if (editorSyncStateRef.current.activeDocId === entry.id) {
            history.setSilent(current => ({ ...current, slides: current.slides.map(patchSlide) }));
          }
        }).catch(() => { /* A cópia original permanece no documento. */ });
      }
    }
  }, [library, accountLibraryReady, history.setSilent]);

  // Limpeza das imagens que nenhum projeto referencia.
  // Duas passagens: cedo (após boot) e tarde (após imports/edits) — FE-011.
  useEffect(() => {
    const run = async () => {
      try {
        // Teste real 03/12: o "em uso" inclui o que outras abas gravaram e os
        // IDs vivos que elas registraram (kit do assistente, geração em curso).
        const inUse = imageIdsProtectedFromCleanup({
          library: libraryPersistRef.current,
          brands: brandRosterPersistRef.current,
          editorDoc: editorSyncStateRef.current.doc,
          vaultIds: await getAccountVaultImageIds(),
        });
        const removidas = await imageCleanupOrphans(inUse);
        if (removidas > 0) console.log(`[imagem] limpeza: ${removidas} imagem(ns) órfã(s) removida(s)`);
      } catch { /* IndexedDB indisponível */ }
    };
    const t1 = setTimeout(run, 8_000);
    const t2 = setTimeout(run, 5 * 60_000);
    return () => { clearTimeout(t1); clearTimeout(t2); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Teste real 03/12: fotos de uma geração em curso entram no documento antes
  // da biblioteca gravada. Outras abas só as enxergam por este registro.
  const editorImageIdsKey = useMemo(() => idsDeImagemEmUso([{ doc }], []).sort().join('|'), [doc]);
  useEffect(() => {
    setLiveImageIds('editor', editorImageIdsKey ? editorImageIdsKey.split('|') : []);
  }, [editorImageIdsKey]);

  // ── VÍDEOS — IndexedDB store + Map reativo de id → blob URL ──────────────────
  // videoId no slide referencia o blob no IndexedDB. Aqui criamos object URLs sob
  // demanda e revogamos no unmount. Órfãos de sessões anteriores são limpos uma
  // vez, somente depois de a biblioteca terminar de restaurar.
  const [videoUrls, setVideoUrls] = useState({}); // { [videoId]: blobUrl }
  const videoUrlsRef = useRef({});
  // IDs desvinculados nesta sessão continuam protegidos para Desfazer. Depois
  // de recarregar, o histórico já não existe e o GC pode remover o órfão.
  const videoSessionProtectedIdsRef = useRef(new Set());
  useEffect(() => registerVideoGcProtection(() => {
    const ids = new Set(videoSessionProtectedIdsRef.current);
    for (const entry of libraryPersistRef.current || []) {
      for (const slide of entry?.doc?.slides || []) if (slide?.videoId) ids.add(slide.videoId);
    }
    for (const slide of editorSyncStateRef.current?.doc?.slides || []) {
      if (slide?.videoId) ids.add(slide.videoId);
    }
    return ids;
  }), []);
  videoUrlsRef.current = videoUrls;
  // Wrapper que mantém o cache de object URLs (video-store) SINCRONIZADO com setVideoUrls.
  // Sem isso, o renderer (que lê o map module-level via getVideoUrl) ficava
  // 1 render atrás — bloco do <video> nunca disparava porque getVideoUrl
  // retornava null no primeiro render após import. useEffect só roda DEPOIS
  // do commit, então o mapa ficava stale até o próximo render espontâneo.
  const setVideoUrlsSync = useCallback((nextOrFn) => {
    setVideoUrls(prev => {
      const next = typeof nextOrFn === 'function' ? nextOrFn(prev) : nextOrFn;
      setVideoUrlMap(next);
      videoUrlsRef.current = next;
      return next;
    });
  }, []);
  // Defesa em profundidade: mesmo se algo escapar, useEffect garante sync.
  useEffect(() => { setVideoUrlMap(videoUrls); }, [videoUrls]);
  // Refetch URLs sempre que algum slide aponta pra videoId que não temos URL gerada
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const idsInUse = (library || []).flatMap(e => (e.doc?.slides || []).map(s => s.videoId).filter(Boolean));
      const uniqIds = [...new Set(idsInUse)];
      const missing = uniqIds.filter(id => !videoUrlsRef.current[id]);
      if (missing.length === 0) return;
      const newUrls = { ...videoUrlsRef.current };
      for (const id of missing) {
        try {
          const entry = await videoGet(id);
          if (cancelled) return;
          if (entry?.blob) {
            newUrls[id] = URL.createObjectURL(entry.blob);
          }
        } catch (err) {
          console.warn(`[video] falha ao carregar ${id}:`, err.message);
        }
      }
      if (!cancelled) setVideoUrlsSync(newUrls);
    })();
    return () => { cancelled = true; };
  }, [library, setVideoUrlsSync]);
  // Limpa apenas depois de a biblioteca da conta estar restaurada. Além de
  // todos os projetos, protege o documento ativo e qualquer vídeo removido ou
  // substituído nesta sessão (ainda alcançável por Desfazer).
  useEffect(() => {
    if (!accountLibraryReady) return undefined;
    // A partir daqui o restore terminou: tudo o que estava referenciado neste
    // instante pertence ao histórico inicial da sessão e precisa sobreviver a
    // exclusões/gerações que ainda possam ser desfeitas. O GC abaixo remove
    // somente órfãos que já chegaram órfãos a este boot.
    for (const entry of libraryPersistRef.current || []) {
      for (const item of entry?.doc?.slides || []) {
        if (item?.videoId) videoSessionProtectedIdsRef.current.add(item.videoId);
      }
    }
    for (const item of editorSyncStateRef.current.doc?.slides || []) {
      if (item?.videoId) videoSessionProtectedIdsRef.current.add(item.videoId);
    }
    const run = async () => {
      try {
        const keep = new Set(videoSessionProtectedIdsRef.current);
        for (const entry of libraryPersistRef.current || []) {
          for (const item of entry?.doc?.slides || []) if (item?.videoId) keep.add(item.videoId);
        }
        for (const item of editorSyncStateRef.current.doc?.slides || []) if (item?.videoId) keep.add(item.videoId);
        let removedIds = [];
        const removed = await videoCleanupOrphans([...keep], {
          onRemovedIds: (ids) => { removedIds = ids; },
        });
        if (removed > 0 && removedIds.length) {
          setVideoUrlsSync((previous) => {
            const next = { ...previous };
            for (const id of removedIds) {
              const url = next[id];
              if (url) {
                try { URL.revokeObjectURL(url); } catch { /* */ }
              }
              delete next[id];
            }
            return next;
          });
        }
        if (removed > 0) console.log(`[video] limpeza: ${removed} vídeo(s) órfão(s) removido(s)`);
      } catch { /* IndexedDB indisponível */ }
    };
    const initial = setTimeout(run, 8_000);
    return () => { clearTimeout(initial); };
  }, [accountLibraryReady, setVideoUrlsSync]);
  // Revogar todas as object URLs quando o componente desmonta (raro mas correto)
  useEffect(() => () => {
    Object.values(videoUrlsRef.current).forEach(url => {
      try { URL.revokeObjectURL(url); } catch { /* */ }
    });
    imagemUrlsRef.current.forEach((url) => {
      try { URL.revokeObjectURL(url); } catch { /* */ }
    });
  }, []);
  // Últimos args passados a handleGenerate — permite remix com tom alternativo sem reabrir modal (B1)
  const lastGenerateArgsRef = useRef(null);
  const [hasLastGenerate, setHasLastGenerate] = useState(false);
  useEffect(() => {
    try { localStorage.setItem(SK.previewGrid, showPreviewAlignGrid ? '1' : '0'); } catch { /* */ }
  }, [showPreviewAlignGrid]);
  // Ref para cancelar loops de geração de imagem órfãos (race-condition guard)
  const imgGenAbortRef = useRef(null);
  const generationRef = useRef(null);
  const slideImgGenIdsRef = useRef(new Set());
  const [slideImgGenBusy, setSlideImgGenBusy] = useState({});
  // Progresso da geração (texto + imagens) — exibido como barra fixa enquanto roda
  const [genProgress, setGenProgress] = useState(null); // null | { phase, current, total, label }
  // Importação manual é independente da IA: cancelar uma não pode abortar a outra.
  const [importProgress, setImportProgress] = useState(null);
  const [creationPreviewSlides, setCreationPreviewSlides] = useState([]);
  const [creationPreviewPhase, setCreationPreviewPhase] = useState('draft');
  const [creationPreviewPlan, setCreationPreviewPlan] = useState(null);
  const [creationPreviewCompletedCount, setCreationPreviewCompletedCount] = useState(0);
  const [creationPreviewTotalCount, setCreationPreviewTotalCount] = useState(0);
  const [generationPreviewContext, setGenerationPreviewContext] = useState(null);
  /** Cancela import de fotos em curso (lote / foto única). */
  const importAbortRef = useRef(null);
  // O drawer mobile e a sidebar desktop desmontam ao mudar a largura da tela.
  // Mantém o pedido no editor para não perdê-lo ao girar o celular/cancelar.
  const [quickPrompt, setQuickPrompt] = useState('');
  const quickPromptCardScript = useMemo(() => (
    activeProductKind === 'carrossel'
      ? (() => {
          const candidate = parseExplicitCardScript(quickPrompt) || parseExplicitCardScript(material?.content);
          return canAutoApplyExplicitCardScript(candidate) ? candidate : null;
        })()
      : null
  ), [activeProductKind, material?.content, quickPrompt]);
  const cancelGeneration = useCallback(() => {
    if (imgGenAbortRef.current) imgGenAbortRef.current.cancelled = true;
    if (creationValidatedDraftRef.current?.job === generationRef.current) {
      creationValidatedDraftRef.current.cancelled = true;
    }
    generationRef.current?.cancel();
    cancelAllAIGeneration();
    generationRef.current = null;
    setGenProgress(null);
    // Keep the read-only preview available after cancellation. It is still
    // marked unreviewed and has never replaced the saved document.
    slideImgGenIdsRef.current.clear();
    setSlideImgGenBusy({});
    setAnalyzingBrandTone(false);
    setRefining(false);
    setGenCaption(false);
    toast('Operação cancelada. O que já foi concluído foi mantido.', 'info');
  }, [toast]);
  const cancelImport = useCallback(() => {
    if (importAbortRef.current) importAbortRef.current.cancelled = true;
    importAbortRef.current = null;
    setImportProgress(null);
    toast('Importação cancelada. As fotos já aplicadas foram mantidas.', 'info');
  }, [toast]);
  useEffect(() => {
    setQuickPrompt(
      typeof activeEntry?.doc?.quickPromptDraft === 'string'
        ? activeEntry.doc.quickPromptDraft
        : '',
    );
    lastGenerateArgsRef.current = null;
    setHasLastGenerate(false);
    return () => {
      generationRef.current?.cancel();
      generationRef.current = null;
      if (imgGenAbortRef.current) imgGenAbortRef.current.cancelled = true;
      if (importAbortRef.current) importAbortRef.current.cancelled = true;
      importAbortRef.current = null;
      cancelAllAIGeneration();
      setGenProgress(null);
      setImportProgress(null);
    };
  }, [activeEntry?.id]);
  useEffect(() => {
    const projectId = activeEntry?.id;
    if (!projectId) return undefined;
    const timer = window.setTimeout(() => {
      if (activeProjectRef.current !== projectId) return;
      history.setSilent((current) => (
        (current.quickPromptDraft || '') === quickPrompt
          ? current
          : { ...current, quickPromptDraft: quickPrompt }
      ));
    }, 220);
    return () => window.clearTimeout(timer);
  }, [activeEntry?.id, history.setSilent, quickPrompt]);

  const [serverStatus, setServerStatus] = useState({ anthropic:false, openai:false, dev:false });
  const selectedTextProvider = aiSettings.textProvider;
  const selectedImageKeyProvider = aiSettings.imageProvider === 'zai' ? 'zai' : 'openai';
  const useOwnImageKey = !!aiSettings.useOwnImageKey;
  const hasByokImageKey =
    !!aiSettings.keys[selectedImageKeyProvider]?.trim() ||
    (selectedImageKeyProvider === 'openai' && IS_LOCAL_DEV && serverStatus.openai);
  const imageGenerationAvailability = useMemo(
    () => imageGenerationAccess({ access, useOwnImageKey, hasByokImageKey }),
    [access, useOwnImageKey, hasByokImageKey],
  );
  // Nome legado (`hasOpenAI`): pode gerar imagem (plataforma ou BYOK avançado).
  const hasOpenAI = imageGenerationAvailability.canGenerate;
  const hasAnthropic = !!anthropicKey;
  // Texto incluso no plano = Z.ai no servidor. Assinante não precisa de chave.
  const hasAnyAI =
    !!access.active
    || !!access.billingDisabled
    || !!aiSettings.keys[selectedTextProvider]
    || (selectedTextProvider === 'openai' && IS_LOCAL_DEV && serverStatus.openai)
    || (selectedTextProvider === 'zai');
  const [niche, setNiche] = useState('');
  useEffect(() => {
    // Nicho pertence ao briefing do projeto aberto. Limpar também é essencial:
    // sem isso, um projeto vazio herdava silenciosamente o nicho anterior.
    setNiche(String(activeEntry?.doc?.editorialContext?.niche || ''));
  }, [activeEntry?.id]);

  // A visita guiada é aberta pela Ajuda; nunca interrompe criação ou digitação.
  const tourScheduledRef = useRef(false);
  useEffect(() => {
    if (!PROJECTS_V2 || !accountLibraryReady || !activeDocId) return undefined;
    let cancelled = false;
    const check = async () => {
      if (cancelled || cloudSyncInFlightRef.current || getAIGenerationCount() > 0 || document.visibilityState === 'hidden') return;
      const known = v2VersionsRef.current.get(activeDocId);
      const expectedOwnerId = accessSessionRef.current?.customerId;
      if (!Number.isSafeInteger(known) || !expectedOwnerId) return;
      try {
        const { getProject } = projectClient;
        const remote = await getProject(activeDocId, { expectedOwnerId });
        if (cancelled || !remote) return;
        const remoteVersion = Number(remote.version);
        if (remoteVersion > known) {
          setRemoteProjectNotice((current) => (current?.kind === 'copy' ? current : { kind: 'newer' }));
        } else if (remoteVersion === known) {
          setRemoteProjectNotice((current) => (current?.kind === 'newer' ? null : current));
        }
      } catch { /* a verificação só oferece o botão de atualizar */ }
    };
    const onFocus = () => { check(); };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    const timer = window.setInterval(check, 20000);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
      window.clearInterval(timer);
    };
  }, [accountLibraryReady, activeDocId]);
  const [prefilledTopic, setPrefilledTopic] = useState('');
  const [refining, setRefining] = useState(false);
  const [genCaption, setGenCaption] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState({ current:0, total:0 });
  const [vw, setVw] = useState(typeof window !== 'undefined' ? window.innerWidth : 1024);
  const [vh, setVh] = useState(typeof window !== 'undefined' ? window.innerHeight : 768);
  const fileInputRef = useRef(null);
  const batchPhotoInputRef = useRef(null);
  const photoZoneInputRef = useRef(null);
  const photoZoneTargetIdxRef = useRef(null);
  const refImageInputRef = useRef(null);
  const refImageReplaceKeyRef = useRef(null);
  const videoFileInputRef = useRef(null);
  const refImageTargetIdxRef = useRef(null);
  const referenceUploadRef = useRef(0);
  const slideRefs = useRef({});
  const lastForeignWriteWarningRef = useRef(0);

  // Escuta eventos de quota do localStorage — disparados por lsSet quando o storage enche
  useEffect(() => {
    const onQuotaWarning  = (e) => toast(e.detail, 'warn', 8000);
    const onForeignWriteBlocked = () => {
      const now = Date.now();
      if (now - lastForeignWriteWarningRef.current < 10_000) return;
      lastForeignWriteWarningRef.current = now;
      toast('Outra aba está atualizando seus projetos. Esta alteração não foi salva; volte à aba mais recente antes de continuar.', 'warning', 8_000);
    };
    let warningId;
    // QA-2411: com assinatura, uma vez por sessão; o texto diz o que fazer em cada plano.
    const onQuotaExceeded = () => {
      const free = !!accessSessionRef.current?.free;
      if (shouldShowQuotaNotice({ free })) warningId = toast(quotaExceededMessage({ free }), 'error', 0);
    };
    const onQuotaRecovered = () => { if (warningId) dismissToast(warningId); };
    window.addEventListener('vc:quota-warning',  onQuotaWarning);
    window.addEventListener('vc:quota-exceeded', onQuotaExceeded);
    window.addEventListener('vc:quota-recovered', onQuotaRecovered);
    window.addEventListener('vc:account-write-blocked', onForeignWriteBlocked);
    return () => {
      window.removeEventListener('vc:quota-warning',  onQuotaWarning);
      window.removeEventListener('vc:quota-exceeded', onQuotaExceeded);
      window.removeEventListener('vc:quota-recovered', onQuotaRecovered);
      window.removeEventListener('vc:account-write-blocked', onForeignWriteBlocked);
    };
  }, [toast, dismissToast]);

  // Cancela loops de imagem em voo quando o componente desmonta
  useEffect(() => {
    return () => {
      if (imgGenAbortRef.current) imgGenAbortRef.current.cancelled = true;
    };
  }, []);

  // Inject global styles + Google Fonts para todas as famílias do FontPicker
  useEffect(() => {
    // CSS tokens / reset
    const style = document.createElement('style');
    style.id = 'vc-global-styles';
    style.textContent = GLOBAL_STYLE;
    if (!document.getElementById('vc-global-styles')) document.head.appendChild(style);

    // Google Fonts — cobre todos os itens de TITLE_FONTS e BODY_FONTS.
    // Usar <link> em vez de @import evita bloqueio de render e é mais rápido.
    const FONTS_URL =
      'https://fonts.googleapis.com/css2?' +
      'family=Abril+Fatface&' +
      'family=Anton&' +
      'family=Archivo:wght@400;500;600;700;800&' +
      'family=Archivo+Black&' +
      'family=Barlow+Condensed:wght@400;500;600;700&' +
      'family=Bebas+Neue&' +
      'family=Big+Shoulders+Display:wght@400;500;600;700;800;900&' +
      'family=Bodoni+Moda:wght@400;500;600;700&' +
      'family=Bricolage+Grotesque:wght@300;400;500;600;700&' +
      'family=Cormorant:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400&' +
      'family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;0,600;0,700;1,300;1,400&' +
      'family=Crimson+Text:ital,wght@0,400;0,600;0,700;1,400;1,600&' +
      'family=DM+Sans:wght@300;400;500;600;700&' +
      'family=DM+Mono:wght@300;400;500&' +
      'family=DM+Serif+Display&' +
      'family=EB+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,400&' +
      'family=Familjen+Grotesk:wght@400;500;600;700&' +
      'family=Figtree:wght@300;400;500;600;700&' +
      'family=Fraunces:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400&' +
      'family=Funnel+Display:wght@300;400;500;600;700&' +
      'family=Gloock&' +
      'family=IBM+Plex+Mono:wght@300;400;500;600;700&' +
      'family=IBM+Plex+Sans:wght@300;400;500;600;700&' +
      'family=IBM+Plex+Sans+Condensed:wght@300;400;500;600;700&' +
      'family=IBM+Plex+Serif:wght@300;400;500;600;700&' +
      'family=Instrument+Serif:ital@0;1&' +
      'family=Inter:wght@300;400;500;600;700&' +
      'family=Inter+Tight:wght@300;400;500;600;700&' +
      'family=Italiana&' +
      'family=JetBrains+Mono:wght@400;500;600;700&' +
      'family=Jost:wght@300;400;500;600;700&' +
      'family=Libre+Caslon+Display&' +
      'family=Libre+Franklin:wght@300;400;500;600;700&' +
      'family=Lilita+One&' +
      'family=Major+Mono+Display&' +
      'family=Manrope:wght@300;400;500;600;700&' +
      'family=Montserrat:wght@300;400;500;600;700&' +
      'family=Newsreader:wght@300;400;500;600;700&' +
      'family=Oswald:wght@300;400;500;600;700&' +
      'family=Outfit:wght@300;400;500;600;700&' +
      'family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;1,400;1,700&' +
      'family=Plus+Jakarta+Sans:wght@300;400;500;600;700&' +
      'family=Poppins:wght@300;400;500;600;700&' +
      'family=Raleway:wght@300;400;500;600;700&' +
      'family=Righteous&' +
      'family=Rubik:wght@300;400;500;600;700&' +
      'family=Sora:wght@300;400;500;600;700&' +
      'family=Source+Sans+3:wght@300;400;500;600;700&' +
      'family=Source+Serif+4:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400&' +
      'family=Space+Grotesk:wght@300;400;500;600;700&' +
      'family=Space+Mono:wght@400;700&' +
      'family=Spectral:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400&' +
      'family=Syne:wght@400;500;600;700;800&' +
      'family=Unbounded:wght@300;400;500;600;700&' +
      'family=Urbanist:wght@300;400;500;600;700&' +
      'family=Work+Sans:wght@300;400;500;600;700&' +
      'family=Yeseva+One&' +
      'display=swap';

    if (!document.getElementById('vc-google-fonts')) {
      const mkLink = (attrs) => {
        const el = document.createElement('link');
        Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
        return el;
      };
      document.head.appendChild(mkLink({ rel:'preconnect', href:'https://fonts.googleapis.com' }));
      document.head.appendChild(mkLink({ rel:'preconnect', href:'https://fonts.gstatic.com', crossorigin:'' }));
      document.head.appendChild(mkLink({ id:'vc-google-fonts', rel:'stylesheet', href:FONTS_URL }));
    }
    // Faces locais da biblioteca: mesma tipografia no Studio e no export,
    // inclusive pesos variáveis como Fraunces 380, sem folha CSS tardia.
    ensurePresentationFonts(document);

    return () => {
      const s = document.getElementById('vc-global-styles'); if (s) s.remove();
      const f = document.getElementById('vc-google-fonts');  if (f) f.remove();
      document.getElementById('vc-presentation-fonts')?.remove();
    };
  }, []);

  // Fontes de ficheiro (.woff2 / .ttf / …) injetadas por perfil — cards + pré-visualizações
  useEffect(() => {
    const id = 'vc-custom-brand-fonts';
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement('style');
      el.id = id;
      document.head.appendChild(el);
    }
    const rules = [];
    const push = (b) => {
      if (!b?.id) return;
      if (b.customTitleFont?.dataUrl && b.customTitleFont?.format) {
        const u = JSON.stringify(b.customTitleFont.dataUrl);
        rules.push(
          `@font-face{font-family:'${vcCustomTitleFace(b.id)}';src:url(${u}) format('${b.customTitleFont.format}');font-display:swap;}`,
        );
      }
      if (b.customBodyFont?.dataUrl && b.customBodyFont?.format) {
        const u = JSON.stringify(b.customBodyFont.dataUrl);
        rules.push(
          `@font-face{font-family:'${vcCustomBodyFace(b.id)}';src:url(${u}) format('${b.customBodyFont.format}');font-display:swap;}`,
        );
      }
    };
    push(brand);
    (brandRoster || []).forEach(push);
    el.textContent = rules.join('\n');
  }, [brand, brandRoster]);

  useEffect(() => {
    const onResize = () => { setVw(window.innerWidth); setVh(window.innerHeight); };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Detecta quais providers o servidor já tem configurados (.env.local)
  // pra que DALL·E e fallback OpenAI funcionem mesmo sem chave colada na UI.
  useEffect(() => {
    let alive = true;
    getServerStatus().then(s => { if (alive) setServerStatus(s); });
    return () => { alive = false; };
  }, []);

  // Prompt assíncrono via modal (substitui window.prompt — mobile-friendly e a11y)
  const promptResolveRef = useRef(null);
  const askPrompt = useCallback((opts) => new Promise((resolve) => {
    promptResolveRef.current = resolve;
    setImgPrompt({ open:true, ...opts });
  }), []);
  askPromptRef.current = askPrompt;
  const closeImgPrompt = useCallback(() => {
    promptResolveRef.current?.(null);
    promptResolveRef.current = null;
    setImgPrompt({ open:false, mode:null, defaultValue:'' });
  }, []);
  const confirmImgPrompt = useCallback((value) => {
    promptResolveRef.current?.(value);
    promptResolveRef.current = null;
    setImgPrompt({ open:false, mode:null, defaultValue:'' });
  }, []);

  const isMobile = vw < 768;
  /* Celular deitado (iPhone em paisagem: 844×390, 932×430): largura de
     desktop e altura de ~400 px. Cabeçalho em duas linhas, faixa de
     contexto, abas, miniaturas e zoom somavam a altura inteira e o card não
     aparecia. Aqui as barras secundárias ficam recolhidas atrás do botão
     "Ferramentas"; o topo vira uma linha com Gerar, Desfazer e formato. */
  const shortLandscape = !isMobile && vh <= 500 && vw > vh;
  const [landscapeBarsOpen, setLandscapeBarsOpen] = useState(false);
  const landscapeCompact = shortLandscape && !landscapeBarsOpen;
  /* A assinatura tem proporção natural: as ferramentas descem antes de
     comprimir a marca ou sobrepor Salvar e Projetos. */
  /* Abaixo de 1800 px o histórico (com "Desfazer" escrito, 27/11) e o
     formato descem para a 2ª linha; em uma linha só, o lado direito
     empurrava Salvar sobre Projetos e o nome do projeto sumia. */
  const headerTight = !isMobile && vw < 1800 && !landscapeCompact;
  /* Abaixo de 1536 px saem do topo o atalho Projetos e o estado de gravação. */
  const headerNarrow = !isMobile && vw < 1536;
  /* <1000px: some o atalho "Projetos" do header (o rodapé já tem um igual). */
  const headerVeryTight = !isMobile && vw < 1000;
  const f = FORMATS[fmt] || FORMATS.carrossel;
  const [mobileBoardHeight, setMobileBoardHeight] = useState(0);
  // Reserva da barra inferior fixa; com a linha de atalhos ela fica mais alta.
  const mobileBoardBottom = MOBILE_BOARD_BOTTOM + (isMobile && appMode !== 'criador' ? MOBILE_NAV_SHORTCUTS_ROW : 0);
  useLayoutEffect(() => {
    if (!isMobile && !shortLandscape) return undefined;
    const root = boardScrollRef.current;
    if (!root) return undefined;
    const measure = () => setMobileBoardHeight(root.clientHeight);
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(root);
    return () => observer?.disconnect();
  }, [isMobile, shortLandscape, landscapeBarsOpen, shellView, accountLibraryReady, activeDocId]);
  const { zoom: canvasZoom, changeZoom } = useCanvasZoom(boardScrollRef, `${activeDocId}:${fmt}:${shellView}:${isMobile}:${accountLibraryReady}`);
  const previewBaseScale = useMemo(() => {
    if (isMobile) {
      // Card grande (João, 19/11): largura toda menos 12px de cada lado e, se
      // o formato for alto (Stories), cabe na altura livre do quadro — acima
      // da fila de ações do card e da barra inferior.
      const byWidth = (vw - MOBILE_BOARD_SIDE * 2) / f.w;
      const freeHeight = mobileBoardHeight - MOBILE_BOARD_TOP - MOBILE_CARD_ACTIONS - mobileBoardBottom;
      const byHeight = freeHeight > 160 ? freeHeight / f.h : byWidth;
      const base = Math.min(byWidth, byHeight, 0.92);
      return thumbQaMode ? base * 0.72 : base;
    }
    // No desktop, a apresentação é uma superfície de edição 16:9. Limitá-la à
    // mesma largura de uma miniatura 4:5 tornava texto, erros e zonas de imagem
    // praticamente ilegíveis. O alvo cresce com a área útil e mantém um limite
    // confortável para a fila horizontal.
    const targetWidth = fmt === 'apresentacao'
      ? Math.min(920, Math.max(320, (vw - 272 - 96) * 0.9))
      : 360;
    let base = Math.min(targetWidth / f.w, fmt === 'apresentacao' ? 0.5 : 0.44);
    // Celular deitado: o card cabe inteiro na altura livre do quadro (acima
    // da fila de ações do card).
    if (shortLandscape && mobileBoardHeight > 0) {
      base = Math.min(base, Math.max(120, mobileBoardHeight - LANDSCAPE_BOARD_PAD_Y * 2 - LANDSCAPE_CARD_ACTIONS) / f.h);
    }
    return thumbQaMode ? Math.min(base * 0.7, 0.28) : base;
  }, [isMobile, vw, f, fmt, thumbQaMode, mobileBoardHeight, mobileBoardBottom, shortLandscape]);
  const previewScale = previewBaseScale * canvasZoom;
  // Setas do celular fora do card: ao lado dele quando sobra espaço (Stories),
  // senão na linha de ações abaixo (João, 28/11: sobre a foto não apareciam).
  const mobileArrowsBeside = (vw - f.w * previewScale) / 2 >= MOBILE_ARROW_SIZE + 10;
  const renderMobileSlideArrow = (dir, position = {}) => (
    <button
      type="button"
      onClick={() => setActiveIdx(dir === 'prev' ? activeIdx - 1 : activeIdx + 1)}
      aria-label={dir === 'prev' ? 'Slide anterior' : 'Próximo slide'}
      data-vc-slide-arrow={dir}
      style={{
        ...position,
        width:MOBILE_ARROW_SIZE, height:MOBILE_ARROW_SIZE, borderRadius:'50%', flexShrink:0, zIndex:6,
        background:'var(--bg-card)', border:'1px solid var(--border)',
        color:'var(--text-primary)', cursor:'pointer',
        display:'flex', alignItems:'center', justifyContent:'center',
        boxShadow:'0 4px 12px rgba(0,0,0,0.35)',
      }}
    >{dir === 'prev' ? <ChevronLeft size={20}/> : <ChevronRight size={20}/>}</button>
  );

  const slide = slides[activeIdx] ?? slides[0] ?? mkSlide(1, brand);
  const formatSlides = useMemo(
    () => slides.map((item) => slideForFormatDisplay(item, fmt, doc.formatViews, creativePreset)),
    [slides, fmt, doc.formatViews, creativePreset],
  );
  const displaySlides = usePhotoFraming(formatSlides, fmt);
  const panelSlide = displaySlides[activeIdx] || displaySlides[0] || slide;
  const displayBrand = useMemo(
    () => brandForFormatDisplay(brand, fmt, doc.formatViews, creativePreset),
    [brand, fmt, doc.formatViews, creativePreset],
  );
  const empty = isDefault(slides);

  useEffect(() => {
    if (!slide.bgImage && imageCropOpen) setImageCropOpen(false);
    if (!slide.bgImage && photoPositionOpen) setPhotoPositionOpen(false);
  }, [slide.bgImage, imageCropOpen, photoPositionOpen]);

  const editorIconBtn = ({
    onClick,
    title,
    ariaLabel,
    children,
    active = false,
    tour,
    style: extraStyle = {},
  }) => (
    <button
      type="button"
      data-vc-tour={tour}
      onClick={onClick}
      title={title}
      aria-label={ariaLabel || title}
      style={{
        width: isMobile ? 40 : 34,
        height: isMobile ? 40 : 34,
        borderRadius: 9999,
        border: `1px solid ${active ? 'var(--success-border)' : 'var(--border)'}`,
        background: active ? 'var(--success-surface)' : 'var(--bg-card)',
        color: active ? 'var(--success-text)' : 'var(--text-muted)',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        transition: 'all 0.12s',
        position: 'relative',
        flexShrink: 0,
        ...extraStyle,
      }}
    >
      {children}
    </button>
  );

  const editorPillBtn = (onClick, label, Icon) => (
    <button
      type="button"
      onClick={onClick}
      style={{
        height: 34, padding: '0 12px', borderRadius: 9999,
        border: '1px solid var(--border)', background: 'var(--bg-card)',
        color: 'var(--text-primary)', cursor: 'pointer', fontSize: 12, fontWeight: 600,
        fontFamily: 'var(--font-ui)', display: 'inline-flex', alignItems: 'center', gap: 6,
        flexShrink: 0,
      }}
    >
      <Icon size={13} color="var(--text-muted)" /> {label}
    </button>
  );

  /** Conta no extremo direito — padrão SaaS (avatar/conta à direita).
      Em tablets, mantém apenas o ícone para reservar espaço ao CTA central. */
  const editorAccountNav = !isMobile && (
    <nav aria-label="Conta" style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 4 }}>
      {headerVeryTight
        ? editorIconBtn({
            onClick: () => goAccount('profile'),
            title: 'Perfil',
            children: <User size={13} />,
          })
        : editorPillBtn(() => goAccount('profile'), 'Perfil', User)}
    </nav>
  );

  /* Celular deitado: mostra ou recolhe cabeçalho completo, contexto, abas e
     miniaturas. Recolhido, o card ocupa a altura. */
  const landscapeBarsToggle = (
    <button
      type="button"
      onClick={() => setLandscapeBarsOpen(open => !open)}
      aria-expanded={landscapeBarsOpen}
      aria-label={landscapeBarsOpen ? 'Recolher ferramentas' : 'Mostrar ferramentas'}
      title={landscapeBarsOpen ? 'Recolher ferramentas e mostrar o card' : 'Mostrar abas, miniaturas, contexto e Exportar'}
      style={{
        minWidth: 44, height: 44, padding: '0 12px', borderRadius: 9999, flexShrink: 0,
        border: `1px solid ${landscapeBarsOpen ? 'var(--accent)' : 'var(--glass-border-strong, var(--border))'}`,
        background: landscapeBarsOpen ? 'var(--accent-surface)' : 'var(--bg-card)',
        color: 'var(--text-primary)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6,
        fontFamily: 'var(--font-ui)', fontSize: 13, fontWeight: 600,
      }}
    >
      <SlidersHorizontal size={15} aria-hidden="true" />
      {landscapeBarsOpen ? 'Recolher' : 'Ferramentas'}
    </button>
  );

  const editorGenerateBtn = (
    <button
      type="button"
      data-vc-tour="generate"
      onClick={() => {
        if (accessFree) { openUpgrade('text'); return; }
        if (appMode === 'criador') {
          const topic = String(quickPrompt || '').trim();
          if (!topic) {
            requestAnimationFrame(() => {
              document.querySelector('[data-vc-center-prompt], [data-vc-quick-prompt]')?.focus?.();
            });
            return;
          }
          handleQuickGenerateFromNarrativa(topic, {
            productKind: activeProductKind === 'apresentacao' ? 'apresentacao' : 'carrossel',
          });
          return;
        }
        openGenerationSetup(activeProductKind);
      }}
      aria-label={appMode === 'criador'
        ? 'Escrever o pedido e gerar'
        : `Gerar ${activeProductKind === 'apresentacao' ? 'apresentação' : 'carrossel'} com IA`}
      style={{
        height: isMobile ? 40 : 40,
        padding: isMobile || headerVeryTight ? '0 14px' : '0 20px',
        borderRadius: 9999,
        border: appMode === 'criador' ? '1px solid var(--border)' : 'none',
        cursor: 'pointer',
        background: appMode === 'criador' ? 'var(--bg-card)' : 'var(--accent)',
        color: appMode === 'criador' ? 'var(--text-primary)' : '#fff',
        fontSize: 13,
        fontWeight: 600,
        fontFamily: 'var(--font-ui)',
        letterSpacing: '-0.016em',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 7,
        flexShrink: 0,
      }}
      onMouseDown={(e) => { e.currentTarget.style.transform = 'scale(0.95)'; }}
      onMouseUp={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
    >
      <Sparkles size={14} color={appMode === 'criador' ? 'var(--accent)' : undefined} />
      {isMobile || landscapeCompact ? 'Gerar' : (appMode === 'criador' ? 'Assistente IA' : 'Gerar com IA')}
    </button>
  );

  /* Celular: desfazer/refazer ao lado das miniaturas dos cards (as duas
     linhas do topo não têm folga a 360 px). Vários avisos mandam "usar
     Desfazer" e no telefone não existe atalho de teclado. */
  const mobileHistoryGroup = (
    <HistoryButtons onUndo={history.undo} onRedo={history.redo} canUndo={history.canUndo} canRedo={history.canRedo} />
  );

  /* Histórico (desfazer/refazer) + formato de exportação. No desktop largo
     vive à direita; abaixo de 1200px desce para a 2ª linha do header. */
  const historyFormatGroup = (
    <>
        <HistoryButtons onUndo={history.undo} onRedo={history.redo} canUndo={history.canUndo} canRedo={history.canRedo} />
        <EditorFormatSelector fmt={fmt} setFmt={setFmt} layout="desktop" />
    </>
  );

  const editorHeaderActions = (
    <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 4 : 6, flexShrink: 0 }}>
      <ModeSwitcher value={appMode} onChange={setAppMode} compact={isMobile || headerVeryTight} />
      {!isMobile && activeProductKind !== 'apresentacao' && editorIconBtn({
        onClick: () => setTemplatesOpen(true),
        title: 'Templates prontos',
        children: <Layout size={13} />,
      })}
      {editorIconBtn({
        onClick: () => setLibraryOpen(true),
        title: `Biblioteca · ${library.length} projetos`,
        ariaLabel: 'Abrir biblioteca',
        tour: 'library',
        children: (
          <>
            <BookOpen size={13} />
            {library.length > 1 && (
              <span style={{
                position: 'absolute', top: -4, right: -4,
                fontSize: 8, fontWeight: 700, fontFamily: 'var(--font-mono)',
                background: 'var(--accent)', color: '#fff',
                padding: '1px 5px', borderRadius: 99, lineHeight: 1.2,
                minWidth: 14, textAlign: 'center', pointerEvents: 'none',
              }}>{library.length}</span>
            )}
          </>
        ),
      })}
      {!empty && !isMobile && editorIconBtn({
        onClick: () => setFullscreenOpen(true),
        title: 'Tela cheia (F)',
        children: <Maximize2 size={13} />,
      })}
      {!isMobile && editorIconBtn({
        onClick: () => setHelpOpen(true),
        title: 'Ajuda e atalhos',
        children: <span style={{ fontSize: 14, fontWeight: 600 }}>?</span>,
      })}
      {editorIconBtn({
        onClick: openKeys,
        title: hasAnyAI && hasOpenAI
          ? 'IA pronta · texto e imagens disponíveis'
          : (hasAnyAI ? `Texto pronto · ${imageGenerationAvailability.message}` : 'Configurar provedores de IA'),
        ariaLabel: 'Configurar IA',
        tour: 'settings',
        active: false,
        style: hasAnyAI && hasOpenAI ? { position: 'relative' } : {},
        children: (
          <>
            <Settings size={13} />
            {hasAnyAI && hasOpenAI ? (
              <span aria-hidden style={{
                position: 'absolute', top: 5, right: 5, width: 6, height: 6,
                borderRadius: 99, background: 'var(--success)',
              }} />
            ) : null}
          </>
        ),
      })}
      {!isMobile && editorIconBtn({
        onClick: () => setResearchOpen(true),
        title: 'Pesquisar nicho',
        children: <TrendingUp size={14} />,
      })}
    </div>
  );

  const updateSlide = useCallback(patch => {
    history.set((d) => {
      const next = reconcileFreeImageDocument(d, applyFormatEdit(d, activeIdx, patch));
      const before = d.slides?.[activeIdx];
      const after = next.slides?.[activeIdx];
      const mayScaleZones =
        (patch.titleSize != null || patch.subSize != null || patch.bodyAfterSize != null) &&
        !!after?.canvas?.enabled &&
        after.canvas?.zones &&
        typeof after.canvas.zones === 'object';
      if (!mayScaleZones || !before) return next;
      const cz = canvasZonesFontScalePatch(before, after);
      if (!cz) return next;
      return {
        ...next,
        slides: next.slides.map((item, i) => (i === activeIdx ? { ...item, ...cz } : item)),
      };
    });
  }, [history, activeIdx]);

  // Roda de tamanho da letra no celular (João, 28/11): com uma caixa de texto
  // selecionada, girar muda o tamanho e o card fica à vista.
  // Sem seleção ou sem card no índice (logo depois de desfazer um card novo), não há roda.
  const mobileTextWheel = isMobile && !canvasEditMode && selectedCardElement?.key && slides[activeIdx]
    && selectedCardElement.slideId === slides[activeIdx].id
    ? textSizeTarget(panelSlide, selectedCardElement.key)
    : null;
  const setMobileTextSize = (value) => { if (mobileTextWheel) updateSlide(mobileTextWheel.patch(value)); };
  const closeMobileTextWheel = () => setSelectedCardElement(null);

  const updateSlideAt = useCallback((idx, patch) => {
    history.set((d) => reconcileFreeImageDocument(d, applyFormatEdit(d, idx, patch)));
  }, [history]);

  const patchInlineTextAt = useCallback((idx, field, text) => {
    if (!field) return;
    if (field === 'presentationBlocks') {
      updateSlideAt(idx, { presentationBlocks: normalizePresentationBlocks(text) });
      return;
    }
    if (field.startsWith('ov_')) {
      setSlides(current => current.map((slide, i) => i === idx
        ? updateOverlayOnSlide(slide, field.slice(3), { text }) : slide));
      return;
    }
    updateSlideAt(idx, { [field]: text });
  }, [setSlides, updateSlideAt]);

  const createTextAreaAt = useCallback((idx, position = {}) => {
    const slide = slides[idx];
    if (!slide) return;
    if (normalizeOverlays(slide.overlays).length >= MAX_CARD_OVERLAYS) {
      toast('Este card já tem 12 elementos extras. Remova um para criar outro texto.', 'warning', 4500);
      return;
    }
    const overlay = makeTextOverlay({
      // Pelo botão, deixa o texto inicial longe do bloco principal do layout.
      y: String(slide.layout || '').startsWith('t') ? 70 : 22,
      ...position,
      color: brand.textColor || brand.titleColor,
    });
    // O blur do texto anterior pode atualizar o mesmo card neste evento.
    setSlides(current => current.map(item => item.id === slide.id
      ? addOverlayToSlide(item, overlay) : item));
    setActiveIdx(idx);
    setCanvasEditMode(false);
    setSelectedCardElement({ slideId: slide.id, key: `ov_${overlay.id}` });
    setEditingTextArea({ slideId: slide.id, overlayId: overlay.id });
    if (isMobile) setDrawerOpen(false);
  }, [slides, brand.textColor, brand.titleColor, setSlides, toast, isMobile]);

  const finishTextAreaEdit = useCallback(() => setEditingTextArea(null), []);

  /** Novo deslocamento de um elemento do card (arrasto direto na pré-visualização). */
  const patchTextBlockWidthAt = useCallback((idx, percent) => {
    const width = Math.round(Math.max(24, Math.min(92, Number(percent) || 0)));
    history.set((d) => applyFormatEdit(d, idx, { textBlockWidth: width }));
  }, [history]);

  const patchElementOffsetAt = useCallback((idx, chave, offset) => {
    history.set((d) => {
      const viewed = displaySlides[idx];
      const anchor = chave === 'photo' && viewed?.photoFraming === 'auto' && viewed.id === d.slides?.[idx]?.id
        ? { bgX: viewed.bgX, bgY: viewed.bgY } : {};
      // Logo: grava o canto desenhado junto com o deslocamento (defeitos 09/12, item 13).
      if (chave === 'logo') {
        const shown = slideForFormatDisplay(d.slides?.[idx], d.fmt, d.formatViews, d.creativePreset);
        if (shown) return applyFormatEdit(d, idx, logoDragPatch(brandForFormatDisplay(d.brand, d.fmt, d.formatViews, d.creativePreset), shown, offset));
      }
      return applyFormatEdit(d, idx, { ...anchor, elementOffsets: { [chave]: offset } });
    });
  }, [history, displaySlides]);

  /**
   * Moldura e recorte da foto direto no card (PhotoFrameEditor). `{ zone }`
   * grava a zona da foto na proporção aberta, mesmo sem a composição ligada;
   * o resto (bgX, bgY, bgZoom, bgFit) é o recorte. Cada gesto vira um passo
   * de desfazer (o histórico junta os movimentos próximos).
   */
  const patchPhotoFrameAt = useCallback((idx, patch) => {
    if (!patch || typeof patch !== 'object') return;
    history.set((d) => {
      const sl = d.slides?.[idx];
      if (!sl) return d;
      const { zone, ...rest } = patch;
      let next = d;
      if (zone && typeof zone === 'object') {
        const canvas = slideForFormatDisplay(sl, d.fmt, d.formatViews, d.creativePreset).canvas;
        if (canvas?.zones) {
          next = applyFormatEdit(next, idx, { canvas: { ...canvas, zones: { ...canvas.zones, photo: clampRect(zone) }, userEdited: true } });
        }
      }
      return Object.keys(rest).length ? applyFormatEdit(next, idx, rest) : next;
    });
  }, [history]);

  const patchCanvasZonesAt = useCallback((idx, zonePatch) => {
    history.set((d) => {
      const sl = d.slides?.[idx];
      if (!sl) return d;
      const canvas = slideForFormatDisplay(sl, d.fmt, d.formatViews, d.creativePreset).canvas;
      // Item 22 (09/12): zonas aplicadas sem a composição ligada (decks) também
      // aceitam a largura do apoio; `enabled` continua como estava.
      if (!(canvas?.enabled || canvas?.applied) || !canvas.zones) return d;
      const nextZones = { ...canvas.zones };
      for (const [k, rect] of Object.entries(zonePatch || {})) {
        if (rect && typeof rect === 'object') nextZones[k] = clampRect(rect);
      }
      // `userEdited` desliga os ajustes automáticos de zona no render: a
      // geometria que a pessoa desenhou é a que vale.
      return applyFormatEdit(d, idx, { canvas: { ...canvas, zones: nextZones, userEdited: true } });
    });
  }, [history]);

  const consumePhotoZoneFileForSlide = useCallback((slideIdx, file) => {
    if (!file) return;
    const sIdx = Math.trunc(Number(slideIdx));
    if (!Number.isFinite(sIdx) || sIdx < 0 || sIdx >= slidesLiveRef.current.length) {
      toast('Não foi possível aplicar a foto a este slide.', 'error', 4000);
      return;
    }
    // A foto manual vence apenas neste card. Jobs dos outros cards e a geração
    // de texto continuam; a guarda de identidade descarta uma resposta antiga
    // que tente voltar para este card depois da importação.
    const job = { cancelled: false };
    importAbortRef.current = job;
    setImportProgress({ phase: 'import', current: 0, total: 1, label: 'Importando a foto… 0/1' });
    void (async () => {
      try {
        if (job.cancelled) return;
        const validation = await validateImportedPhotoFile(file);
        if (!validation.valid) {
          toast(validation.message, 'error', 6000);
          return;
        }
        setImportProgress({ phase: 'import', current: 0, total: 1, label: 'Lendo a foto… 0/1' });
        const url = await vcImageFileToStorageDataUrl(file);
        if (job.cancelled) return;
        if (typeof url !== 'string' || url.length < 32) {
          toast('Não foi possível processar a imagem. Tente JPEG ou PNG.', 'error', 4500);
          return;
        }
        if (!url.startsWith('data:')) {
          toast('Formato não reconhecido após a leitura. Tente outro arquivo PNG, JPEG ou WebP.', 'error', 4500);
          return;
        }
        setImportProgress({ phase: 'import', current: 0, total: 1, label: 'Salvando a foto… 0/1' });
        let patch;
        try {
          patch = await guardarImagemDoSlide(url);
        } catch (err) {
          console.warn('[foto] IndexedDB falhou, usando memória', err);
          patch = { bgImage: url, bgImageId: null };
        }
        if (job.cancelled) return;
        if (!patch?.bgImage && !patch?.bgImageId) {
          toast('Não foi possível salvar a imagem.', 'error', 4500);
          return;
        }
        if (patch.bgImageId && patch.bgImage) {
          imagemUrlsRef.current.set(patch.bgImageId, patch.bgImage);
        }
        updateSlideAt(sIdx, automaticPhotoFramingPatch({
          ...patch,
          bgImageSource: 'imported',
          bgImageFailed: false,
          bgImageError: null,
          // Reteste 22/11: foto própria entra com escurecimento mais leve.
          overlay: ownPhotoOverlay(slidesLiveRef.current[sIdx]?.overlay),
        }, slidesLiveRef.current[sIdx]));
        setImportProgress({ phase: 'import', current: 1, total: 1, label: 'Foto importada · 1/1' });
        toast('Foto importada.', 'success', 2500);
      } catch (err) {
        if (job.cancelled) return;
        console.error('[foto]', err);
        toast(err?.message || 'Falha ao importar a foto.', 'error', 5000);
      } finally {
        if (importAbortRef.current === job) {
          importAbortRef.current = null;
          setImportProgress(null);
        }
      }
    })();
  }, [updateSlideAt, toast]);

  // Fotos extras do card (João, 09/12): além da foto principal, o card aceita
  // outras fotos soltas, uma ou várias de cada vez. Mesma validação e mesma
  // gravação da foto principal (IndexedDB, depois nuvem).
  const cardPhotoInputRef = useRef(null);
  const cardPhotoTargetRef = useRef(0);
  const openCardPhotoPicker = useCallback((slideIdx) => {
    const room = cardPhotoRoom(slidesLiveRef.current[slideIdx]);
    if (!room) {
      toast(`Este ${activeProductKind === 'apresentacao' ? 'slide' : 'card'} já tem o máximo de fotos e elementos.`, 'warning', 4000);
      return;
    }
    cardPhotoTargetRef.current = slideIdx;
    cardPhotoInputRef.current?.click();
  }, [toast, activeProductKind]);
  const addCardPhotos = useCallback(async (slideIdx, files) => {
    const list = Array.from(files || []).filter(Boolean);
    const sIdx = Math.trunc(Number(slideIdx));
    if (!list.length || !Number.isFinite(sIdx) || !slidesLiveRef.current[sIdx]) return;
    const room = cardPhotoRoom(slidesLiveRef.current[sIdx]);
    const take = list.slice(0, room);
    if (list.length > take.length) {
      toast(`Cabem mais ${room} ${room === 1 ? 'foto' : 'fotos'} neste card; ${list.length - take.length} ficaram de fora.`, 'warning', 5000);
    }
    const added = [];
    for (let i = 0; i < take.length; i += 1) {
      const file = take[i];
      setImportProgress({ phase: 'import', current: i, total: take.length, label: `Adicionando fotos… ${i}/${take.length}` });
      try {
        const validation = await validateImportedPhotoFile(file);
        if (!validation.valid) { toast(validation.message, 'error', 6000); continue; }
        const url = await vcImageFileToStorageDataUrl(file);
        if (typeof url !== 'string' || !url.startsWith('data:')) {
          toast('Não foi possível processar a imagem. Tente JPEG ou PNG.', 'error', 4500);
          continue;
        }
        const aspect = await new Promise((resolve) => {
          const img = new Image();
          img.onload = () => resolve(img.naturalWidth ? img.naturalHeight / img.naturalWidth : 1);
          img.onerror = () => resolve(1);
          img.src = url;
        });
        let saved;
        try { saved = await guardarImagemDoSlide(url); }
        catch { saved = { bgImage: url, bgImageId: null }; }
        if (!saved?.bgImage && !saved?.bgImageId) continue;
        if (saved.bgImageId && saved.bgImage) imagemUrlsRef.current.set(saved.bgImageId, saved.bgImage);
        const existing = cardPhotoOverlays(slidesLiveRef.current[sIdx]).length;
        added.push(makePhotoOverlay({ imageSrc: saved.bgImage || url, imageId: saved.bgImageId, aspect, order: existing + added.length }));
      } catch (err) {
        console.error('[foto extra]', err);
        toast(err?.message || 'Falha ao adicionar a foto.', 'error', 5000);
      }
    }
    setImportProgress(null);
    if (!added.length) return;
    const current = slidesLiveRef.current[sIdx];
    let next = current;
    for (const overlay of added) next = addOverlayToSlide(next, overlay);
    updateSlideAt(sIdx, { overlays: next.overlays, elementsUnlocked: true });
    setActiveIdx(sIdx);
    setSelectedCardElement({ slideId: current.id, key: `ov_${added[added.length - 1].id}` });
    toast(added.length === 1 ? 'Foto adicionada. Arraste para posicionar.' : `${added.length} fotos adicionadas. Arraste para posicionar.`, 'success', 3000);
  }, [toast, updateSlideAt]);

  const handlePhotoZoneNativeFile = useCallback((slideIdx, e) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    consumePhotoZoneFileForSlide(slideIdx, file);
  }, [consumePhotoZoneFileForSlide]);

  const preparePhotoZoneImportTarget = useCallback((idx) => {
    if (idx == null || !Number.isFinite(Number(idx))) return;
    const slideIdx = Math.trunc(Number(idx));
    photoZoneTargetIdxRef.current = slideIdx;
    const el = photoZoneInputRef.current;
    if (!el) return;
    el.setAttribute('data-vc-photo-zone-idx', String(slideIdx));
    el.value = '';
  }, []);

  const openPhotoZoneImport = useCallback((idx) => {
    preparePhotoZoneImportTarget(idx);
    try {
      photoZoneInputRef.current?.click();
    } catch (_) { /* ignore */ }
  }, [preparePhotoZoneImportTarget]);

  const handlePhotoZoneBgFile = useCallback((e) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    const fromAttr = input.getAttribute('data-vc-photo-zone-idx');
    let idx =
      fromAttr != null && fromAttr !== ''
        ? Number(fromAttr)
        : photoZoneTargetIdxRef.current;
    photoZoneTargetIdxRef.current = null;
    input.removeAttribute('data-vc-photo-zone-idx');
    input.value = '';
    if (!file || idx == null || !Number.isFinite(idx)) return;
    consumePhotoZoneFileForSlide(Math.trunc(idx), file);
  }, [consumePhotoZoneFileForSlide]);

  // Importar vídeo no slide ativo — guarda blob no IndexedDB, atualiza slide.videoId
  const importVideoToActiveSlide = useCallback(async (file) => {
    if (!file) return;
    const videoValidation = validateVideoFile(file);
    if (!videoValidation.valid) {
      toast(videoValidation.message, 'error', 6000);
      return;
    }
    const MAX_BYTES = 60 * 1024 * 1024; // 60MB — Safari iOS quebra acima disso
    if (file.size > MAX_BYTES) {
      toast(`Vídeo grande demais (${(file.size / 1024 / 1024).toFixed(1)} MB). Limite: 60 MB. Comprima antes (CapCut, HandBrake).`, 'error', 6000);
      return;
    }
    const targetProjectId = activeProjectRef.current;
    const targetSlide = slidesLiveRef.current?.[activeIdx];
    if (!targetProjectId || !targetSlide?.id) return;
    const targetSlideId = targetSlide.id;
    const expectedImageIdentity = slideImageIdentity(targetSlide);
    const expectedVideoId = targetSlide.videoId || null;
    if (expectedVideoId) videoSessionProtectedIdsRef.current.add(expectedVideoId);
    try {
      const id = newVideoId();
      // Um arquivo criado nesta sessão pode deixar de aparecer no documento por
      // uma exclusão ainda reversível. Só o próximo boot pode considerá-lo órfão.
      videoSessionProtectedIdsRef.current.add(id);
      await videoPut(id, file, { mime: videoValidation.mime, name: file.name });
      const liveTarget = activeProjectRef.current === targetProjectId
        ? slidesLiveRef.current?.find((slide) => slide.id === targetSlideId)
        : null;
      if (
        !liveTarget
        || slideImageIdentity(liveTarget) !== expectedImageIdentity
        || (liveTarget.videoId || null) !== expectedVideoId
      ) {
        videoDelete(id).catch(() => {});
        return;
      }
      // Cria object URL imediato pra render rápido. Sync = mapa module-level
      // atualiza ANTES do próximo render (não fica 1 ciclo atrás).
      const url = URL.createObjectURL(file);
      setVideoUrlsSync(prev => ({ ...prev, [id]: url }));
      // Atualiza slide: limpa bgImage (mutual exclusion), seta videoId
      let patchApplied = false;
      setSlides((prev) => {
        if (activeProjectRef.current !== targetProjectId) return prev;
        const current = prev.find((slide) => slide.id === targetSlideId);
        if (!current || (current.videoId || null) !== expectedVideoId) return prev;
        const next = applySlidePatchIfImageCurrent(prev, {
          id: targetSlideId,
          expectedImageIdentity,
          patch: {
            videoId: id,
            videoMime: videoValidation.mime,
            videoName: file.name,
            bgImage: null,
            bgImageId: null,
            bgImageFailed: false,
            bgImageError: null,
            bgImageSource: null,
          },
        });
        if (next !== prev) patchApplied = true;
        return next;
      });
      // O updater acima pode ser descartado se o utilizador trocar de projeto,
      // slide, imagem ou vídeo enquanto o IndexedDB conclui a escrita. Espere o
      // commit do React e só então remova o vídeo anterior. Assim uma corrida
      // nunca deixa o documento apontando para um blob que já foi apagado.
      await new Promise((resolve) => {
        const schedule = typeof requestAnimationFrame === 'function'
          ? requestAnimationFrame
          : (callback) => setTimeout(callback, 0);
        schedule(() => schedule(resolve));
      });
      if (!patchApplied) {
        videoDelete(id).catch(() => {});
        setVideoUrlsSync((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
        try { URL.revokeObjectURL(url); } catch { /* */ }
        return;
      }

      // Um vídeo pode ser partilhado por cards duplicados e o snapshot anterior
      // continua no histórico de Desfazer. Não apague nem revogue `oldId` aqui:
      // desvincular o card é reversível, enquanto remover o Blob não é. A limpeza
      // explícita de órfãos só pode acontecer depois de considerar todos os
      // projetos e snapshots protegidos.
      const usage = await videoStorageUsage().catch(() => null);
      const usageNote = usage ? ` · uso total ${usage.totalMB.toFixed(1)} MB / ${usage.count} vídeos` : '';
      toast(`Vídeo importado (${(file.size / 1024 / 1024).toFixed(1)} MB)${usageNote}`, 'success', 4000);
      trackEvent('video_imported', { size_mb: String(Math.round(file.size / 1024 / 1024)), mime: file.type || 'unknown' });
    } catch (e) {
      console.error('[video] erro ao importar:', e);
      toast(`Erro ao importar vídeo: ${e.message}`, 'error', 6000);
    }
  }, [activeIdx, setSlides, toast]);

  // Remover vídeo do slide ativo desvincula apenas o card. O Blob pode pertencer
  // a outro card duplicado e também precisa sobreviver ao Desfazer.
  const removeVideoFromActiveSlide = useCallback(() => {
    const slide = slides[activeIdx];
    const oldId = slide?.videoId;
    if (!oldId) return;
    videoSessionProtectedIdsRef.current.add(oldId);
    updateSlide({ videoId: null, videoMime: null, videoName: null });
    toast('Vídeo removido do card. Use Desfazer para recuperar.', 'info');
  }, [activeIdx, slides, updateSlide, toast]);

  const handleImportTextApply = useCallback((parsed) => {
    const isPresentation = activeProductKind === 'apresentacao';
    const { slides: next, created, updated, confirmationRequired } = applyImportedTextToSlides(
      slidesLiveRef.current,
      parsed,
      mkSlide,
      brand,
      { isPresentation },
    );
    if (confirmationRequired) {
      toast('Confirme no importador que cada bloco deve virar um card.', 'warning', 6000);
      return false;
    }
    setSlides(next);
    // LEGENDA global do documento → caption do post; legendas por página ficam em slide.caption
    if (parsed?.caption) setCaption(parsed.caption);
    const perCard = (parsed?.cards || []).filter((c) => String(c.caption || '').trim()).length;
    setActiveIdx(0);
    toast(
      `Texto importado: ${updated} ${isPresentation ? 'slide' : 'card'}${updated === 1 ? '' : 's'}${created ? ` · ${created} novo${created === 1 ? '' : 's'}` : ''}${perCard ? ` · ${perCard} legenda${perCard === 1 ? '' : 's'} nos cards` : ''}${parsed?.caption ? ' · legenda do post' : ''}.`,
      'success',
      5000,
    );
    trackEvent('import_text_apply', {
      cards: String(parsed?.cards?.length || 0),
      created: String(created),
    });
    return true;
  }, [activeProductKind, brand, setCaption, setSlides, toast]);

  const handleTeamShareLinked = useCallback((meta) => {
    const shareCode = meta?.code || '';
    const shareProjectId = meta?.projectId || '';
    const shareRevision = meta?.revision ?? 0;
    const shareUpdatedAt = meta?.updatedAt ?? Date.now();
    history.set((d) => ({
      ...d,
      shareCode: shareCode || d.shareCode || '',
      shareProjectId: shareProjectId || d.shareProjectId || '',
      shareRevision: shareRevision || d.shareRevision || 0,
      shareUpdatedAt,
    }));
    const current = editorSyncStateRef.current;
    if (!current?.activeDocId || !current.doc) return;
    const nextDoc = {
      ...current.doc,
      shareCode: shareCode || current.doc.shareCode || '',
      shareProjectId: shareProjectId || current.doc.shareProjectId || '',
      shareRevision: shareRevision || current.doc.shareRevision || 0,
      shareUpdatedAt,
    };
    editorSyncStateRef.current = { ...current, doc: nextDoc };
    libraryPersistRef.current = (libraryPersistRef.current || []).map((entry) => (
      entry.id === current.activeDocId ? { ...entry, doc: nextDoc, updatedAt: Date.now() } : entry
    ));
    setLibrary(libraryPersistRef.current);
  }, [history]);

  const queueProjectForAccount = useCallback(async (entry) => {
    if (!PROJECTS_V2 || !entry?.id) return;
    const owner = readDataOwner();
    if (!owner || v2ObservedOwnerRef.current !== owner || readDataOwner() !== owner) return;
    const { prepareProjectCloudPayload } = projectCloudSync;
    const outbox = projectOutbox;
    const prepared = await prepareProjectCloudPayload(entry, {
      snapshot: { library: libraryPersistRef.current || [] },
      ownerId: owner,
      isCurrent: () => readDataOwner() === owner,
    });
    if (readDataOwner() !== owner) return;
    await outbox.queueProjectPut(owner, prepared.entry, {
      baseVersion: v2VersionsRef.current.get(entry.id) ?? 0,
      assets: prepared.assets,
    });
  }, []);

  const handleTeamDocPulled = useCallback(async (payload) => {
    if (!payload?.doc || typeof payload.doc !== 'object') return;
    // FE-09: o destino é o projeto aberto quando a pessoa pediu para receber.
    const targetDocId = activeDocId;
    const { hydrateSharedDocImages, teamShareDocumentsDiffer } = await import('./src/utils/project-share.js');
    if (!isSameOpenProject(targetDocId, editorSyncStateRef.current?.activeDocId)) return { cancelled: true };
    const localDoc = editorSyncStateRef.current?.doc || history.state;
    if (teamShareDocumentsDiffer(localDoc, payload.doc)
      && typeof window !== 'undefined'
      && !window.confirm(
        'A versão da equipe está diferente deste projeto. Receber agora substituirá suas alterações locais e limpará o histórico de Desfazer. Deseja continuar?',
      )) {
      return { cancelled: true };
    }
    const hydrated = await hydrateSharedDocImages(payload.doc, { code: payload.code });
    const shaped = ensureDocShape({
      ...hydrated,
      shareCode: payload.code || hydrated.shareCode || '',
      shareProjectId: payload.projectId || hydrated.shareProjectId || '',
      shareRevision: payload.revision ?? hydrated.shareRevision ?? 0,
      shareUpdatedAt: payload.updatedAt ?? Date.now(),
    });
    // Durante o download das fotos a pessoa pode ter aberto outro projeto. O
    // recebido vai para a entrada de origem; o editor só muda se ela continua aberta.
    const destination = teamPullDestination({ targetDocId, activeDocId: editorSyncStateRef.current?.activeDocId });
    if (destination.applyToEditor) {
      history.reset(shaped);
      const currentEditor = editorSyncStateRef.current;
      editorSyncStateRef.current = {
        ...(currentEditor || {}),
        activeDocId: targetDocId,
        doc: shaped,
      };
    }
    libraryPersistRef.current = (libraryPersistRef.current || []).map((entry) => (
      entry.id === destination.entryId ? { ...entry, doc: shaped, updatedAt: Date.now() } : entry
    ));
    setLibrary(libraryPersistRef.current);
    const current = libraryPersistRef.current.find((entry) => entry.id === destination.entryId);
    let queued = true;
    if (current) {
      try {
        await queueProjectForAccount({ ...current, doc: shaped, updatedAt: Date.now() });
      } catch {
        queued = false;
      }
    }
    if (destination.applyToEditor) setActiveIdx(0);
    const failed = (shaped.slides || []).filter((slide) => slide.bgImageFailed).length;
    return { failed, queued };
  }, [activeDocId, history, queueProjectForAccount]);

  /** Entrar / link ?share=: cria projeto na lib ou reabre o que já tem o mesmo código. */
  const handleTeamShareJoined = useCallback(async (payload, { isCurrent = () => true } = {}) => {
    if (!payload?.doc || typeof payload.doc !== 'object' || !Array.isArray(payload.doc.slides) || !payload.doc.slides.length) {
      throw new Error('O link da equipe não retornou um projeto válido. Peça um novo link à equipe.');
    }
    const { hydrateSharedDocImages, normalizeShareCode, resolveTeamShareJoin } = await import('./src/utils/project-share.js');
    const hydrated = await hydrateSharedDocImages(payload.doc, { code: payload.code });
    if (!isCurrent()) return false;
    const code = normalizeShareCode(payload.code || hydrated.shareCode || '');
    const shaped = ensureDocShape({
      ...hydrated,
      shareCode: code || hydrated.shareCode || '',
      shareProjectId: payload.projectId || hydrated.shareProjectId || '',
      shareRevision: payload.revision ?? hydrated.shareRevision ?? 0,
      shareUpdatedAt: payload.updatedAt ?? Date.now(),
    });
    const name = String(payload.name || '').trim() || 'Projeto da equipe';
    // React may defer a state updater. Build from the live snapshot before
    // scheduling it, so opening/queueing never depends on updater side effects.
    const current = editorSyncStateRef.current;
    const flushed = (libraryPersistRef.current || []).map((entry) => (
      entry.id === current?.activeDocId && current.doc
        ? { ...entry, doc: current.doc, updatedAt: Date.now() }
        : entry
    ));
    const existing = code
      ? flushed.find((entry) => normalizeShareCode(entry.doc?.shareCode) === code)
      : null;
    // GB-02: o projeto local pode ter edições que ainda não foram enviadas.
    // Mesma pergunta do "Receber alterações"; sem o sim, nada é substituído.
    const joinMode = resolveTeamShareJoin({
      existingDoc: existing?.doc,
      remoteDoc: payload.doc,
      confirmReplace: () => typeof window === 'undefined' || window.confirm(
        'Este projeto da equipe já está na sua biblioteca e está diferente da versão publicada. Trazer a versão da equipe substituirá suas alterações locais e limpará o histórico de Desfazer.\n\nOK substitui pela versão da equipe. Cancelar abre o seu projeto como está.',
      ),
    });
    if (joinMode === 'keep-local') {
      openDocLocal(existing.id);
      toast('Abrimos o seu projeto como estava; nada foi substituído. Para trazer a versão da equipe, use "Receber alterações da equipe".', 'info', 8000);
      return { keptLocal: true };
    }
    const created = !existing;
    const queuedEntry = existing
      ? { ...existing, doc: shaped, name: existing.name || name, updatedAt: Date.now() }
      : mkLibEntry(shaped, name);
    const targetId = queuedEntry.id;
    const nextLibrary = existing
      ? flushed.map((entry) => entry.id === targetId ? queuedEntry : entry)
      : [queuedEntry, ...flushed];
    libraryPersistRef.current = nextLibrary;
    editorSyncStateRef.current = { ...current, activeDocId: targetId, doc: shaped };
    setLibrary(nextLibrary);
    history.reset(shaped);
    setActiveDocId(targetId);
    setShellView('project');
    setLibraryOpen(false);
    setActiveIdx(0);
    let queued = true;
    try { await queueProjectForAccount(queuedEntry); }
    catch { queued = false; }
    if (!isCurrent()) return false;
    const withPhoto = (shaped.slides || []).filter((s) => s.bgImage || s.bgImageId).length;
    const failed = (shaped.slides || []).filter((slide) => slide.bgImageFailed).length;
    if (!queued) {
      toast('Projeto aberto neste editor. A fila da conta não confirmou. Salve para enviar.', 'warning', 6000);
    } else {
      toast(
        created
          ? `Projeto da equipe adicionado à biblioteca${withPhoto ? ` · ${withPhoto} imagem${withPhoto === 1 ? '' : 'ns'}` : ''}${failed ? `. ${failed} foto${failed === 1 ? '' : 's'} não chegou${failed === 1 ? '' : 'ram'}.` : '.'}`
          : `Projeto da equipe atualizado${withPhoto ? ` · ${withPhoto} imagem${withPhoto === 1 ? '' : 'ns'}` : ''}${failed ? `. ${failed} foto${failed === 1 ? '' : 's'} não chegou${failed === 1 ? '' : 'ram'}.` : '.'}`,
        failed ? 'warning' : 'success',
        5000,
      );
    }
    trackEvent('team_share_joined', { created: created ? '1' : '0' });
    return true;
  }, [history.reset, openDocLocal, queueProjectForAccount, toast]);

  // Link ?share=CÓDIGO (stash sobrevive ao login Google): entra e abre o projeto.
  const shareInviteInFlight = useRef(null);
  const shareInviteHandlersRef = useRef(null);
  shareInviteHandlersRef.current = { handleTeamShareJoined, enterStudio, toast };
  useEffect(() => {
    // Wait for account restoration so a late pull cannot replace the invite.
    if (!accessActive || !accountLibraryReady) return undefined;
    let cancelled = false;
    let flight = null;
    const owner = readDataOwner();
    const isCurrent = () => !cancelled
      && accessSessionRef.current?.active
      && accessSessionRef.current?.customerId === access.customerId
      && accessSessionRef.current?.email === access.email
      && readDataOwner() === owner;
    (async () => {
      const {
        captureShareInviteFromLocation,
        consumePendingShareCode,
        joinProjectShare,
        readShareCodeFromSearch,
      } = await import('./src/utils/project-share.js');
      if (!isCurrent()) return;
      if (new URLSearchParams(window.location.search).has('share') && !readShareCodeFromSearch(window.location.search)) {
        shareInviteHandlersRef.current.toast('O link da equipe está incompleto. Peça à equipe o link completo do projeto.', 'error', 8000);
        return;
      }
      const code = captureShareInviteFromLocation();
      if (!code || shareInviteInFlight.current) return;
      flight = { code };
      shareInviteInFlight.current = flight;
      try {
        shareInviteHandlersRef.current.enterStudio();
        shareInviteHandlersRef.current.toast('Abrindo projeto da equipe…', 'info', 8000);
        const res = await joinProjectShare(code);
        if (!isCurrent()) return;
        const opened = await shareInviteHandlersRef.current.handleTeamShareJoined(res, { isCurrent });
        if (opened && isCurrent()) consumePendingShareCode(code);
      } catch (e) {
        if (isCurrent()) {
          shareInviteHandlersRef.current.toast(e?.message || 'Não foi possível abrir o link da equipe.', 'error', 8000);
        }
      } finally {
        if (shareInviteInFlight.current === flight) shareInviteInFlight.current = null;
      }
    })().catch(() => {
      if (isCurrent()) shareInviteHandlersRef.current.toast('Não foi possível abrir o link da equipe. Recarregue para tentar novamente.', 'error', 8000);
    });
    return () => {
      cancelled = true;
      if (shareInviteInFlight.current === flight) shareInviteInFlight.current = null;
    };
  }, [accessActive, access.customerId, access.email, accountLibraryReady]);

  const handleBatchPhotos = useCallback((e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;

    // A importação em lote altera apenas os cards correspondentes. As guardas
    // por identidade impedem que uma resposta antiga sobrescreva essas fotos,
    // sem cancelar texto ou imagens que pertencem aos demais cards.

    const job = { cancelled: false };
    importAbortRef.current = job;
    // FE-08: as fotos pertencem ao projeto em que a importação começou.
    const importProjectId = activeProjectRef.current;
    const total = files.length;
    setImportProgress({
      phase: 'import',
      current: 0,
      total,
      label: `Importando fotos… 0/${total}`,
    });

    const readOne = async (file) => {
      try {
        const validation = await validateImportedPhotoFile(file);
        if (!validation.valid) return { dataUrl:null, rejected:true };
        const url = await vcImageFileToStorageDataUrl(file);
        return { dataUrl:typeof url === 'string' && url.length >= 32 ? url : null, rejected:false };
      } catch {
        return { dataUrl:null, rejected:true };
      }
    };

    void (async () => {
      try {
        // Sequencial: evita saturar canvas/IDB e falhas silenciosas em lote grande.
        const urls = [];
        let rejected = 0;
        const rejectedFiles = [];
        for (let i = 0; i < files.length; i += 1) {
          if (job.cancelled) break;
          const file = files[i];
          setImportProgress({
            phase: 'import',
            current: i,
            total,
            label: `Importando fotos… ${i}/${total}`,
          });
          const read = await readOne(file);
          const dataUrl = read.dataUrl;
          if (read.rejected) {
            rejected += 1;
            rejectedFiles.push(file?.name || `arquivo ${i + 1}`);
          }
          if (job.cancelled) break;
          if (!dataUrl) {
            if (!read.rejected) {
              rejected += 1;
              rejectedFiles.push(file?.name || `arquivo ${i + 1}`);
            }
            // Mantém a relação 1 arquivo = 1 card. Se o primeiro arquivo for
            // recusado, o segundo continua pertencendo ao card 2.
            urls.push(null);
            setImportProgress({
              phase: 'import',
              current: i + 1,
              total,
              label: `Importando fotos… ${i + 1}/${total}`,
            });
            continue;
          }
          try {
            const patch = await guardarImagemDoSlide(dataUrl);
            if (patch?.bgImage || patch?.bgImageId) {
              if (patch.bgImageId && patch.bgImage) {
                imagemUrlsRef.current.set(patch.bgImageId, patch.bgImage);
              }
              urls.push({ ...patch, bgImageFailed: false, bgImageError: null });
            } else {
              urls.push({ bgImage: dataUrl, bgImageId: null, bgImageFailed: false, bgImageError: null });
            }
          } catch (err) {
            console.warn('[batch-photos] guardar falhou', err);
            urls.push({ bgImage: dataUrl, bgImageId: null, bgImageFailed: false, bgImageError: null });
          }
          setImportProgress({
            phase: 'import',
            current: i + 1,
            total,
            label: `Importando fotos… ${i + 1}/${total}`,
          });
        }

        if (job.cancelled) {
          // Trocar de projeto também marca o cancelamento; o parcial só vale
          // no projeto de origem. Aplica o que já foi lido antes do cancelamento.
          if (!isSameOpenProject(importProjectId, activeProjectRef.current)) return;
          const partial = urls.filter((p) => p && (p.bgImage || p.bgImageId));
          if (partial.length) {
            const isPresentation = activeProductKind === 'apresentacao';
            setSlidesPhotoSwap((prev) => applyBatchPhotosToSlides(prev, urls, mkSlide, brand, { isPresentation }));
            setActiveIdx(0);
            toast(`${partial.length} foto${partial.length === 1 ? '' : 's'} aplicada${partial.length === 1 ? '' : 's'} antes do cancelamento.`, 'info', 4500);
          }
          return;
        }
        if (!isSameOpenProject(importProjectId, activeProjectRef.current)) return;

        const beforeCount = slidesLiveRef.current.length;
        const isPresentation = activeProductKind === 'apresentacao';
        const validCount = urls.filter((p) => p && (p.bgImage || p.bgImageId)).length;

        if (validCount > 0) {
          setSlidesPhotoSwap((prev) => applyBatchPhotosToSlides(
            prev,
            urls,
            mkSlide,
            brand,
            { isPresentation },
          ));
        }

        const hasStoredPhoto = (candidate) => !!(candidate && (candidate.bgImage || candidate.bgImageId));
        const created = urls.slice(beforeCount).filter(hasStoredPhoto).length;
        const appliedToExisting = urls.slice(0, beforeCount).filter(hasStoredPhoto).length;
        const leftoverSlides = Math.max(0, beforeCount - appliedToExisting);
        const skippedNulls = rejected;
        const summary = summarizeBatchPhotoImport({
          applied: validCount,
          created,
          leftoverSlides,
          skippedNulls,
          rejected,
          rejectedFiles,
        });
        toast(summary.message, summary.tone, 5000);
        if (validCount > 0) setActiveIdx(0);
      } catch (err) {
        if (job.cancelled) return;
        console.error('[batch-photos]', err);
        toast(err?.message || 'Falha ao importar imagens. Use JPEG ou PNG e recarregue (Cmd+Shift+R).', 'error', 7000);
      } finally {
        if (importAbortRef.current === job) {
          importAbortRef.current = null;
          setImportProgress(null);
        }
      }
    })();
  }, [activeProductKind, brand, setSlidesPhotoSwap, toast]);

  const enableCanvasLayout = useCallback(() => {
    // Reutiliza zonas guardadas — antes repunha os defaults e perdia a foto ajustada (bug 2026-09-15).
    history.set(d => transformFormatVisuals(d, viewed => enableCanvasLayoutSlides(viewed, d.creativePreset)));
    setCanvasEditMode(true);
    // QA 24/11: o aviso leva o Desfazer, que usa o histórico e sai da edição.
    toast(...canvasLayoutEnabledToast(() => {
      history.undo();
      setCanvasEditMode(false);
    }));
  }, [history, toast]);

  const disableCanvasLayout = useCallback(() => {
    // Só sai do modo de edição: o card continua a renderizar a composição (zonas guardadas).
    history.set(d => transformFormatVisuals(d, disableCanvasLayoutSlides));
    setCanvasEditMode(false);
    toast('Edição da composição desativada — o layout ajustado fica no card.', 'info');
  }, [history, toast]);

  const autoAdjustAllSlides = useCallback(() => {
    history.set(d => transformFormatVisuals(d, viewed => autoAdjustSlides(viewed, {
      creativePreset: d.creativePreset, fmt: d.fmt,
    })));
    toast('Todos os cards foram ajustados às áreas seguras.', 'success');
  }, [history, toast]);

  const removeCanvasLayout = useCallback(() => {
    history.set(d => transformFormatVisuals(d, removeCanvasLayoutSlides));
    setCanvasEditMode(false);
    toast('Composição removida — cards voltaram ao layout padrão.', 'info');
  }, [history, toast]);

  const swapCanvasZoneContent = useCallback((toIdx, raw) => {
    let parsed;
    try {
      parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch {
      return;
    }
    const fromIdx = parsed?.slideIdx;
    const zone = parsed?.zone;
    if (!Number.isFinite(fromIdx) || typeof zone !== 'string') return;
    if (fromIdx === toIdx) return;
    setSlides((prev) => {
      const a = prev[fromIdx];
      const b = prev[toIdx];
      if (!a || !b) return prev;
      const next = [...prev];
      if (zone === 'photo') {
        const imageKeys = [
          'bgImage', 'bgImageId', 'bgImageSource', 'bgImageFailed', 'bgImageError',
          'photoFraming', 'bgFit', 'bgZoom', 'bgX', 'bgY', 'bgMirror', 'bgOpacity',
        ];
        const imagePatch = (source) => Object.fromEntries(
          imageKeys.map((key) => [key, source[key] ?? (key === 'bgImageId' ? null : undefined)]),
        );
        next[fromIdx] = { ...a, ...imagePatch(b) };
        next[toIdx] = { ...b, ...imagePatch(a) };
      } else if (zone === 'title') {
        next[fromIdx] = { ...a, title: b.title };
        next[toIdx] = { ...b, title: a.title };
      } else if (zone === 'subtitle') {
        next[fromIdx] = { ...a, subtitle: b.subtitle };
        next[toIdx] = { ...b, subtitle: a.subtitle };
      } else if (zone === 'top') {
        next[fromIdx] = { ...a, title: b.title, subtitle: b.subtitle };
        next[toIdx] = { ...b, title: a.title, subtitle: a.subtitle };
      } else if (zone === 'bottom') {
        next[fromIdx] = { ...a, bodyAfterImage: b.bodyAfterImage };
        next[toIdx] = { ...b, bodyAfterImage: a.bodyAfterImage };
      } else {
        return prev;
      }
      return next;
    });
    toast('Conteúdo da zona trocado entre os cards.', 'success');
  }, [setSlides, toast]);

  /** Replica tamanhos, espaçamento e legibilidade do card ativo para todos os slides. */
  const applyTypographyToAllCards = useCallback(() => {
    history.set((d) => {
      const src = slideForFormatDisplay(d.slides?.[activeIdx], d.fmt, d.formatViews, d.creativePreset);
      if (!src) return d;
      const patch = {
        titleSize: src.titleSize ?? 100,
        subSize: src.subSize ?? 100,
        bodyAfterSize: src.bodyAfterSize ?? src.subSize ?? 100,
        titleTracking: src.titleTracking ?? 0,
        titleLeading: src.titleLeading ?? 105,
        titleWeight: src.titleWeight ?? 800,
        titleCase: src.titleCase ?? 'normal',
        subTracking: src.subTracking ?? 0,
        subLeading: src.subLeading ?? 150,
        textShadow: src.textShadow !== false,
        textBg: !!src.textBg,
        textBgOpacity: src.textBgOpacity ?? 55,
        textInset: src.textInset ?? DEFAULT_SLIDE_TEXT_INSET,
      };
      let next = d;
      for (let i = 0; i < (d.slides || []).length; i += 1) next = applyFormatEdit(next, i, patch);
      return next;
    });
    toast('Tipografia deste card aplicada a todos os slides', 'success');
  }, [activeIdx, history, toast]);

  const applyBrandTypographyToAllSlides = useCallback(() => {
    const patch = typographyPatchFromBrand(brand);
    setSlides((list) => list.map((sl) => ({ ...sl, ...patch })));
    toast('Tipografia da marca aplicada a todos os slides.', 'success');
  }, [brand, setSlides, toast]);

  // Projetos gerados antes da correção ficaram com tudo em 100/100/100. Não
  // corrigimos sozinhos ao abrir: a pessoa decide, e é um passo de desfazer.
  const canRestoreStyleHierarchy = useMemo(() => slides.some(isFlattenedSocialSlide), [slides]);
  const restoreStyleHierarchy = useCallback(() => {
    setSlides((list) => restoreSocialCompositionTypography(list));
    toast('Hierarquia do estilo restaurada. Use Desfazer para voltar.', 'success', 4000);
  }, [setSlides, toast]);

  // A tipografia da marca chega aos slides por ação explícita (`setBrandTypography`,
  // troca de perfil, "Aplicar a todos"). Havia aqui um efeito que regravava os
  // nove campos em todos os slides a cada mudança de `brand.text*`, inclusive
  // as feitas por código: ao gravar uma geração social ele apagava a hierarquia
  // que a composição acabara de definir (R2: tudo em 100/100/100).

  const persistFullscreenPresentationAdjustDraft = useCallback((draftBySlideId) => {
    if (!draftBySlideId || typeof draftBySlideId !== 'object') return;
    setSlides((prev) =>
      prev.map((sl) => {
        if (!Object.prototype.hasOwnProperty.call(draftBySlideId, sl.id)) return sl;
        const normalized = normalizePresentationImgAdjust(draftBySlideId[sl.id]);
        const next = { ...sl };
        if (presentationAdjustIsNeutral(normalized)) delete next.presentationImgAdjust;
        else next.presentationImgAdjust = normalized;
        return next;
      }),
    );
    toast('Ajustes da foto gravados no projeto.', 'success');
  }, [setSlides, toast]);

  // IA-02: aviso antes do crédito quando o gerador do plano encurta o pedido.
  const imagePromptCutGateRef = useRef(null);
  if (!imagePromptCutGateRef.current) imagePromptCutGateRef.current = createImagePromptCutGate({ ask: message => window.confirm(message) });
  // Teste real 03/12: referência do kit ausente neste navegador não derruba a
  // geração; ela segue com as presentes e a pessoa é avisada.
  // Um lote chama isto por card: o mesmo aviso não se repete por 2 minutos.
  const missingReferenceWarningRef = useRef({ key: '', at: 0 });
  const kitWithAvailableReferences = async (kit, { warn = true } = {}) => {
    if (!kit?.refImages?.length) return kit;
    const { kit: available, missing } = await splitAvailableKitReferences(kit);
    if (missing.length && warn) {
      const key = missing.map(ref => ref.id || ref.imageId || ref.name).join('|');
      const last = missingReferenceWarningRef.current;
      if (last.key !== key || Date.now() - last.at > 120_000) {
        missingReferenceWarningRef.current = { key, at: Date.now() };
        toast(missingKitReferencesMessage(missing), 'warning', 9000);
      }
    }
    return available;
  };
  const generateSlideImageAt = useCallback(async (idx, parentSignal = null, target = null) => {
    if (accessSessionRef.current?.free) {
      openUpgradeRef.current?.('image');
      return { ok: false, reason: 'free_plan' };
    }
    const generationProjectId = target?.projectId || activeProjectRef.current;
    if (!generationProjectId || activeProjectRef.current !== generationProjectId) {
      return { ok: false, reason: 'stale_target' };
    }
    const liveSlides = slidesLiveRef.current || slides;
    const sourceSnap = target?.slideId
      ? liveSlides.find((slide) => slide.id === target.slideId)
      : (liveSlides[idx] || slides[idx]);
    if (!sourceSnap) return { ok: false, reason: 'slide_missing' };
    const slideId = sourceSnap.id;
    // A corrida de mídia acompanha o original; a direção acompanha o que
    // a pessoa vê, inclusive a saída do Livre apenas neste formato.
    const expectedImageIdentity = slideImageIdentity(sourceSnap);
    const resolvedSocialView = isFreeSocialSlide(sourceSnap);
    const snap = resolvedSocialView
      ? socialFreeImageSlide(sourceSnap, { fmt, formatViews: doc.formatViews })
      : sourceSnap;
    const queryOverride = String(target?.queryOverride || '').trim();
    // Uma escolha individual pode acrescentar foto a uma página só de texto.
    // O lote respeita photo:none; só o gesto explícito muda essa intenção.
    const explicitFreePhoto = !parentSignal && slideSkipsImageGeneration(snap);
    const recoveredImageLayout = isFreeSocialSlide(snap) && explicitFreePhoto
      ? { ...snap, ...socialFreePhotoPatch(snap, { requested: true }) }
      : freeImageGenerationSlide(snap);
    const generationSnap = queryOverride
      ? { ...recoveredImageLayout, imageQuery:queryOverride, imgMode:'dalle', ...(explicitFreePhoto ? { presentationPhotoRequested: true } : {}) }
      : { ...recoveredImageLayout, ...(explicitFreePhoto ? { presentationPhotoRequested: true } : {}) };
    if (slideImgGenIdsRef.current.has(slideId)) return { ok: false, reason: 'already_generating', slideId };

    const itemLabel = fmt === 'apresentacao' ? 'slide' : 'card';

    const imageState = slideImageGenerationState(generationSnap, imageGenerationAvailability, styleKit);
    if (!imageState.canGenerate) {
      toast(imageState.message, 'error');
      return { ok: false, reason: imageState.reason, slideId };
    }

    // QA 24/11: foto enviada só sai com confirmação e com o custo dito antes.
    // O lote (parentSignal) pula card com foto; só chega aqui card sem os bytes.
    const importedPhotoQuestion = parentSignal ? '' : importedPhotoRegenerationPrompt(snap, {
      useOwnImageKey, billingDisabled: !!access?.billingDisabled, imageQuota: access?.imageQuota, planTier: access?.tier, itemLabel,
    });
    if (importedPhotoQuestion && !window.confirm(importedPhotoQuestion)) {
      return { ok: false, reason: 'imported_photo_kept', slideId };
    }

    slideImgGenIdsRef.current.add(slideId);
    setSlideImgGenBusy(prev => ({ ...prev, [slideId]: true }));
    const job = startAIJob(parentSignal);
    try {
      const availableKit = await runAIJob(() => kitWithAvailableReferences(styleKit), job.signal);
      const resolvedRefs = await runAIJob(() => resolveImageReferences(availableKit, generationSnap.refImage, generationSnap.refImageId || generationSnap.refImageAssetId, generationSnap.imageReferences), job.signal);
      const savedReferenceVisual = referenceVisualAnalysisForSavedPlan(savedReferenceVisualPlan(doc, fmt), styleKit);
      // Diretor criativo (02/12): no Livre de apresentação com cena dirigida e
      // leitura gravada, a foto de estilo do kit não vai; o estilo vai escrito.
      // Carrossel (03/12): a mesma regra no Livre social com cena dirigida.
      const baseRefs = presentationStyleAttachments({ slide: generationSnap, baseRefs: resolvedRefs, referenceVisualAnalysis: savedReferenceVisual, fmt, formatViews: resolvedSocialView ? null : doc.formatViews });
      // MF-03: refazer uma imagem só também segura o rosto da pessoa da ficha,
      // usando a foto já gerada de um card em que ela aparece.
      // Reteste 0b1cb62 (E04): cena sem pessoa tira a pessoa da ficha e não
      // recebe a âncora; o plano é calculado mesmo sem foto de referência.
      let anchorPlan = { refImages: [], direction: '', excludeEntityIds: [] };
      if (fmt !== 'apresentacao') {
        const anchorSlide = pickPersonAnchorSlide(liveSlides, doc.visualBible, slideId);
        const anchorEntry = anchorSlide ? await imageGet(anchorSlide.bgImageId).catch(() => null) : null;
        const anchorUrl = anchorEntry?.blob ? await blobParaDataUrl(anchorEntry.blob).catch(() => null) : null;
        anchorPlan = planPersonAnchor({ visualBible: doc.visualBible, imageQuery: imageState.query, anchorUrl, refCount: baseRefs.length });
      }
      const url = await generateDALLEWithRetry(imageState.query, openaiKey, imgParams, {
        signal: job.signal,
        refImages: [...baseRefs, ...anchorPlan.refImages],
        // Estilo, anexos, âncora, ficha visual, família e enquadramento seguem
        // separados por papel; a proporção acompanha a zona real da foto.
        imageDirection: composeImageDirection({
          styleKit: availableKit, slide: generationSnap, fmt, formatViews: resolvedSocialView ? null : doc.formatViews, visualBible: doc.visualBible,
          referenceVisualAnalysis: savedReferenceVisual,
          slideDirection: imageState.extraPrompt, anchorPlan, baseReferenceCount: baseRefs.length,
          presentationPanel: fmt === 'apresentacao' && [2, 3].includes(generationSnap.presentationCompositionVersion),
          // Spec 1.1 (referência): a referência do kit vai em toda imagem; as
          // cenas dos outros slides entram no pedido para variar a cena.
          deckSlides: fmt === 'apresentacao' || isFreeSocialSlide(generationSnap) ? liveSlides : null,
          slideIndex: liveSlides.findIndex((slide) => slide.id === slideId),
        }),
        aspectRatio: imageAspectRatioForSlide(generationSnap, fmt),
        onPromptPlan: plan => imagePromptCutGateRef.current(plan, generationProjectId),
        usageContext: {
          projectId: generationProjectId,
          projectName: activeEntry?.name || '',
          cardId: slideId,
          cardNumber: idx + 1,
        },
      });
      // Bytes para o IndexedDB; no documento fica só o id (ver image-store.js).
      const patchImg = await guardarImagemDoSlide(url);
      throwIfGenerationCancelled(job.signal);
      const liveTarget = activeProjectRef.current === generationProjectId
        ? slidesLiveRef.current?.find((slide) => slide.id === slideId)
        : null;
      if (!liveTarget || slideImageIdentity(liveTarget) !== expectedImageIdentity) {
        // MOO-06: a pessoa trocou de projeto durante a geração. A imagem já foi
        // paga; vai para o card de origem no projeto de origem se a foto dele
        // não mudou, em vez de ser apagada. O autosave envia esse projeto.
        if (activeProjectRef.current !== generationProjectId && patchImg.bgImageId) {
          const storedTarget = (libraryPersistRef.current || []).find(item => item.id === generationProjectId)
            ?.doc?.slides?.find(slide => slide.id === slideId);
          const storedPatch = storedTarget && slideImageIdentity(storedTarget) === expectedImageIdentity
            ? { id: slideId, expectedImageIdentity, patch: automaticPhotoFramingPatch({
              ...patchImg, imageQuery: imageState.query, imgMode: 'dalle', bgImageFailed: false, bgImageError: null, bgImageSource: 'ai',
              ...(explicitFreePhoto ? { presentationPhotoRequested: true } : {}),
            }, storedTarget) }
            : null;
          if (storedPatch && applyFreeSlideImageToStoredProject(libraryPersistRef.current, generationProjectId, storedPatch).applied) {
            setLibrary(current => applyFreeSlideImageToStoredProject(current, generationProjectId, storedPatch).library);
            toast(`A imagem do ${itemLabel} ${idx + 1} foi guardada no projeto de origem.`, 'info', 4500);
            return { ok: true, slideId, appliedToOriginProject: true };
          }
        }
        if (patchImg.bgImageId) imageDelete(patchImg.bgImageId).catch(() => {});
        return { ok: false, reason: 'stale_target', slideId };
      }
      setSlidesPhotoSwap(prev => activeProjectRef.current !== generationProjectId ? prev : applySlidePatchIfImageCurrent(prev, {
        id: slideId,
        expectedImageIdentity,
        patch: automaticPhotoFramingPatch({
          ...patchImg,
          imageQuery: imageState.query,
          imgMode: 'dalle',
          bgImageFailed: false,
          bgImageError: null,
          bgImageSource: 'ai',
          ...(explicitFreePhoto ? { presentationPhotoRequested: true } : {}),
        }, liveTarget),
      }));
      toast(`${itemLabel === 'slide' ? 'Slide' : 'Card'} ${idx + 1}: imagem gerada`, 'success');
      return { ok: true, slideId };
    } catch (e) {
      if (isGenerationCancelled(e)) throw e;
      // IA-02: a pessoa não quis gerar com o pedido encurtado. Não é falha.
      if (e?.code === 'image_prompt_declined') return { ok: false, reason: 'image_prompt_declined', slideId };
      if (activeProjectRef.current === generationProjectId) {
        setSlides(prev => reconcileFreeImageFallback(prev, applySlidePatchIfImageCurrent(prev, {
          id: slideId,
          expectedImageIdentity,
          patch: {
            bgImageFailed: true,
            bgImageError: e?.code || e?.message || 'generation_failed',
          },
        }), { failedSlideIds: [slideId] }));
        toast(`Imagem do ${itemLabel} ${idx + 1}: ${e.message}`, 'error');
      }
      return { ok: false, slideId, error: e };
    } finally {
      job.finish();
      slideImgGenIdsRef.current.delete(slideId);
      setSlideImgGenBusy(prev => {
        const next = { ...prev };
        delete next[slideId];
        return next;
      });
    }
  }, [slides, fmt, imageGenerationAvailability, openaiKey, imgParams, styleKit, setSlides, setSlidesPhotoSwap, toast, activeEntry?.name, doc.visualBible, doc.formatViews, doc.presentationPlan, doc.socialPlan, access, useOwnImageKey]);

  // Direção de arte, parte 4: arte de fundo do deck (modo livre). Uma imagem
  // abstrata da identidade, pedida uma vez (1 crédito) pelo mesmo caminho das
  // fotos e guardada como elas (IndexedDB e nuvem) nas páginas `ground: 'art'`.
  // Sem crédito, sem chave ou com falha, as páginas ficam na cor base.
  const deckArtGenRef = useRef(null);
  deckArtGenRef.current = async ({ projectId, signal, axes, deckSlides, formato = fmt, onSlides = null,
    referenceVisualAnalysis = referenceVisualAnalysisForSavedPlan(savedReferenceVisualPlan(doc, formato), styleKit) }) => {
    if (!deckNeedsArt(deckSlides)) return { ok: false, reason: 'not_needed' };
    // A geração que pede a arte já avisou das referências ausentes.
    const baseRefs = await resolveImageReferences(await kitWithAvailableReferences(styleKit, { warn: false }), null, null, null);
    const socialArt = deckSlides.some(isFreeSocialSlide);
    const artFormat = socialArt && ['carrossel', 'quadrado', 'stories'].includes(formato) ? formato : socialArt ? 'carrossel' : 'apresentacao';
    const direction = composeDeckArtImageDirection({ slides: deckSlides, fmt: artFormat, formatViews: doc.formatViews, styleKit, baseReferenceCount: baseRefs.length, referenceVisualAnalysis });
    const url = await generateDALLEWithRetry(direction.sceneBrief?.query || DECK_ART_SCENE, openaiKey, axes, {
      signal,
      refImages: baseRefs,
      imageDirection: direction,
      aspectRatio: { carrossel: '4:5', quadrado: '1:1', stories: '9:16', apresentacao: '16:9' }[artFormat],
      onPromptPlan: plan => imagePromptCutGateRef.current(plan, projectId),
      usageContext: { projectId, projectName: activeEntry?.name || '', cardId: 'deck-art' },
    });
    const patchImg = await guardarImagemDoSlide(url);
    if (signal?.aborted || activeProjectRef.current !== projectId) {
      if (patchImg.bgImageId) imageDelete(patchImg.bgImageId).catch(() => {});
      return { ok: false, reason: 'stale_target' };
    }
    if (patchImg.bgImageId && patchImg.bgImage) imagemUrlsRef.current.set(patchImg.bgImageId, patchImg.bgImage);
    const artPatch = { presentationArtImageId: patchImg.bgImageId || null, presentationArtImage: patchImg.bgImage || null };
    setSlides(prev => applyDeckArt(prev, artPatch));
    onSlides?.(artPatch);
    return { ok: true };
  };

  // Spec 1.1 entrega 5: a auditoria só aponta. Gerar outra imagem do slide
  // apontado é escolha da pessoa: pergunta antes com o custo e usa o caminho
  // normal de crédito de imagem (generateSlideImageAt).
  const regenerateAuditImage = useCallback(async (finding) => {
    const liveSlides = slidesLiveRef.current || slides;
    const idx = liveSlides.findIndex(slide => slide.id === finding?.slideId);
    if (idx < 0) return;
    const question = imageAuditRegenerationPrompt({
      slideNumber: idx + 1, useOwnImageKey, billingDisabled: !!access?.billingDisabled, imageQuota: access?.imageQuota, planTier: access?.tier,
    });
    if (!window.confirm(question)) return;
    const result = await generateSlideImageAt(idx, null, { slideId: finding.slideId });
    if (result?.ok) {
      history.set(current => ({ ...current, imageAuditFindings: (current.imageAuditFindings || []).filter(item => item.slideId !== finding.slideId) }));
    }
  }, [slides, useOwnImageKey, access, generateSlideImageAt, history]);

  useEffect(() => {
    const onQuota = (ev) => {
      const q = ev?.detail;
      if (!q || typeof q !== 'object') return;
      setAccess((prev) => ({
        ...prev,
        imageQuota: {
          ...(prev.imageQuota || {}),
          ...q,
        },
        tier: q.tier || prev.tier,
      }));
    };
    window.addEventListener('vc:image-quota', onQuota);
    return () => window.removeEventListener('vc:image-quota', onQuota);
  }, [setAccess]);

  const openRefImagePicker = useCallback((slideIdx, replaceKey = null) => {
    refImageTargetIdxRef.current = slideIdx;
    refImageReplaceKeyRef.current = replaceKey;
    refImageInputRef.current?.click();
  }, []);
  const handleRefImageFile = useCallback(async (e) => {
    const files = Array.from(e.target.files || []);
    const idx = refImageTargetIdxRef.current;
    const replaceKey = refImageReplaceKeyRef.current;
    refImageTargetIdxRef.current = null;
    refImageReplaceKeyRef.current = null;
    e.target.value = '';
    if (!files.length || idx == null) return;
    const projectId = activeDocId;
    const source = slides[idx];
    if (!source) return;
    const validFiles = files.filter(file => file?.size && String(file.type || '').startsWith('image/'));
    if (!validFiles.length) {
      toast('Escolha arquivos de imagem válidos para usar como referência.', 'warning', 5000);
      return;
    }
    const existing = normalizeSlideImageReferences(source.imageReferences);
    const legacyCount = source.refImage || source.refImageId || source.refImageAssetId ? 1 : 0;
    const capacity = replaceKey ? 1 : MAX_SLIDE_IMAGE_REFERENCES - legacyCount - existing.length;
    if (capacity <= 0) {
      toast(`Este card já tem o limite de ${MAX_SLIDE_IMAGE_REFERENCES} referências.`, 'warning', 5000);
      return;
    }
    const acceptedFiles = validFiles.slice(0, capacity);
    if (validFiles.length > capacity) {
      toast(`O Moont adicionará ${capacity} imagens. O limite é de ${MAX_SLIDE_IMAGE_REFERENCES} referências por card.`, 'info', 5000);
    }
    const request = ++referenceUploadRef.current;
    try {
      const storedRaw = await Promise.all(acceptedFiles.map(storeSlideImageReference));
      if (request !== referenceUploadRef.current || editorSyncStateRef.current.activeDocId !== projectId) return;
      const descriptors = slideReferenceDescriptors(source);
      const replacing = replaceKey ? descriptors.find(ref => ref.key === replaceKey) : null;
      const usedMentions = descriptors.filter(ref => ref.key !== replaceKey).map(ref => ref.mention);
      const stored = storedRaw.map((reference, index) => {
        const mention = uniqueSlideReferenceMention(
          replacing?.mention || '', usedMentions, `imagem${legacyCount + existing.length + index + 1}`,
        );
        usedMentions.push(mention);
        return { ...reference, mention };
      });
      history.set(current => ({ ...current, slides: current.slides.map(slide => (
        slide.id !== source.id ? slide
          : replaceKey === 'legacy' ? {
            ...slide,
            refImageId:stored[0].imageId, refImage:null, refImageAssetId:null,
            refImageName:stored[0].name, refImageMention:stored[0].mention,
            refImageFailed:false, refImageError:null,
          }
            : replaceKey ? {
              ...slide,
              imageReferences:normalizeSlideImageReferences(slide.imageReferences).map(ref => (
                (ref.id || ref.imageId || ref.assetId) === replaceKey
                  ? { ...stored[0], id:ref.id || stored[0].id, mention:replacing?.mention || stored[0].mention }
                  : ref
              )),
            }
              : { ...slide, imageReferences:[...normalizeSlideImageReferences(slide.imageReferences), ...stored].slice(0, MAX_SLIDE_IMAGE_REFERENCES) }
      )) }));
      toast(replaceKey
        ? `Referência @${stored[0].mention} reenviada.`
        : `${stored.length} referência${stored.length === 1 ? '' : 's'} adicionada${stored.length === 1 ? '' : 's'} ao prompt.`, 'success', 3000);
    } catch (error) {
      toast(error.message, 'warning', 6000);
    }
  }, [activeDocId, slides, history.set, toast]);
  const removeSlideReference = useCallback((idx, key = 'all') => {
    referenceUploadRef.current += 1;
    if (key === 'all') {
      const source = slidesLiveRef.current[idx];
      const removed = normalizeSlideImageReferences(source?.imageReferences)
        .flatMap(ref => [ref.id, ref.assetId, ref.imageId]).filter(Boolean);
      updateSlideAt(idx, {
        imageReferences:[],
        removedImageReferenceIds:[...new Set([...(source?.removedImageReferenceIds || []), ...removed])],
        refImage:null, refImageId:null, refImageAssetId:null, refImageName:null, refImageMention:null, refImageFailed:false, refImageError:null,
      });
      return;
    }
    if (key === 'legacy') {
      updateSlideAt(idx, { refImage:null, refImageId:null, refImageAssetId:null, refImageName:null, refImageMention:null, refImageFailed:false, refImageError:null });
      return;
    }
    const source = slidesLiveRef.current[idx];
    const target = normalizeSlideImageReferences(source?.imageReferences)
      .find(ref => (ref.id || ref.imageId || ref.assetId) === key);
    updateSlideAt(idx, {
      imageReferences:normalizeSlideImageReferences(source?.imageReferences)
        .filter(ref => (ref.id || ref.imageId || ref.assetId) !== key),
      removedImageReferenceIds:[...new Set([
        ...(source?.removedImageReferenceIds || []),
        key, target?.id, target?.assetId, target?.imageId,
      ].filter(Boolean))],
    });
  }, [updateSlideAt]);
  const renameSlideReference = useCallback((idx, key, value) => {
    const source = slidesLiveRef.current[idx];
    if (!source) return;
    const current = slideReferenceDescriptors(source).find(ref => ref.key === key);
    const used = slideReferenceDescriptors(source).filter(ref => ref.key !== key).map(ref => ref.mention);
    const mention = uniqueSlideReferenceMention(
      normalizeSlideReferenceMention(value, current?.mention || 'imagem1'),
      used,
      current?.mention || 'imagem1',
    );
    const requested = normalizeSlideReferenceMention(value, current?.mention || 'imagem1');
    if (mention !== requested) {
      toast(`@${requested} já estava em uso. Esta referência foi nomeada @${mention}.`, 'info', 4200);
    }
    if (key === 'legacy') {
      updateSlideAt(idx, { refImageMention:mention });
      return;
    }
    updateSlideAt(idx, {
      imageReferences:normalizeSlideImageReferences(source.imageReferences).map(ref => (
        (ref.id || ref.imageId || ref.assetId) === key ? { ...ref, mention } : ref
      )),
    });
  }, [toast, updateSlideAt]);

  // Repara histórico se `slides` estiver vazio (storage/import estragado) — sem novo passo de undo.
  useLayoutEffect(() => {
    const raw = history.state?.slides;
    if (Array.isArray(raw) && raw.length > 0) return;
    history.setSilent(d => ({
      ...d,
      slides: [mkSlide(1, d.brand && typeof d.brand === 'object' ? d.brand : DEFAULT_BRAND)],
    }));
    // history omitido de propósito — só repara ao trocar de doc
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDocId]);

  // Nova página em qualquer posição (João, 09/12): antes ou depois de
  // qualquer card. Sem posição, entra no fim como antes.
  const addSlide = useCallback((position) => {
    const at = clampInsertIndex(slides.length, position ?? slides.length);
    if (activeProductKind === 'apresentacao') {
      const seed = {
        ...mkSlide(at + 1, brand),
        layout: 'ml',
        align: 'left',
        photoRegion: 'full',
        bodyAfterImage: '',
        showSwipeCue: false,
      };
      const newSlide = applyPresentationVisualPresetToSlide(
        seed,
        visualPreset || DEFAULT_PRESENTATION_VISUAL_PRESET_ID,
        presentationPath,
        visualPresets,
        // Modo livre: o diretor conhece as páginas anteriores e o deck gravado.
        { index: at, count: slides.length + 1, previous: slides.slice(0, at), deckDesign: doc.presentationDeckDesign },
      );
      setSlides(insertSlideAt(slides, at, newSlide));
      setActiveIdx(at);
      return;
    }
    const pr = normalizeCardVisualStyle(doc.cardVisualStyle);
    const n = { ...mkSlide(at + 1, brand), layout: 'bl', align: 'left', photoRegion: pr };
    setSlides(insertSlideAt(slides, at, n)); setActiveIdx(at);
  }, [
    activeProductKind,
    slides,
    brand,
    doc.cardVisualStyle,
    doc.presentationDeckDesign,
    setSlides,
    visualPreset,
    presentationPath,
    visualPresets,
  ]);
  const deleteSlide = useCallback((i) => {
    if (slides.length<=1) return;
    const slide = slides[i];
    const preview = (slide?.title || '').trim().slice(0, 50) || `Card ${i+1}`;
    if (!window.confirm(`Apagar "${preview}"?\n\nEsta ação não pode ser desfeita por completo (o Cmd+Z pode recuperar nesta sessão).`)) return;
    const next = slides.filter((_,j)=>j!==i).map((s,j)=>({...s,num:j+1}));
    setSlides(next); setActiveIdx(Math.min(activeIdx, next.length-1));
  }, [slides, activeIdx]);
  const deleteCardTarget = useCallback((i) => {
    if (selectedCardElement?.slideId === slides[i]?.id && selectedCardElement.key) {
      const key = selectedCardElement.key;
      if (key.startsWith('ov_')) {
        const overlayId = key.slice(3);
        const overlays = (slides[i]?.overlays || []).filter((o) => o?.id !== overlayId);
        const elementOffsets = { ...(slides[i]?.elementOffsets || {}) };
        delete elementOffsets[key];
        updateSlideAt(i, { overlays, elementOffsets });
      } else if (key === 'photo') {
        updateSlideAt(i, {
          bgImage: null,
          bgImageId: null,
          bgImageSource: null,
          bgImageError: null,
          videoId: null,
          bgImageFailed: false,
        });
      } else if (key === 'logo') {
        updateSlideAt(i, { logoHidden: true });
      } else if (key === 'eyebrow') {
        updateSlideAt(i, { eyebrowText: '' });
      } else if (key === 'pill') {
        setBrand((b) => ({ ...b, footerPillText: '' }));
      } else {
        const hiddenElements = Array.from(new Set([...(slides[i]?.hiddenElements || []), key]));
        updateSlideAt(i, { hiddenElements });
      }
      setSelectedCardElement(null);
      toast('Elemento removido. Use Desfazer para recuperar.', 'success', 3500);
      return;
    }
    deleteSlide(i);
  }, [deleteSlide, selectedCardElement, slides, toast, updateSlideAt, setBrand]);
  const duplicateSlide = useCallback((i) => {
    // A cópia leva também os ajustes do original em cada proporção.
    const id = uid();
    history.set(d => duplicateSlideInDoc({ ...d, slides }, i, id)); setActiveIdx(i+1);
  }, [slides, history]);
  const moveSlide = useCallback((i,d) => {
    const j=i+d; if(j<0||j>=slides.length) return;
    setSlides(moveSlideTo(slides, i, j)); setActiveIdx(j);
  }, [slides]);
  // Menu do botão direito no card e atalhos de camada (João, 08/12, a partir
  // do menu do Canva): trazer para frente/topo, enviar para trás/fundo,
  // duplicar, travar, soltar a foto do fundo e excluir.
  const [cardMenu, setCardMenu] = useState(null);
  const editorCardSurface = useCallback((slideId) => {
    if (typeof document === 'undefined' || !slideId) return null;
    const all = [...document.querySelectorAll('[data-vc-card-surface]')]
      .filter((node) => node.getAttribute('data-vc-card-surface') === slideId)
      .filter((node) => node.querySelector('[data-vc-movable][tabindex], [data-vc-photo-frame-editor]'));
    return all.sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0] || null;
  }, []);
  const applyLayerAction = useCallback((idx, key, action) => {
    const slide = displaySlides[idx];
    const root = editorCardSurface(slides[idx]?.id);
    if (!slide || !root || !key) return false;
    const patch = layerPatch(slide, readLayerStack(root, key), key, action);
    if (!patch) return false;
    updateSlideAt(idx, patch);
    return true;
  }, [displaySlides, slides, editorCardSurface, updateSlideAt]);
  const duplicateCardElement = useCallback((idx, key) => {
    const overlayId = parseOverlayMoveKey(key);
    const slide = displaySlides[idx];
    if (!overlayId || !slide) return false;
    const result = duplicateOverlayPatch(slide, overlayId);
    if (!result) {
      toast(`Cada card aceita até ${MAX_CARD_OVERLAYS} elementos.`, 'warning', 3500);
      return false;
    }
    updateSlideAt(idx, result.patch);
    setSelectedCardElement({ slideId: slides[idx].id, key: result.newKey });
    return true;
  }, [displaySlides, slides, updateSlideAt, toast]);
  const cardActionsRef = useRef(null);
  cardActionsRef.current = { applyLayerAction, duplicateCardElement };
  useEffect(() => {
    const onContextMenu = (event) => {
      if (event.defaultPrevented) return;
      const target = event.target;
      if (typeof target?.closest !== 'function') return;
      // Texto em edição mantém o menu do navegador (corretor, colar).
      if (target.closest('[contenteditable="true"], input, textarea, select')) return;
      const surface = target.closest('[data-vc-card-surface]');
      if (!surface || !surface.querySelector('[data-vc-movable][tabindex], [data-vc-photo-frame-editor]')) return;
      const slideId = surface.getAttribute('data-vc-card-surface');
      const idx = slides.findIndex((item) => item.id === slideId);
      if (idx < 0) return;
      const frameEditor = target.closest('[data-vc-photo-frame-editor]');
      const above = frameEditor ? elementAbovePhotoAt(frameEditor, event.clientX, event.clientY) : null;
      const key = above ? above.getAttribute('data-vc-movable')
        : frameEditor ? 'photo'
          : target.closest('[data-vc-movable]')?.getAttribute('data-vc-movable') || null;
      event.preventDefault();
      setActiveIdx(idx);
      setSelectedCardElement(key ? { slideId, key } : null);
      setCardMenu({ x: event.clientX, y: event.clientY, idx, slideId, key, stack: key ? readLayerStack(surface, key) : [] });
    };
    document.addEventListener('contextmenu', onContextMenu);
    return () => document.removeEventListener('contextmenu', onContextMenu);
  }, [slides]);
  const cardMenuItems = useMemo(() => {
    if (!cardMenu) return [];
    const slide = displaySlides[cardMenu.idx];
    const key = cardMenu.key;
    const pageWord = activeProductKind === 'apresentacao' ? 'slide' : 'card';
    if (!key) {
      return [
        { id: 'duplicateCard', label: `Duplicar ${pageWord}`, shortcut: CARD_MENU_SHORTCUTS.duplicate },
        { id: 'addPhoto', label: 'Adicionar foto' },
        { id: 'addCardBefore', label: `Novo ${pageWord} antes`, separatorBefore: true },
        { id: 'addCardAfter', label: `Novo ${pageWord} depois` },
        { id: 'moveCardBack', label: 'Mover para a esquerda', separatorBefore: true, disabled: cardMenu.idx <= 0 },
        { id: 'moveCardForward', label: 'Mover para a direita', disabled: cardMenu.idx >= slides.length - 1 },
        { id: 'deleteCard', label: `Excluir ${pageWord}`, danger: true, separatorBefore: true, disabled: slides.length <= 1 },
      ];
    }
    const can = layerAvailability(cardMenu.stack || [], key);
    const zone = slide?.canvas?.zones?.photo;
    const photoFillsCard = key === 'photo' && zone && Number(zone.w) >= 95 && Number(zone.h) >= 95;
    const locked = isElementLocked(slide, key);
    return [
      { id: 'forward', label: 'Trazer para frente', shortcut: CARD_MENU_SHORTCUTS.forward, disabled: !can.forward },
      { id: 'front', label: 'Trazer para o topo', shortcut: CARD_MENU_SHORTCUTS.front, disabled: !can.front },
      { id: 'backward', label: 'Enviar para trás', shortcut: CARD_MENU_SHORTCUTS.backward, disabled: !can.backward },
      { id: 'back', label: 'Enviar para o fundo', shortcut: CARD_MENU_SHORTCUTS.back, disabled: !can.back },
      ...(key.startsWith('ov_') ? [{ id: 'duplicate', label: 'Duplicar elemento', shortcut: CARD_MENU_SHORTCUTS.duplicate, separatorBefore: true }] : []),
      ...(photoFillsCard ? [{ id: 'detach', label: 'Soltar a foto do fundo', separatorBefore: !key.startsWith('ov_') }] : []),
      { id: locked ? 'unlock' : 'lock', label: locked ? 'Destravar posição' : 'Travar posição', separatorBefore: !key.startsWith('ov_') && !photoFillsCard },
      { id: 'delete', label: 'Excluir elemento', shortcut: CARD_MENU_SHORTCUTS.delete, danger: true, separatorBefore: true },
    ];
  }, [cardMenu, displaySlides, slides.length, activeProductKind]);
  const closeCardMenu = useCallback(() => setCardMenu(null), []);
  const pickCardMenu = useCallback((id) => {
    const menu = cardMenu;
    setCardMenu(null);
    if (!menu) return;
    const { idx, key } = menu;
    const slide = displaySlides[idx];
    if (['forward', 'front', 'backward', 'back'].includes(id)) applyLayerAction(idx, key, id);
    else if (id === 'duplicate') duplicateCardElement(idx, key);
    else if (id === 'detach') {
      // A moldura sai do tamanho do card e o recorte volta ao padrão; daí em
      // diante as alças movem e redimensionam a foto como um elemento.
      patchPhotoFrameAt(idx, { zone: { x: 25, y: 20, w: 50, h: 60 }, bgZoom: 100, bgX: 50, bgY: 50 });
    } else if (id === 'lock' || id === 'unlock') updateSlideAt(idx, toggleLockPatch(slide, key));
    else if (id === 'delete') deleteCardTarget(idx);
    else if (id === 'duplicateCard') duplicateSlide(idx);
    else if (id === 'addCard' || id === 'addCardAfter') addSlide(idx + 1);
    else if (id === 'addCardBefore') addSlide(idx);
    else if (id === 'addPhoto') openCardPhotoPicker(idx);
    else if (id === 'moveCardBack') moveSlide(idx, -1);
    else if (id === 'moveCardForward') moveSlide(idx, 1);
    else if (id === 'deleteCard') deleteSlide(idx);
  }, [cardMenu, displaySlides, applyLayerAction, duplicateCardElement, patchPhotoFrameAt, updateSlideAt, deleteCardTarget, duplicateSlide, addSlide, deleteSlide, moveSlide, openCardPhotoPicker]);

  // Versão nova no ar: pergunta uma vez antes de gastar crédito. OK grava o
  // projeto e recarrega; Cancelar segue com a versão desta aba e não pergunta de novo.
  const confirmLatestVersion = async () => {
    if (newVersionDeclined() || !(await isNewVersionAvailable())) return true;
    if (!window.confirm(NEW_VERSION_PROMPT)) { declineNewVersion(); return true; }
    const persisted = flushPersistRef.current?.();
    if (Array.isArray(persisted)) setLibrary(persisted);
    window.location.reload();
    return false;
  };
  const handleGenerate = async ({
    topic,
    count,
    niche: n,
    tone,
    audience,
    imgMode: chosenMode = 'dalle',
    imgParams: axes,
    mode: chosenNarrativeMode,
    creativePreset: presetArg,
    contentObjective: objectiveArg,
    slideTextDensity: densityArg,
    cardVisualStyle: cardStyleArg,
    visualPreset: visualPresetArg,
    presentationPath: presentationPathArg,
    fetchImagesNow = true,
    // Quantidade de imagens da apresentação ('auto' | 'most'), escolhida no assistente.
    imageDensity = 'auto',
    // Quantidade de imagens do carrossel ('all' | 'most' | 'auto'), escolhida no
    // assistente. Sem escolha, 'all': todo card com cena recebe imagem, como antes.
    carouselImageDensity = 'all',
    preserveBrandIdentity = false,
    // "Cores da marca" com estilo escolhido: destaque, fontes e logo da marca (09/12, item 2).
    keepBrandIdentity = false,
    brandColorSource = null,
    brandVisualOverrides = null,
    announcement = false,
    remix = false,
    // Roteiro editável (apresentação nova pelo assistente): `planFirst` para a
    // geração no roteiro; `approvedPlanReview` escreve a partir do roteiro que
    // a pessoa aprovou ({ plan, editedText, context }), sem planejar de novo.
    planFirst = false,
    approvedPlanReview = null,
    // Já tenho o roteiro: 'own' só quando a pessoa escolheu no assistente.
    scriptMode = null,
  }) => {
    if (accessSessionRef.current?.free) { openUpgradeRef.current?.('text'); return undefined; }
    // Aba aberta antes de uma publicação gera com regras antigas (ZEUS 8, 03/12).
    if (!(await confirmLatestVersion())) return { cancelled: true };
    const rawTopic = String(topic || '');
    const requestedPresetId = presetArg ?? creativePreset ?? 'livre';
    // Detecte antes do limite do campo de tema. O tema curto continua
    // protegido em 1.500 caracteres, enquanto o bloco estruturado completo é
    // enviado uma única vez por buildExplicitCardScriptPrompt.
    const topicCardScript = !isApresentacaoPreset(requestedPresetId)
      ? parseExplicitCardScript(rawTopic)
      : null;
    // FE-14: o pedido rápido não tem limite no campo. Acima do limite, recusa
    // com os números em vez de gerar com metade do texto.
    const topicOverage = generationTopicOverageMessage(rawTopic, { hasCardScript: !!topicCardScript });
    if (topicOverage) throw new Error(topicOverage);
    topic = rawTopic.slice(0, GENERATION_TOPIC_MAX_CHARS);
    const materialProductKind = isApresentacaoPreset(presetArg ?? creativePreset ?? 'livre')
      ? 'apresentacao'
      : 'carrossel';
    const materialOverages = creationMaterialOverages(material, materialProductKind);
    if (Object.keys(materialOverages).length) {
      const labels = { content:'Conteúdo base', sources:'Fontes e referências', context:'Contexto extra' };
      const detail = Object.entries(materialOverages)
        .map(([field, value]) => `${labels[field] || field}: reduza ${value.excess.toLocaleString('pt-BR')} caracteres`)
        .join('; ');
      throw new Error(`O material ultrapassa o limite usado pela IA (${detail}). O texto completo foi preservado; reduza-o para gerar sem cortes.`);
    }
    // Teste real 03/12: geração do projeto em curso também avisa (antes, nada acontecia).
    if ((generationRef.current && !generationRef.current.signal.aborted) || getAIGenerationCount() > 0) {
      toast(AI_BUSY_MESSAGE, 'info', 4800);
      return aiBusyResult();
    }
    if (!remix && projectHasCarouselContent(slides)) {
      const ok = await new Promise((resolve) => {
        setReplaceCardsPrompt({ resolve });
      });
      if (!ok) return { cancelled: true };
    }
    // Já tenho o roteiro no carrossel (03/12): os blocos vêm do reconhecimento
    // do roteiro próprio, logo abaixo, e não do roteiro explícito que reescreve.
    const carouselOwnRequested = scriptMode === 'own' && !isApresentacaoPreset(requestedPresetId) && !remix;
    // Roteiro do carrossel aprovado pela pessoa (03/12): a sequência é a do
    // roteiro; blocos numerados no material não viram outro roteiro por cima.
    const carouselReviewed = !isApresentacaoPreset(requestedPresetId) && !remix
      && approvedPlanReview?.plan?.kind === 'carousel_plan' && Array.isArray(approvedPlanReview.plan.slides) ? approvedPlanReview : null;
    const explicitCardScriptCandidate = !isApresentacaoPreset(requestedPresetId) && !carouselOwnRequested && !carouselReviewed
      ? (topicCardScript || parseExplicitCardScript(material?.content))
      : null;
    let explicitCardScript = explicitCardScriptCandidate;
    if (explicitCardScriptCandidate?.requiresConfirmation) {
      const confirmationReason = explicitCardScriptCandidate.ambiguity?.reason || '';
      const label = explicitCardScriptCandidate.ambiguity?.labels?.join(', ') || 'Página/Post/Ideia';
      const foundMessage = confirmationReason === 'inline-marker'
        ? `Encontrei ${explicitCardScriptCandidate.count} blocos numerados, mas um marcador aparece colado ao texto anterior.`
        : `Encontrei ${explicitCardScriptCandidate.count} blocos numerados com o rótulo ${label}.`;
      const confirmed = window.confirm(
        `${foundMessage}\n\nConfira a divisão e use esses blocos como roteiro de ${explicitCardScriptCandidate.count} cards?\n\nCancelar mantém a quantidade escolhida e trata o texto apenas como referência.`,
      );
      if (!confirmed) {
        explicitCardScript = null;
        // Sem o roteiro, o pedido longo voltaria a seguir cortado.
        const declinedOverage = explicitCardScriptCandidate === topicCardScript ? generationTopicOverageMessage(rawTopic) : '';
        if (declinedOverage) throw new Error(declinedOverage);
      }
    }
    if (remix) {
      const validation = validateRemixCardCount(slides, explicitCardScript);
      if (!validation.ok) throw new Error(validation.message);
      count = slides.length;
    }
    // Já tenho o roteiro: um bloco por slide (ou card), texto literal. Sem blocos
    // reconhecidos (ou recusados), a geração segue a comum: na apresentação, no
    // caminho automático; no carrossel, com o texto como material.
    let ownScript = null;
    let ownScriptDeclined = '';
    if (scriptMode === 'own' && !remix && !Array.isArray(approvedPlanReview?.plan?.slides)) {
      const unit = isApresentacaoPreset(requestedPresetId) ? 'slides' : 'cards';
      let candidate = ownScriptFromText(material, rawTopic);
      if (candidate?.requiresConfirmation) {
        const label = candidate.ambiguity?.labels?.join(', ') || 'Página/Post/Ideia';
        const foundMessage = candidate.ambiguity?.reason === 'inline-marker'
          ? `Encontrei ${candidate.count} blocos numerados, mas um marcador aparece colado ao texto anterior.`
          : `Encontrei ${candidate.count} blocos numerados com o rótulo ${label}.`;
        if (!window.confirm(`${foundMessage}\n\nConfira a divisão e use esses blocos como roteiro de ${candidate.count} ${unit}?\n\nCancelar trata o texto apenas como referência.`)) candidate = null;
      }
      if (candidate) ownScript = candidate;
      else ownScriptDeclined = candidate === null && !!ownScriptFromText(material, rawTopic) ? 'declined' : 'missing';
    }
    // No carrossel, o roteiro próprio trava quantidade e ordem como o roteiro
    // explícito (e alimenta a fonte factual e os rótulos do Livre social).
    if (ownScript && carouselOwnRequested) explicitCardScript = ownScript;
    if (ownScriptDeclined && carouselOwnRequested) {
      const why = ownScriptDeclined === 'declined' ? 'Os blocos ficaram como material' : 'Não reconheci os blocos do roteiro';
      toast(`${why}. Gerei com o texto como material, sem manter os blocos literais.`, 'warning', 7500);
    }
    const generationProjectId = activeProjectRef.current;
    const job = startAIJob();
    generationRef.current = job;
    const checkActive = () => {
      if (activeProjectRef.current !== generationProjectId || generationRef.current !== job) job.cancel();
      throwIfGenerationCancelled(job.signal);
    };
    if (explicitCardScript && !remix) {
      const previousCount = Number(count);
      count = explicitCardScript.count;
      if (!remix && previousCount !== count) {
        toast(`Roteiro reconhecido: vou manter os ${count} cards e a ordem indicada.`, 'info', 5000);
      }
    }
    const requestedPresentationPath = normalizePresentationPath(
      presentationPathArg ?? presentationPath,
    );
    if (ownScript) count = ownScript.count;
    else if (isApresentacaoPreset(requestedPresetId)) {
      const askedCount = Number(count);
      count = clampPresentationSlideCount(
        count,
        getPresentationPath(requestedPresentationPath).defaultSlideCount,
      );
      // Pediu o roteiro próprio e ele não seguiu: diz por quê e se a quantidade mudou.
      if (ownScriptDeclined) {
        const why = ownScriptDeclined === 'declined' ? 'Os blocos ficaram como material' : 'Não reconheci os blocos do roteiro';
        const resized = Number(count) !== askedCount ? ` A apresentação terá ${count} slides, o mínimo sem o roteiro.` : '';
        toast(`${why}. Gerei pelo caminho automático.${resized}`, 'warning', 7500);
      }
    }
    const sourceSlides = slides;
    creationValidatedDraftRef.current = null;
    setCreationPreviewSlides([]);
    setCreationPreviewPlan(null);
    setCreationPreviewCompletedCount(0);
    setCreationPreviewTotalCount(Number(count));
    setCreationPreviewPhase('draft');
    setGenerationPreviewContext({ projectId: generationProjectId, startedAt: Date.now(), isPresentation: isApresentacaoPreset(requestedPresetId) });
    setGenProgress({ phase: 'text', current: 0, total: 1, label: 'Preparando contexto do projeto…' });
    // A etapa do roteiro tem eventos próprios (carousel_plan_*): no funil de
    // geração, um roteiro esperando revisão não é uma geração abandonada.
    // Carrossel (03/12): a mesma etapa, só sem roteiro próprio, sem roteiro
    // explícito por card e com pelo menos 3 cards (capa, meio e fecho).
    const carouselPlanOnlyStep = planFirst === true && !isApresentacaoPreset(requestedPresetId) && !remix && !carouselReviewed
      && !Array.isArray(approvedPlanReview?.plan?.slides) && !ownScript && !explicitCardScript && Number(count) >= CAROUSEL_PLAN_MIN_CARDS;
    let planStepOpen = (planFirst === true && isApresentacaoPreset(requestedPresetId) && !remix && !Array.isArray(approvedPlanReview?.plan?.slides)) || carouselPlanOnlyStep;
    const generationStartProps = {
      product: isApresentacaoPreset(requestedPresetId) ? 'apresentacao' : 'carrossel',
      preset: requestedPresetId,
      mode: chosenNarrativeMode || mode || 'editorial',
      count: String(count || 0),
      with_images: fetchImagesNow ? 'true' : 'false',
    };
    if (planStepOpen) trackEvent('carousel_plan_start', generationStartProps);
    else trackEvent('carousel_generate_start', generationStartProps);
    try {
    const effectiveAxes = axes || imgParams;
    const cp = requestedPresetId;
    const isPresentationGeneration = isApresentacaoPreset(cp);
    const reviewedPlan = isPresentationGeneration && !remix && Array.isArray(approvedPlanReview?.plan?.slides) ? approvedPlanReview : null;
    // Retrato do contexto gravado com o roteiro: a escrita usa as fontes, o
    // pedido e a leitura da referência de quando o roteiro foi feito.
    const reviewContext = reviewedPlan ? (reviewedPlan.context || {}) : null;
    const planOnlyStep = isPresentationGeneration && !remix && planFirst === true && !reviewedPlan;
    // A etapa que só faz o roteiro tem um passo; a geração completa mantém os rótulos de sempre.
    const planningStepTotal = planOnlyStep ? 1 : 5;
    const presentationPathId = requestedPresentationPath;
    const objective = normalizeContentObjective(objectiveArg ?? contentObjective);
    const effectiveMode = isApresentacaoPreset(cp)
      ? 'editorial'
      : isTendenciaCulturaPreset(cp)
      ? 'editorial'
      : isQuickTemplatePreset(cp)
        ? (QUICK_TEMPLATE_NARRATIVE_MODE[quickTemplateIdFromPreset(cp)] || 'editorial')
        : normalizeNarrativeModeId(chosenNarrativeMode || mode || 'editorial');
    const tdRaw = densityArg ?? slideTextDensity ?? '1_1';
    const performanceGuidance = buildPerformanceGuidance(library, {
      ...performanceSettings, objective, niche: n || '', mode: effectiveMode, presetId: cp,
    });
    const td = SLIDE_TEXT_DENSITY_BY_ID[tdRaw] ? tdRaw : '1_1';
    const cvStyle = normalizeCardVisualStyle(cardStyleArg ?? doc.cardVisualStyle);
    const requestedVisualPreset = visualPresetArg === undefined ? (visualPreset ?? null) : visualPresetArg;
    const projectDesignInstructions = remix ? '' : buildProjectDesignInstructions(styleKit);
    // Arquivos externos podem persistir o ID canônico da fonte (`pds.*`).
    // Resolva-o para o ID de runtime antes de montar prompt, composições e
    // metadados; caso contrário a geração cairia silenciosamente no padrão
    // sugerido pelo caminho narrativo.
    const requestedVisualPresetDef = resolvePresentationVisualPresetDefinition(
      requestedVisualPreset,
      visualPresets,
    );
    const effectiveVisualPreset = isPresentationGeneration
      ? (requestedVisualPresetDef?.productKind === 'apresentacao'
          ? requestedVisualPresetDef.id
          : getPresentationPath(presentationPathId).suggestedVisualPreset)
      : (requestedVisualPresetDef?.productKind === 'apresentacao'
          || (activeProductKind === 'apresentacao' && !requestedVisualPresetDef)
        ? DEFAULT_CAROUSEL_VISUAL_PRESET_ID
        : (requestedVisualPresetDef?.id || requestedVisualPreset || (projectDesignInstructions || remix ? null : recommendedGenerationVisualPreset({
            productKind: 'carrossel', narrative: requestedPresetId !== 'livre' ? requestedPresetId : effectiveMode, presets: visualPresets,
          })?.id)));
    const effectiveVisualPresetDef = resolvePresentationVisualPresetDefinition(
      effectiveVisualPreset,
      visualPresets,
    );
    const isSocialFreeGeneration = !isPresentationGeneration && isFreeSocialPreset(effectiveVisualPresetDef);
    const generationFormat = isPresentationGeneration ? 'apresentacao' : (fmt && fmt !== 'apresentacao' ? fmt : 'carrossel');
    const modeDef = resolveGenMode(effectiveMode);
    const brandBlock = buildBrandBlock(brand);
    const brandVoiceBlock = buildBrandVoiceBlock(brand, {
      enabled: brand.useBrandVoice !== false && brandToneIsReady(brand),
    });
    // Presentation briefs participate in the same bounded, whole-document
    // selection as uploaded material; do not append the entire brief again.
    const projectContextBlock = isPresentationGeneration ? '' : buildProjectContextBlock(styleKit);
    const styleKitTextHint = buildStyleKitTextHint(styleKit);
    const { materialBlock, materialPriorityBlock, presentationSources = [], factualSource: materialFactualSource = '' } = reviewContext
      // Escrita do roteiro revisado: as fontes gravadas, sem reler o material nem os links.
      ? presentationMaterialPartsFromSources(reviewContext.sources, reviewContext.userInstructions)
      : await runAIJob(() => resolveMaterialPromptParts(material, toast, {
      presentationPath: isPresentationGeneration ? presentationPathId : null,
      topic,
      additionalSources: isPresentationGeneration && styleKit.contextMd.trim()
        ? [{ id: 'project-brief', title: 'Brief do projeto', kind: 'brief', text: styleKit.contextMd }]
        : [],
    }), job.signal);
    checkActive();
    const imgParamsBlock = buildImgParamsBlockPT(effectiveAxes);
    const introLine = buildGenerationIntroLine(cp);
    const langLayer = `${buildGenerationLanguageLayer(cp, tone, effectiveMode, presentationPathId)}
${buildGenerationLanguageGuard(cp, effectiveMode)}`;
    const imageLayer = buildGenerationImageLayer(cp, topic, n, audience, !!(styleKit.contextMd.trim() || styleKit.stylePrompt.trim()), presentationPathId,
      isPresentationGeneration && !effectiveVisualPresetDef?.isCustom ? effectiveVisualPreset : undefined);
    const slideLayoutRules = buildGenerationSlideLayoutRules(effectiveMode, cp, td, count, presentationPathId);
    const tendenciaPackBlock = isTendenciaCulturaPreset(cp) ? buildTendenciaCulturaPackBlock(count, td) : '';
    const apresentacaoPackBlock = isPresentationGeneration
      ? buildApresentacaoPackBlock(count, presentationPathId, { ownScript: !!ownScript })
      : '';
    const apresentacaoDesignBlock = isPresentationGeneration
      ? buildPresentationDesignSystemPromptBlock(effectiveVisualPresetDef, presentationPathId, { planned: !remix })
      : (!remix && !isSocialFreeGeneration && usesSocialLibrary(effectiveVisualPresetDef)
        ? buildSocialSequencePrompt({ family: socialFamilyFor(effectiveVisualPresetDef, brand), narrative: effectiveMode, densityId: td })
        : '');
    const presentationRoute = isPresentationGeneration
      ? getPresentationPath(presentationPathId)
      : null;
    const presentationStages = presentationRoute?.stages || [];
    // Modo livre (fase 2): o deck nasce do deckDesign do roteiro v3; cores e
    // fontes do kit e as escolhas do assistente substituem as propostas.
    const freeKitBrand = { ...explicitBrandColorsFromKit(styleKit), ...sanitizeCustomVisualPresetBrand(brandVisualOverrides) };
    const freeDeckDesignFor = plan => (isPresentationGeneration && effectiveVisualPresetDef?.isFree ? deckDesignFromBrand(freeKitBrand, plan?.deckDesign || undefined) : null);
    // Ritmo de layout (spec 1.1): limites, composição e recuperação passam as
    // composições anteriores, para o texto ser pedido na caixa que o slide terá.
    const limitsRhythm = [];
    const presentationTextLimits = isPresentationGeneration && !effectiveVisualPresetDef?.isCustom
      ? Array.from({ length: Number(count) }, (_, index) => {
          const stage = presentationStageAt(presentationPathId, index, Number(count));
          const composed = getPresentationCompositionOverrides(effectiveVisualPreset, {
            slide: {}, stage, index, count: Number(count), previous: limitsRhythm, deckDesign: freeDeckDesignFor(null),
          });
          limitsRhythm.push(composed);
          const limits = composed.presentationTextLimits || {};
          return {
            title: limits.title,
            subtitle: limits.subtitle,
            bodyAfterImage: limits.body,
          };
        })
      : null;
    const quickTid = quickTemplateIdFromPreset(cp);
    const quickPackBlock = quickTid ? buildQuickTemplatePackBlock(quickTid, count) : '';

    const persoHybridActive = isPersoHybridDensity(cp, td);
    const remixBlock = remix ? buildRemixBlock(sourceSlides, fetchImagesNow) : '';
    const jsonShapeLine = buildGenerationJsonContract(cp, td, count, projectDesignInstructions ? PROJECT_DESIGN_SCHEMA : null, presentationPathId);

    // QA 24/11: sem idioma reconhecível no pedido, vale o do conteúdo atual.
    const languageInput = resolveGenerationLanguage({
      instructions: material?.context,
      topic,
      content: material?.content,
      currentContent: !remix && projectHasCarouselContent(sourceSlides) ? slidesContentSample(sourceSlides) : '',
    }).input;
    const requestedContentLanguage = resolveRequestedContentLanguage(languageInput);
    const idiomaRegra = buildContentLanguageRule(languageInput);

    const contextoModoPerso =
      isPresentationGeneration
        ? [
            n ? `Área ou contexto: ${n}` : '',
            audience ? `Público da apresentação: ${audience}` : '',
            `Tom de voz solicitado: ${tone}`,
          ].filter(Boolean).join('\n')
        : isTendenciaCulturaPreset(cp)
        ? ''
        : isQuickTemplatePreset(cp)
          ? [
              n ? `Nicho: ${n}` : '',
              audience ? `Público-alvo: ${audience}` : '',
              `Tom de voz (marca): ${tone}`,
            ].filter(Boolean).join('\n')
          : [
              n ? `Nicho: ${n}` : '',
              audience ? `Público-alvo: ${audience}` : '',
              `Tom de voz solicitado: ${tone}`,
            ].filter(Boolean).join('\n');
    const modoNarrativoBloco =
      effectiveMode === 'none' ? modeDef.method : announcement && !chosenNarrativeMode ? 'Arco publicitário: apresente o produto e a possibilidade concreta que ele oferece, desenvolva benefícios sustentados pelo brief e encerre com um próximo passo. Cada card deve ser uma peça pronta para o público.' : isApresentacaoPreset(cp)
        ? '(Contexto estrutural: use apenas o PACOTE APRESENTAÇÃO abaixo — ignore arcos de carrossel Instagram.)'
        : isTendenciaCulturaPreset(cp)
        ? '(Contexto estrutural: use apenas o PACOTE TENDÊNCIA/CULTURA abaixo — ignore modos narrativos editoriais tipo editorial/viral/storytelling.)'
        : modeDef.method;

    const hasPromptMaterial = !!(
      String(materialBlock || '').trim() ||
      String(materialPriorityBlock || '').trim()
    );

    const deliveryLine = isPresentationGeneration
      ? `Crie uma APRESENTAÇÃO (deck 16:9) de ${count} slides sobre: "${topic}"`
      : `Crie um carrossel de ${count} slides para Instagram sobre: "${topic}"`;
    const generationTaskBlock = isPresentationGeneration
      ? `TAREFA: transforme o tema e as fontes em um deck pronto para apresentar. Cada slide deve cumprir uma função do plano sustentada pelo material, desenvolver uma ideia e funcionar em uma tela 16:9. Não preencha uma etapa do caminho com fatos, cenas, causas ou resultados ausentes. A conclusão deve deixar clara a decisão solicitada, aprendizagem ou próxima ação compatível com o pedido; preserve condições e não apresente uma decisão pendente como aprovada.`
      : buildGenerationTaskBlock(topic, announcement);
    // Roteiro próprio: a regra literal entra no fim do pedido (generateReviewedCarousel);
    // o bloco do roteiro explícito autoriza reescrever e fica de fora.
    const explicitCardScriptBlock = ownScript ? '' : buildExplicitCardScriptPrompt(explicitCardScript);
    // Roteiro do carrossel aprovado: ordem, quantidade e ideia de cada card.
    const carouselPlanBlock = carouselReviewed ? buildApprovedCarouselPlanBlock(carouselReviewed.plan) : '';
    const carouselPlanEditedSource = carouselReviewed ? carouselPlanFactualSource(carouselReviewed.editedText) : '';
    // MF-06: o arco do modo vira uma função por card. Roteiro do usuário e
    // anúncio sem modo escolhido mantêm a estrutura própria.
    const modeSequenceBlock = explicitCardScript || carouselReviewed || (announcement && !chosenNarrativeMode)
      ? ''
      : buildNarrativeModeSequence(effectiveMode, cp, count);

    const prompt = `${introLine}
${hasPromptMaterial ? `${materialBlock}${materialPriorityBlock}` : ''}${deliveryLine}
${contextoModoPerso ? `${contextoModoPerso}\n` : ''}${brandBlock}${projectContextBlock}${styleKitTextHint}
${hasPromptMaterial ? '' : `${materialBlock}${materialPriorityBlock}`}${imgParamsBlock}

${generationTaskBlock}
${explicitCardScriptBlock}${carouselPlanBlock}
${idiomaRegra}

${effectiveMode === 'none' || isPresentationGeneration ? '' : buildEditorialStrategyBlock(objective, cp, performanceGuidance.preferredStructureId, { narrativeMode: modeSequenceBlock ? effectiveMode : null })}
${effectiveMode === 'none' || isPresentationGeneration ? '' : performanceGuidance.prompt}

${modoNarrativoBloco}
${brandVoiceBlock}
${apresentacaoPackBlock}
${apresentacaoDesignBlock}
${tendenciaPackBlock}
${quickPackBlock ? `${quickPackBlock}\n` : ''}

${slideLayoutRules}

${langLayer}

${imageLayer}
${projectDesignInstructions}
${remixBlock}

${buildCaptionOutlineInstructions(effectiveMode, cp)}
${buildCaptionVoiceRules(cp, effectiveMode)}
${modeSequenceBlock}

JSON exato a retornar (sem mais nada):
${jsonShapeLine}`;

    setGenProgress({ phase: 'text', current: 1, total: isPresentationGeneration ? planningStepTotal : 3, label: isPresentationGeneration ? `Etapa 1 de ${planningStepTotal} · Organizando o roteiro e as evidências` : 'Etapa 1 de 3 · Escrevendo o texto' });
    // Pedido sem o contrato dos cards: base do pedido do roteiro do carrossel.
    const promptBody = prompt.slice(0, prompt.lastIndexOf('\n\nJSON exato a retornar (sem mais nada):'));
    // Fonte factual da geração (antes montada só no pedido da redação): o
    // roteiro do carrossel usa a mesma, e a redação do roteiro aprovado soma o
    // texto que a pessoa escreveu nele.
    const generationFactualSource = [
      topic, materialFactualSource, styleKit.contextMd, brand.bio,
      explicitCardScript?.preamble,
      ...(explicitCardScript?.blocks || []).map(block => block.text),
      carouselPlanEditedSource,
    ].filter(Boolean).join('\n');
    // Roteiro do carrossel, 1ª etapa: só a sequência de cards (papel e ideia).
    // Uma chamada de texto, antes da leitura da referência e de qualquer imagem;
    // grava o roteiro no projeto e para. Nenhum card do projeto muda.
    if (carouselPlanOnlyStep) {
      setGenProgress({ phase: 'text', current: 1, total: 1, label: 'Etapa 1 de 1 · Organizando o roteiro dos cards' });
      const { plan: carouselPlan } = await generateCarouselPlan({
        prompt: buildCarouselPlanPrompt(promptBody, { count: Number(count),
          factualBlock: buildFactualGroundingPrompt({ factualSource: generationFactualSource, userInstructions: material?.context || '' }) }),
        count: Number(count),
        aiOptions: { openaiKey, contentLanguage: requestedContentLanguage.code, signal: job.signal,
          onRetry: ({ attempt, total, reason }) => {
            checkActive();
            setGenProgress({ phase: 'text', current: 1, total: 1, label: `Nova tentativa ${attempt} de ${total} · ${reason || 'resposta temporariamente indisponível'}` });
          } },
      }, callAI);
      checkActive();
      trackEvent('carousel_plan_success', { product: 'carrossel', slide_count: String(carouselPlan.slides.length) });
      planStepOpen = false;
      const carouselReview = planReviewRecord({
        plan: carouselPlan,
        generation: {
          topic, count: Number(count), niche: n || '', tone, audience: audience || '', imgMode: chosenMode, imgParams: effectiveAxes,
          mode: chosenNarrativeMode, creativePreset: presetArg ?? cp, contentObjective: objectiveArg, slideTextDensity: densityArg ?? td,
          cardVisualStyle: cardStyleArg, visualPreset: visualPresetArg === undefined ? effectiveVisualPreset : visualPresetArg,
          preserveBrandIdentity, keepBrandIdentity, brandColorSource, brandVisualOverrides, fetchImagesNow,
          // A escrita a partir do roteiro aprovado usa a mesma quantidade de imagens.
          carouselImageDensity: normalizeCarouselImageDensity(carouselImageDensity),
        },
        sources: [],
        userInstructions: material?.context || '',
      });
      if (!carouselReview) throw new Error('O roteiro do carrossel não pôde ser gravado. Tente criar de novo.');
      // Fora do histórico, como o roteiro da apresentação: Desfazer não volta a ele.
      history.setSilent(d => ({ ...d, presentationPlanReview: carouselReview }));
      setCreationPreviewPlan(null);
      setCreationPreviewTotalCount(0);
      return { cancelled: false, planReady: true };
    }

    // Orçamento de saída cresce com o número de cards (T/C 1/1 traz subtitle + bodyAfterImage por slide) — auditoria M2.
    const genMaxTokens = Math.min(8192, 3072 + Math.max(1, Number(count) || 1) * 512);
    // Teste 6, item 1: a IA do roteiro não vê a referência do kit; as cores
    // saem da própria imagem, no navegador (sem IA, sem rede), e ficam no kit
    // do projeto, presas às referências, para refazer uma imagem depois.
    // Teste real 03/12: referência do kit que não está neste navegador (apagada
    // ou nunca gravada) derrubava a criação na leitura visual e cada imagem do
    // lote. A geração segue com as referências presentes e avisa uma vez.
    const referenceKit = await kitWithAvailableReferences(styleKit).catch(() => styleKit);
    checkActive();
    let referenceColors = [];
    let referencePaletteField = null;
    let referenceSources = null;
    const resolvePlanningReferences = async () => {
      if (!referenceSources) referenceSources = await resolveImageReferences(referenceKit, null, null, null);
      return referenceSources;
    };
    if ((isPresentationGeneration || isSocialFreeGeneration) && !remix && (referenceKit?.refImages?.length || 0) > 0) {
      referenceColors = kitReferencePalette(referenceKit);
      if (!referenceColors.length) {
        try {
          referenceColors = await extractReferencePaletteFromSources(await resolvePlanningReferences(), { ignoreFlatBorders: true });
          referencePaletteField = referencePaletteKitField(referenceKit, referenceColors);
        } catch { referenceColors = []; }
      }
    }
    // Carrossel (etapa 2 do plano do carrossel, 26/11): a mesma extração, só
    // para o desenho do projeto (projectDesign). Não entra em pedido de texto
    // nem de imagem; vale onde o desenho do projeto vale (sem padrão escolhido
    // e com a identidade livre) e fica guardada no kit como na apresentação.
    let carouselReferenceColors = [];
    if (!isPresentationGeneration && !remix && (referenceKit?.refImages?.length || 0) > 0
      && !effectiveVisualPreset && !brand.visualIdentityLocked && !preserveBrandIdentity) {
      carouselReferenceColors = kitReferencePalette(referenceKit);
      if (!carouselReferenceColors.length) {
        try {
          carouselReferenceColors = await extractReferencePaletteFromSources(await resolveImageReferences(referenceKit, null, null, null));
          referencePaletteField = referencePaletteKitField(referenceKit, carouselReferenceColors);
        } catch { carouselReferenceColors = []; }
      }
    }
    // Reteste 37ef9da (N6): o pedido é remontado com as escolhas atuais também
    // na escrita do roteiro revisado. Tom e identidade mudados em "Voltar às
    // escolhas" não refazem o roteiro, mas valem na redação e no diretor
    // criativo; o pedido gravado com o roteiro levava o tom e a marca antigos.
    const planningBrief = [
      buildGenerationTaskBlock(topic, announcement),
      n ? `Área ou contexto: ${n}` : '',
      audience ? `Público: ${audience}` : '',
      `Tom: ${tone}`,
      material?.context ? `Recorte e instruções atuais do usuário: ${String(material.context).slice(0, 3000)}` : '',
      explicitCardScriptBlock,
      ownScript?.preamble ? `Contexto do roteiro entregue pela pessoa: ${ownScript.preamble.slice(0, 3000)}` : '',
      brandBlock,
      styleKitTextHint,
    ].filter(Boolean).join('\n');
    // Teste8: a paleta mede cores; a leitura multimodal descreve o que a
    // referência realmente mostra. Apresentação Livre e Livre social novos
    // recebem esta chamada (uma por geração, cache por bytes). Remix, estilos
    // fixos e Criar rápido não. Não há fallback silencioso para inventar acabamento.
    let referenceVisual = null;
    if (reviewContext) {
      // Escrita do roteiro revisado: a leitura é a gravada com o roteiro, sem
      // nova chamada de visão. A cópia do kit, quando traz a mesma análise, é
      // a que a sincronização mantém presa às referências.
      const savedVisual = normalizeReferenceVisualRecord(reviewContext.referenceVisualRecord);
      const kitVisual = normalizeReferenceVisualRecord(referenceKit?.referenceVisual);
      const visualRecord = savedVisual && kitVisual && recordMatchesKit(kitVisual, referenceKit)
        && JSON.stringify(kitVisual.analysis) === JSON.stringify(savedVisual.analysis) ? kitVisual : savedVisual;
      if (visualRecord) referenceVisual = { analysis: visualRecord.analysis, record: visualRecord, cached: true };
    } else if (readsReferenceVisuals({ presentation: isPresentationGeneration, presentationFree: !!effectiveVisualPresetDef?.isFree,
      socialFree: isSocialFreeGeneration, remix: !!remix, referenceCount: referenceKit?.refImages?.length || 0 })) {
      const stepTotal = isPresentationGeneration ? planningStepTotal : 3;
      setGenProgress({ phase: 'text', current: 1, total: stepTotal, label: `Etapa 1 de ${stepTotal} · Lendo a linguagem das referências visuais` });
      referenceVisual = await analyzeReferenceVisuals({ kit: referenceKit,
        brief: [topic, material?.context, materialFactualSource, styleKit.contextMd, planningBrief].filter(Boolean).join('\n\n'),
        application: referenceVisualApplication({ presentation: isPresentationGeneration, formato: generationFormat }),
        referenceColors, loadSources: resolvePlanningReferences, signal: job.signal });
      checkActive();
      setGenProgress({ phase: 'text', current: 1, total: stepTotal, label: isPresentationGeneration ? `Etapa 1 de ${planningStepTotal} · Organizando o roteiro e as evidências` : 'Etapa 1 de 3 · Escrevendo o texto' });
    }
    const generationRequest = {
      prompt,
      ...(isSocialFreeGeneration ? { socialFree: { formato: generationFormat, brand: freeKitBrand, styleKit, referenceColors,
        ...(referenceVisual ? { referenceVisualAnalysis: referenceVisual.analysis } : {}) } } : {}),
      config: {
        count: Number(count),
        presetId: cp,
        densityId: td,
        narrativeMode: effectiveMode,
        explicitCardScript,
        commercialClaimSource: [topic, materialBlock, material?.context, styleKit.contextMd, carouselPlanEditedSource].filter(Boolean).join('\n'),
        factualSource: generationFactualSource,
        userInstructions: reviewContext ? String(reviewContext.userInstructions || '') : material?.context || '',
        presentationPath: presentationPathId,
        presentationTextLimits,
        presentationPlanning: isPresentationGeneration && !remix,
        // Modo livre: o roteiro v3 traz a direção de arte (deckDesign e design).
        freeDesign: isPresentationGeneration && !!effectiveVisualPresetDef?.isFree,
        // Só vale com imagens pedidas: sem imagens, o roteiro fica como era.
        imageDensity: isPresentationGeneration && fetchImagesNow ? normalizePresentationImageDensity(imageDensity) : 'auto',
        // Com imagens, a capa do Livre é foto de tela cheia com o texto por cima.
        withImages: isPresentationGeneration && !!fetchImagesNow,
        // Quantidade de imagens do carrossel ('all' | 'most' | 'auto'), só numa
        // geração nova com imagens; refazer e só texto ficam como eram.
        carouselImageDensity: !isPresentationGeneration && fetchImagesNow && !remix ? normalizeCarouselImageDensity(carouselImageDensity) : 'all',
        // Diretor criativo no carrossel (03/12): só numa geração nova que vai
        // pedir imagens agora. Refazer e só texto ficam como eram.
        carouselCreativeDirector: !isPresentationGeneration && !!fetchImagesNow && !!hasOpenAI && !remix,
        // Roteiro do carrossel aprovado: papel e ideia de cada card para o diretor.
        ...(carouselReviewed ? { carouselPlan: carouselReviewed.plan } : {}),
        // QA 24/11 (texto 3): refazer mantém a quantidade; card repetido não sai.
        // Roteiro do carrossel aprovado: a quantidade é a que a pessoa aprovou.
        keepCardCount: !!remix || !!carouselReviewed,
        nativeBlocks: !effectiveVisualPresetDef?.isCustom,
        planningContext: {
          brief: planningBrief,
          // Direção visual do deck (roteiro): cores escritas no kit têm
          // prioridade; referência sem texto não tem cor que a IA possa ler.
          kitColors: kitVisualColors(styleKit).colors,
          kitReferenceWithoutText: (styleKit?.refImages?.length || 0) > 0 && !kitVisualColors(styleKit).colors.length,
          referenceColors,
          ...(referenceVisual ? { referenceVisualAnalysis: referenceVisual.analysis } : {}),
          sources: [{ id: 'request', title: 'Pedido atual e marca', kind: 'brief', text: planningBrief }, ...presentationSources],
          // Escrita do roteiro revisado: as fontes são as gravadas com o roteiro, como o planejamento as leu.
          ...(reviewContext ? { sources: reviewedPlanSources(reviewContext.sources, planningBrief) } : {}),
        },
        ...(planOnlyStep ? { planOnly: true } : {}),
        ...(ownScript ? { ownScript } : {}),
        ...(reviewedPlan ? { approvedPlan: reviewedPlan.plan, planReviewText: String(reviewedPlan.editedText || '') } : {}),
        presentationLimitsForPlan: (plan, draftedSlides = []) => {
          if (effectiveVisualPresetDef?.isCustom) return null;
          const planRhythm = [];
          const planInput = (entry, index) => ({
            slide: { ...(draftedSlides[index] || {}), presentationPlan: entry, imageQuery: presentationPlanEntryImageQuery(entry) },
            stage: { ...presentationStageAt(presentationPathId, index, Number(count)), deliveryMode: presentationRoute?.deliveryMode, visualRole: entry.visualRole },
          });
          return plan.slides.map((entry, index) => {
            const composed = getPresentationCompositionOverrides(effectiveVisualPreset, {
              ...planInput(entry, index), index, count: Number(count), previous: planRhythm,
              next: index + 1 < plan.slides.length ? planInput(plan.slides[index + 1], index + 1) : null,
              // O design do roteiro v3 está em entry: a caixa é a da página final.
              deckDesign: freeDeckDesignFor(plan),
            });
            planRhythm.push(composed);
            const limits = composed.presentationTextLimits || {};
            const planned = { title: limits.title, subtitle: limits.subtitle, bodyAfterImage: limits.body };
            // Já tenho o roteiro (teste real 03/12): o apoio cabe até a caixa
            // cheia com a letra no piso de leitura, antes de ir para as notas.
            return ownScript ? ownScriptCapacityLimits(planned, composed) : planned;
          });
        },
      },
      aiOptions: {
        maxTokens: genMaxTokens,
        openaiKey,
        contentLanguage: requestedContentLanguage.code,
        signal: job.signal,
        onRetry: ({ attempt, total, reason }) => {
          checkActive();
          setGenProgress((previous) => ({
            phase:'text',
            current:Number(previous?.current) || 1,
            total:Number(previous?.total) || (isPresentationGeneration ? planningStepTotal : 3),
            label:`Nova tentativa ${attempt} de ${total} · ${reason || 'resposta temporariamente indisponível'}`,
          }));
        },
      },
      onPlan: plan => {
        checkActive();
        setCreationPreviewPlan(plan);
        setCreationPreviewTotalCount(plan.slides.length);
      },
      onDraft: (draft, metadata = {}) => {
        checkActive();
        if (isPresentationGeneration && !remix && creationSession
          && creationTargetRef.current?.id === generationProjectId
          && readDataOwner() === creationSession.owner) {
          creationValidatedDraftRef.current = {
            job, cancelled: false, projectId: generationProjectId,
            sessionId: creationSession.id, owner: creationSession.owner,
            draft: JSON.parse(JSON.stringify(draft)),
            plan: metadata.plan || draft.presentationPlan,
            totalCount: metadata.totalCount ?? Number(count),
            presentationPath: presentationPathId,
            visualPreset: effectiveVisualPreset,
            preserveBrandIdentity, keepBrandIdentity, brandColorSource, brandVisualOverrides,
            referenceVisual: referenceVisual?.record || null,
            referenceVisualSourceKit: referenceVisual ? referenceKit : null,
          };
        }
        // A read-only preview is separate from history and autosave, including
        // a remix. Only the final result below can replace existing cards.
        setCreationPreviewSlides(draft.slides.map((slide, index) => ({
          id: `draft-${generationProjectId}-${index}`,
          title: slide.title,
          subtitle: slide.subtitle,
          bodyAfterImage: slide.bodyAfterImage,
          presentationBlocks: slide.presentationBlocks,
          speakerNotes: slide.speakerNotes,
        })));
        setCreationPreviewCompletedCount(metadata.completedCount ?? draft.slides.length);
        setCreationPreviewTotalCount(metadata.totalCount ?? Number(count));
        setCreationPreviewPhase(metadata.phase || 'draft');
        if (!creationSession && !setupOpen) {
          boardScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
          if (isMobile) setDrawerOpen(false);
        }
      },
      onStage: (stage, details = {}) => {
        checkActive();
        const plannedPresentation = isPresentationGeneration && !remix;
        const stages = plannedPresentation ? {
          planning: [1, 'Organizando o roteiro e as evidências'],
          planning_repair: [1, 'Ajustando o roteiro e conferindo as fontes novamente'],
          writing: [2, details.from ? `Escrevendo slides ${details.from}–${details.to} · ${details.completedCount} de ${details.totalCount} prontos` : 'Desenvolvendo os argumentos de cada slide'],
          writing_repair: [2, 'Concluindo os slides deste grupo antes de continuar'],
          writing_interrupted: [2, `Redação interrompida · ${details.completedCount} de ${details.totalCount} slides preservados. ${presentationInterruptionMessage(details.interruptionReason)}`.trim()],
          reviewing: [3, 'Conferindo clareza, profundidade e fidelidade'],
          repairing: [3, 'Ajustando os textos que precisam de revisão'],
          // Diretor criativo (02/12): depois da revisão, antes das imagens.
          directing: [3, 'Dirigindo as cenas'],
        } : {
          writing: [1, 'Escrevendo o texto'],
          reviewing: [2, 'Conferindo fatos, clareza e tamanho do texto'],
          repairing: [2, 'Corrigindo os textos que precisam de ajuste'],
          // Diretor criativo no carrossel (03/12): depois da revisão, antes das imagens.
          directing: [2, 'Dirigindo as cenas das imagens'],
        };
        const [current, label] = stages[stage] || stages.writing;
        const total = plannedPresentation ? planningStepTotal : 3;
        setGenProgress({ phase: 'text', current, total, label: `Etapa ${current} de ${total} · ${label}` });
      },
      onReview: () => { checkActive(); if (!isPresentationGeneration || remix) setGenProgress({ phase: 'text', current: 2, total: 3, label: 'Etapa 2 de 3 · Conferindo fatos, clareza e tamanho do texto' }); },
    };
    // Roteiro editável, 1ª etapa: só o roteiro. Grava-o com o retrato do contexto
    // e para; nenhum slide do projeto muda e nenhuma imagem é pedida.
    let unreviewedPlan = null;
    // Quadro pela quantidade de itens: troca de quadro feita no roteiro. No
    // roteiro revisado ela vem guardada no contexto da revisão.
    let plannedBlockFits = reviewedPlan ? planningBlockFits([{ blockFits: reviewContext?.planBlockFits }]) : [];
    if (planOnlyStep) {
      const planned = await generateReviewedCarousel(generationRequest, callAI);
      checkActive();
      plannedBlockFits = planningBlockFits(planned.planningDiagnostics);
      trackEvent('carousel_plan_success', { product: 'apresentacao', slide_count: String(planned.plan?.slides?.length || 0) });
      planStepOpen = false;
      const planning = generationRequest.config.planningContext;
      const planReview = planReviewRecord({
        plan: planned.plan,
        generation: {
          topic, count: Number(count), niche: n || '', tone, audience: audience || '', imgMode: chosenMode, imgParams: effectiveAxes,
          mode: chosenNarrativeMode, creativePreset: cp, contentObjective: objectiveArg, presentationPath: presentationPathArg ?? presentationPathId,
          slideTextDensity: densityArg ?? td, cardVisualStyle: cardStyleArg, visualPreset: visualPresetArg === undefined ? effectiveVisualPreset : visualPresetArg,
          preserveBrandIdentity, keepBrandIdentity, brandColorSource, brandVisualOverrides, fetchImagesNow,
          // A escrita a partir do roteiro aprovado usa a mesma quantidade de imagens.
          imageDensity: generationRequest.config.imageDensity,
        },
        sources: planning.sources,
        referenceVisualRecord: referenceVisual?.record || null,
        planningBrief,
        userInstructions: generationRequest.config.userInstructions,
        kitColors: planning.kitColors,
        referenceColors,
        kitReferenceWithoutText: planning.kitReferenceWithoutText,
        planBlockFits: plannedBlockFits,
      });
      if (planReview) {
        // A paleta e a leitura da referência ficam no kit como no fim da geração
        // completa: a sincronização as mantém presas às referências até a escrita.
        const reviewCommitKit = referenceVisual ? history.getState().styleKit : null;
        const reviewVisual = referenceVisual ? await resolveReferenceVisualRecordForKit(
          referenceVisual.record, referenceKit, reviewCommitKit, {
            loadSources: () => resolveImageReferences(reviewCommitKit, null, null, null), signal: job.signal,
          }) : null;
        checkActive();
        // Fora do histórico (setSilent), como toda gravação do roteiro em revisão:
        // Desfazer nunca volta para um estado com roteiro pendente.
        history.setSilent(d => {
          const boundVisual = reviewVisual ? referenceVisualRecordForKit(reviewVisual, reviewCommitKit, d.styleKit) : null;
          return {
            ...d, presentationPlanReview: planReview,
            ...(referencePaletteField || boundVisual ? { styleKit: { ...normalizeStyleKit(d.styleKit),
              ...(referencePaletteField ? { referencePalette: referencePaletteField } : {}),
              ...(boundVisual ? { referenceVisual: boundVisual } : {}),
            } } : {}),
          };
        });
        // O roteiro agora aparece no editor da revisão, não na prévia de leitura.
        setCreationPreviewPlan(null);
        setCreationPreviewTotalCount(0);
        return { cancelled: false, planReady: true };
      }
      // Roteiro sem o mínimo de slides da revisão: a geração segue completa com
      // esse mesmo roteiro, sem planejar de novo.
      unreviewedPlan = planned.plan;
      trackEvent('carousel_generate_start', generationStartProps);
    }
    const { result: generatedResult, reviewStatus, plan: generationPlan, socialPlan: generationSocialPlan, incomplete: generationIncomplete = false, interruptionReason: generationInterruptionReason, writingDiagnostics: generationWritingDiagnostics = [], reviewDiagnostics: generationReviewDiagnostics = [], planningDiagnostics: generationPlanningDiagnostics = [], ownScriptReport = null, creativeDirection: carouselCreativeDirection = null, completedCount: generatedCount, totalCount: requestedCount, violations: editorialViolations = [], issues: editorialIssues = [], materialGaps = [], repetitionNotice = '', repetitionRemaining = [], closingCtaNotice = '' } = await generateReviewedCarousel(unreviewedPlan
      ? { ...generationRequest, config: { ...generationRequest.config, planOnly: false, approvedPlan: unreviewedPlan } }
      : generationRequest, callAI);
    checkActive();
    // Modo livre: os trechos de negrito do roteiro (design.emphasis) saem em
    // **…** no texto final, uma vez cada, depois da revisão.
    // Teste 6 (itens 5 e 6): no modo livre, pares de personalidade viram o
    // bloco comparison e o eyebrow vazio ganha rótulo, sem IA.
    const result = isPresentationGeneration && effectiveVisualPresetDef?.isFree ? (ownScript ? finishFreeDraft(generatedResult, { literal: true }) : finishFreeDraft(generatedResult)) : generatedResult;
    if (reviewStatus === 'unavailable') toast('Texto gerado. A revisão automática não foi concluída; mantive a primeira versão.', 'warning', 6500);
    if (reviewStatus === 'fitted') toast('Encurtei o texto que não cabia no layout da apresentação.', 'warning', 6500);
    if (!isPresentationGeneration && ownScriptReport?.movedToCaption?.length) {
      toast(ownScriptCarouselNotice({ movedToCaption: ownScriptReport.movedToCaption, captionOverLimit: ownScriptReport.captionOverLimit }), 'warning', 9000);
    }
    // MF-11: Estudo de caso sem ponto de partida no material vira lista de
    // fatos; o aviso fica fora do slide.
    // Reteste 22/11: vale também para o carrossel (Contar uma história, Ir a
    // fundo) e para a Aula; checa o material, com ou sem revisão.
    const pathMaterialNotice = !remix
      ? narrativeModeMaterialNotice(isPresentationGeneration ? presentationPathId : effectiveMode, materialNoticeSourceText(topic, { factualSource: materialFactualSource, presentationSources }))
      : '';
    if (reviewStatus === 'needs_attention') {
      toast(generationIncomplete
        ? `Preservei ${generatedCount} de ${requestedCount} slides. ${presentationInterruptionMessage(generationInterruptionReason) || 'A geração parou antes de completar a apresentação.'} Confira o rascunho no editor.`
        : isPresentationGeneration
        ? `Preservei o texto completo. Confira as informações e o encaixe dos slides antes de exportar.${fetchImagesNow ? ' As imagens seguem sendo geradas.' : ''}`
        : `Rascunho preservado. Confira as informações e o tamanho dos textos antes de exportar.${fetchImagesNow ? ' As imagens seguem sendo geradas.' : ''}`, 'warning', 10000);
      // ZEUS 6 (02/12): aviso de texto não segura mais as imagens. A pessoa pediu
      // "texto e imagens" e recebia só texto, sem saber como seguir. A imagem
      // depende da cena do slide, não do ajuste fino do texto. Só a geração
      // interrompida (deck incompleto) continua sem gastar crédito.
      if (generationIncomplete) fetchImagesNow = false;
    }
    if (!result?.slides?.length) { setGenProgress(null); throw new Error('IA não retornou slides. Tente um tema mais específico.'); }
    setGenProgress({ phase: 'text', current: isPresentationGeneration ? 4 : 3, total: isPresentationGeneration ? 5 : 3, label: isPresentationGeneration ? 'Etapa 4 de 5 · Compondo a apresentação' : 'Etapa 3 de 3 · Montando os cards' });

    // O modal aplica o preset e dispara a geração no mesmo gesto. Não dependemos
    // do próximo render do React: a marca efetiva já nasce com a paleta/fontes
    // escolhidas, evitando que o primeiro lote use o preset anterior.
    const textOnlyPlan = imageGenerationAvailability.reason === 'plan_without_images' && !isPresentationGeneration;
    const generationPresetId = effectiveVisualPreset || (textOnlyPlan ? 'minimal_clean' : null);
    const presetBrand = generationPresetId && !preserveBrandIdentity
      ? applyVisualPreset(brand, generationPresetId, visualPresets, { keepBrandIdentity: keepBrandIdentity && generationPresetId === effectiveVisualPreset })
      : brand;
    let generationBrand = {
      ...presetBrand,
      ...(((projectDesignInstructions || carouselReferenceColors.length) && !effectiveVisualPreset && !brand.visualIdentityLocked && !preserveBrandIdentity)
        // Carrossel com referência no kit: cores da imagem por papel; as
        // escritas no kit vêm logo abaixo e continuam vencendo.
        ? projectDesignBrandPatch(carouselReferenceColors.length
          ? projectDesignWithReferencePalette(result.projectDesign, carouselReferenceColors, { kitColors: Object.values(explicitBrandColorsFromKit(styleKit)) })
          : result.projectDesign)
        : {}),
      ...explicitBrandColorsFromKit(styleKit),
      // Escolhas feitas nos controles do assistente prevalecem sobre cores
      // descritas em um briefing antigo, sem alterar o preset de origem.
      ...sanitizeCustomVisualPresetBrand(brandVisualOverrides),
    };
    // Modo livre (docs/product/modo-livre-apresentacao.md): paleta e fontes do
    // deck. Cores do kit e escolhas do assistente substituem as do padrão; o
    // código completa o resto. A marca do projeto segue o deck.
    const freeDeckDesign = isPresentationGeneration && effectiveVisualPresetDef?.isFree
      ? freeDeckDesignFor(generationPlan)
      : null;
    if (freeDeckDesign) generationBrand = { ...generationBrand, ...freeBrandPatch(freeDeckDesign) };
    let finalSocialPlan = generationSocialPlan;
    let socialDeckDesign = isSocialFreeGeneration ? (remix
      ? doc.socialDeckDesign || doc.socialPlan?.deckDesign || sourceSlides.find(isFreeSocialSlide)?.socialDeckDesign
      : generationSocialPlan?.deckDesign || result.deckDesign) : null;
    if (isSocialFreeGeneration && remix) generationBrand = { ...brand };
    else if (socialDeckDesign) generationBrand = { ...generationBrand, ...freeBrandPatch(socialDeckDesign) };
    if (generationBrand.logoImageId) {
      try {
        const hydratedLogo = await resolveLogoDataUrl(generationBrand, {});
        generationBrand = { ...generationBrand, logo: hydratedLogo || null };
      } catch { generationBrand = { ...generationBrand, logo: null }; }
    }
    let projectLogoAsset = null;
    if (styleKit?.logoOnGenerate !== false && styleKit?.logo) {
      try {
        const logoUrl = await resolveLogoDataUrl(generationBrand, styleKit);
        if (logoUrl) projectLogoAsset = {
          logoImageId: styleKit.logo.imageId || null,
          logoImage: logoUrl,
        };
      } catch { /* logo opcional — geração segue sem bloquear */ }
    }
    if (!projectLogoAsset && styleKit?.logoOnGenerate !== false && generationBrand.logo) {
      projectLogoAsset = {
        logoImageId: generationBrand.logoImageId || null,
        logoImage: generationBrand.logo,
      };
    }
    const resolvedImgMode = normalizeSlideImgMode(chosenMode || 'dalle');
    const nSlides = result.slides.length;

    const visualSlideOverrides = generationPresetId
      ? getSlideOverridesForPreset(generationPresetId, visualPresets)
      : {};
    // Ficha visual: opcional e à prova de falha. Sem ela (ou inválida) as
    // imagens são pedidas como antes. Remix conserva a ficha do projeto.
    const generationVisualBible = isPresentationGeneration
      ? null
      : (remix ? (doc.visualBible || null) : normalizeVisualBible(result.visualBible));
    const generationRhythm = [];
    const generationStageAt = (index, raw) => {
      const stageIndex = presentationStages.length <= 1 || nSlides <= 1
        ? 0
        : Math.round((index * (presentationStages.length - 1)) / (nSlides - 1));
      return { ...(presentationStages[stageIndex] || {}), deliveryMode: presentationRoute?.deliveryMode, ...(raw?.presentationPlan ? { visualRole: raw.presentationPlan.visualRole, purpose: raw.presentationPlan.purpose } : {}) };
    };
    const carouselDensityActive = generationRequest.config.carouselImageDensity !== 'all';
    let newSlides = remix ? mergeRemixedSlides(sourceSlides, result.slides, fetchImagesNow) : result.slides.map((s, i) => {
      let q = textOnlyPlan ? '' : ((s.imageQuery ?? s.image_query) || '').trim();
      const sourceHosts = collectSourceHosts(
        material?.content,
        material?.sources,
        material?.context,
        styleKit?.contextMd,
        styleKit?.stylePrompt,
      );
      // Já tenho o roteiro: o texto é o da pessoa; nenhuma limpeza de rótulo ou nota.
      const title = restoreSourceHosts(ownScript ? String(s.title ?? '').trim() : stripLeadingSlideCardLabel(String(s.title ?? '').trim()), sourceHosts);
      const subtitle = restoreSourceHosts(ownScript ? String(s.subtitle ?? '').trim() : stripLeadingSlideCardLabel(String(s.subtitle ?? '').trim()), sourceHosts);
      const stage = isPresentationGeneration ? generationStageAt(i, s) : {};
      // Resolve uma única vez a composição efetiva antes de decidir se o
      // slide precisa de imagem. Presets personalizados mantêm a composição
      // livre do usuário e, por isso, não recebem fallback automático.
      const compositionOverrides = isPresentationGeneration && !effectiveVisualPresetDef?.isCustom
        ? getPresentationCompositionOverrides(effectiveVisualPreset, {
            slide: s,
            stage,
            index: i,
            count: nSlides,
            previous: generationRhythm,
            next: i + 1 < nSlides ? { slide: result.slides[i + 1], stage: generationStageAt(i + 1, result.slides[i + 1]) } : null,
            deckDesign: freeDeckDesign,
          })
        : {};
      generationRhythm.push(compositionOverrides);
      // Fallback: capa e encerramento de Cultura/Perso Hybrid SEMPRE devem ter foto
      // (full-bleed). Se a IA omitiu imageQuery, gera uma a partir do título+subtitle
      // em inglês básico — o pipeline DALL·E ainda passa.
      const isFullBleedSlot =
        (isTendenciaCulturaPreset(cp) && (i === 0 || i === nSlides - 1)) ||
        (isPersoHybridDensity(cp, td) && i <= 1);
      if (!isSocialFreeGeneration && !textOnlyPlan && !q && isFullBleedSlot && (title || subtitle)) {
        const seed = `${title} ${subtitle}`.trim().slice(0, 120);
        q = `editorial photo illustrating: ${seed} — cinematic, documentary mood, natural lighting`;
        console.warn(`[handleGenerate] IA omitiu imageQuery do slide ${i+1} (full-bleed) — usando fallback baseado em título.`);
      }
      // Em apresentações, imageQuery vazia é uma decisão editorial explícita.
      // O padrão visual não deve convertê-la em fotografia ou prova gerada.
      const base = {
        ...mkSlide(i + 1, generationBrand),
        title,
        subtitle,
        imageQuery: q,
        imgMode: resolvedImgMode,
        bgImage: null,
        layout: i === 0 ? 'mc' : 'bl',
        align: i === 0 ? 'center' : 'left',
        useCultureLayout: false,
        // Card que a quantidade de imagens deixou sem foto: composição sem a
        // faixa reservada (a faixa vazia ficaria como buraco no card).
        photoRegion: (projectDesignInstructions && result.projectDesign?.layout === 'fullbleed') || (carouselDensityActive && !q) ? 'full' : cvStyle,
        ...(projectDesignInstructions && result.projectDesign?.layout === 'fullbleed' && q
          ? { composition: i === nSlides - 1 ? 'cta_close' : 'hook_fullbleed' } : {}),
        ...visualSlideOverrides,
      };

      if (isSocialFreeGeneration) {
        const rawBody = typeof s.bodyAfterImage === 'string' ? s.bodyAfterImage
          : typeof s.body_after_image === 'string' ? s.body_after_image : '';
        return {
          ...base,
          bodyAfterImage: restoreSourceHosts((ownScript ? rawBody.trim() : stripLeadingSlideCardLabel(rawBody.trim())), sourceHosts),
          eyebrow: s.eyebrow || '',
          scene: s.scene || null,
          avoid: s.avoid || [],
          design: s.design,
          socialPresetId: 'social_free',
          socialPlan: s.socialPlan,
          socialDeckDesign,
          socialFreeDesign: s.socialFreeDesign,
          presentationBlocks: normalizePresentationBlocks(s.presentationBlocks),
          photoRegion: 'full',
          useCultureLayout: false,
          overlay: 0,
        };
      }
      if (isApresentacaoPreset(cp)) {
        const rawBodyAfterImage = typeof s.bodyAfterImage === 'string'
          ? s.bodyAfterImage
          : typeof s.body_after_image === 'string'
            ? s.body_after_image
            : '';
        const presetAlign = compositionOverrides.align || base.align || 'left';
        const deckLayout = compositionOverrides.layout || (
          presetAlign === 'center'
            ? 'mc'
            : i === 0
              ? (base.layout || 'tl')
              : i === nSlides - 1
                ? (presetAlign === 'right' ? 'mr' : 'ml')
                : (i % 2 === 0 ? 'mr' : 'ml')
        );
        return {
          ...base,
          ...compositionOverrides,
          layout: deckLayout,
          align: presetAlign,
          photoRegion: compositionOverrides.photoRegion || 'full',
          useCultureLayout: false,
          bodyAfterImage: restoreSourceHosts((ownScript ? rawBodyAfterImage.trim() : stripLeadingSlideCardLabel(rawBodyAfterImage.trim())), sourceHosts),
          eyebrow: s.eyebrow || '',
          presentationPlan: s.presentationPlan || null,
          ...(s.presentationPlan ? { presentationQualityVersion: 1, photoFraming: 'auto' } : {}),
          presentationBlocks: normalizePresentationBlocks(s.presentationBlocks),
          caption: s.speakerNotes || '',
          // Texto que saiu do slide para as notas (botão "Trazer de volta para o slide").
          ...(Array.isArray(s.notesFromSlide) && s.notesFromSlide.length ? { notesFromSlide: s.notesFromSlide } : {}),
          presentationStageId: stage.id || null,
          presentationStageLabel: stage.label || '',
          showSwipeCue: false,
          overlay: compositionOverrides.overlay ?? (
            i === 0 ? Math.max(55, Number(base.overlay) || 60) : (Number(base.overlay) || 45)
          ),
        };
      }
      if (isTendenciaCulturaPreset(cp)) {
        let rawBody = typeof s.bodyAfterImage === 'string'
          ? s.bodyAfterImage
          : typeof s.body_after_image === 'string'
            ? s.body_after_image
            : '';
        let bodyAfterImage = restoreSourceHosts((ownScript ? rawBody.trim() : stripLeadingSlideCardLabel(rawBody.trim())), sourceHosts);
        const ct = coerceCultureTone(s.cultureTone ?? s.culture_tone);

        let overlay = 0;
        const fullBleed = i === 0 || i === nSlides - 1;
        if (fullBleed) {
          bodyAfterImage = '';
          overlay = q ? 70 : 0;
        } else if (q && bodyAfterImage) {
          overlay = 0;
        } else if (q) {
          overlay = 70;
        }
        return { ...base, bodyAfterImage, cultureTone: ct, overlay };
      }

      if (persoHybridActive) {
        let rawBody = typeof s.bodyAfterImage === 'string'
          ? s.bodyAfterImage
          : typeof s.body_after_image === 'string'
            ? s.body_after_image
            : '';
        let bodyAfterImage = restoreSourceHosts((ownScript ? rawBody.trim() : stripLeadingSlideCardLabel(rawBody.trim())), sourceHosts);
        const ct = coerceCultureTone(s.cultureTone ?? s.culture_tone);
        let overlay = 0;
        const fullBleedPair = i <= 1;

        if (fullBleedPair) {
          bodyAfterImage = '';
          overlay = q ? 70 : 0;
          return { ...base, bodyAfterImage, cultureTone: ct, overlay, useCultureLayout: false };
        }

        const sandwichRow = !!(q && bodyAfterImage);
        if (sandwichRow) overlay = 0;
        else if (q) overlay = 70;
        return {
          ...base,
          bodyAfterImage,
          cultureTone: ct,
          overlay,
          useCultureLayout: true,
        };
      }

      return { ...base, overlay: q ? 70 : 0 };
      });
    if (!remix && !isSocialFreeGeneration) {
      newSlides = attachGenerationCanvasLayouts(newSlides, { creativePreset: cp, slideTextDensity: td });
    }
    if (remix && isSocialFreeGeneration) {
      const preserved = preserveSocialFreeRemix({
        sourceSlides, slides: newSlides, generatedSlides: result.slides,
        socialPlan: doc.socialPlan, deckDesign: socialDeckDesign,
        withImages: fetchImagesNow, formato: generationFormat,
      });
      newSlides = preserved.slides;
      finalSocialPlan = preserved.socialPlan;
      socialDeckDesign = preserved.socialDeckDesign;
    }
    // Antes de compor: a composição reserva o canto da logo que o card já tem.
    if (!remix) {
      newSlides = applyGenerationLogoPolicy(newSlides, {
        enabled: styleKit?.logoOnGenerate !== false,
        projectLogoAsset,
        hasBrandLogo: !!(generationBrand?.logo || generationBrand?.logoImageId),
      });
    }
    if (!remix && !isPresentationGeneration) {
      // Marca efetiva e formato entram na conta: a composição já nasce acima
      // do selo/barra do rodapé e respeita o alinhamento declarado pelo preset.
      newSlides = applySocialVisualComposition(newSlides, {
        preset: effectiveVisualPresetDef,
        photoRegion: cvStyle,
        brand: generationBrand,
        formato: fmt && fmt !== 'apresentacao' ? fmt : 'carrossel',
        // O modo narrativo muda o ritmo de funções dos cards, nunca a família.
        narrative: effectiveMode,
        ...(isSocialFreeGeneration ? { deckDesign: socialDeckDesign, plan: generationSocialPlan } : {}),
      });
    }
    if (!remix && !isSocialFreeGeneration) {
      newSlides = autoAdjustOnGenerate
        ? autoAdjustSlides(newSlides, { creativePreset: cp, fmt: isPresentationGeneration ? 'apresentacao' : fmt })
        : applyFinalizeCanvasMarginsToSlides(newSlides, isPresentationGeneration ? 'apresentacao' : fmt);
    }
    const visualQuality = isPresentationGeneration && !remix
      ? repairPresentationLayouts(newSlides, { fmt: 'apresentacao' })
      : null;
    if (visualQuality) {
      setGenProgress({ phase: 'text', current: 5, total: 5, label: 'Etapa 5 de 5 · Conferindo as áreas de texto, imagem e logo' });
      newSlides = visualQuality.slides;
      if (!visualQuality.ok) toast('A apresentação foi montada. Revise a composição antes de exportar.', 'warning', 6500);
    }
    // Uma foto enviada ou reposicionada enquanto o texto era gerado pertence
    // ao usuário. Mesclamos essa mídia antes do commit e não geramos outra
    // imagem para o mesmo card; os demais cards continuam normalmente.
    const concurrentMedia = mergeGeneratedSlidesWithConcurrentMedia(
      newSlides,
      sourceSlides,
      slidesLiveRef.current,
    );
    newSlides = concurrentMedia.slides;
    const concurrentMediaSlideIds = concurrentMedia.protectedSlideIds;
    const socialVisualIssues = isSocialFreeGeneration ? socialFreeDeckViolations(newSlides, { formato: generationFormat }) : [];
    checkActive();
    if (!remix) {
      lastGenerateArgsRef.current = {
        topic, count, niche: n, tone, audience, announcement,
        imgParams: effectiveAxes, mode: effectiveMode, creativePreset: cp,
        contentObjective: objective, slideTextDensity: td, cardVisualStyle: cvStyle,
        presentationPath: presentationPathId,
      };
      setHasLastGenerate(true);
    }
    const referenceVisualCommitKit = referenceVisual ? history.getState().styleKit : null;
    const verifiedReferenceVisual = referenceVisual ? await resolveReferenceVisualRecordForKit(
      referenceVisual.record, referenceKit, referenceVisualCommitKit, {
        loadSources: () => resolveImageReferences(referenceVisualCommitKit, null, null, null), signal: job.signal,
      }) : null;
    checkActive();
    if (creationValidatedDraftRef.current?.job === job) creationValidatedDraftRef.current = null;
    // Toda geração que troca os slides tira antes o roteiro em revisão, fora do
    // histórico: o passo que Desfazer recupera é o projeto de antes, sem roteiro pendente.
    history.setSilent(d => (d.presentationPlanReview ? { ...d, presentationPlanReview: null } : d));
    history.set(d => {
      // A nuvem pode ter canonizado os IDs enquanto a IA respondia. Só
      // transporta a leitura quando o kit atual comprova os mesmos originais.
      const boundReferenceVisual = verifiedReferenceVisual
        ? referenceVisualRecordForKit(verifiedReferenceVisual, referenceVisualCommitKit, d.styleKit) : null;
      return ({
      ...d, brand: generationBrand, slides: newSlides, mode: effectiveMode, creativePreset: cp,
      // Roteiro revisado virou apresentação: a quantidade do projeto passa a ser a do roteiro
      // aprovado, mesmo quando a escrita para no meio e há menos slides prontos.
      ...(reviewedPlan || carouselReviewed ? { quickCardCount: (reviewedPlan || carouselReviewed).plan.slides.length } : {}),
      ...(isPresentationGeneration ? {} : { visualBible: generationVisualBible }),
      ...(isPresentationGeneration
        ? { fmt: 'apresentacao', productKind: 'apresentacao', presentationPath: presentationPathId }
        : {
            fmt: fmt && fmt !== 'apresentacao' ? fmt : 'carrossel',
            productKind: 'carrossel',
          }),
      visualPreset: generationPresetId || null,
      ...(freeDeckDesign ? { presentationDeckDesign: freeDeckDesign } : {}),
      ...(isSocialFreeGeneration ? {
        socialPlan: finalSocialPlan,
        socialDeckDesign,
        socialQuality: {
          version: 1,
          reviewStatus,
          reviewDiagnostics: generationReviewDiagnostics,
          issues: socialVisualIssues,
          checkedAt: new Date().toISOString(),
        },
      } : { socialPlan: null, socialDeckDesign: null, socialQuality: null }),
      // Paleta extraída da referência, guardada com o kit do projeto.
      ...(referencePaletteField || boundReferenceVisual ? { styleKit: { ...normalizeStyleKit(d.styleKit),
        ...(referencePaletteField ? { referencePalette: referencePaletteField } : {}),
        ...(boundReferenceVisual ? { referenceVisual: boundReferenceVisual } : {}),
      } } : {}),
      presentationDesignSystemId: isPresentationGeneration
        ? (effectiveVisualPresetDef?.sourceId || null)
        : undefined,
      presentationDesignSystemVersion: isPresentationGeneration
        ? (effectiveVisualPresetDef?.sourceVersion || null)
        : undefined,
      slideTextDensity: td, contentObjective: objective, editorialReviewStatus: reviewStatus,
      // Spec 1.1 entrega 5: achados da auditoria de imagem valem só para a geração que os produziu.
      imageAuditFindings: [],
      // MF-11 / reteste 22/11: aviso de modo sem base no material, fixo no projeto.
      // QA 24/11 (texto 1): a lacuna do briefing fica aqui, fora do slide.
      // RT24 (texto 1): o slide que ainda repete outro é avisado no mesmo lugar.
      materialNotice: [pathMaterialNotice, materialGapNotice(materialGaps), repetitionNotice, closingCtaNotice].filter(Boolean).join(' '),
      // Já tenho o roteiro: slides montados em código entram no mesmo aviso.
      ...(isPresentationGeneration && ownScriptReport?.composedInCode?.length ? { materialNotice: [pathMaterialNotice, materialGapNotice(materialGaps), repetitionNotice, closingCtaNotice,
        ownScriptPresentationNotice(ownScriptReport)].filter(Boolean).join(' ') } : {}), presentationMaterialNotice: undefined,
      // Já tenho o roteiro no carrossel: texto levado para a legenda e cards montados em código.
      ...(!isPresentationGeneration && ownScriptCarouselNotice(ownScriptReport) ? { materialNotice: [pathMaterialNotice, materialGapNotice(materialGaps), repetitionNotice, closingCtaNotice,
        ownScriptCarouselNotice(ownScriptReport)].filter(Boolean).join(' ') } : {}),
      // Teste 4 (25/11): repetição que o reparo não resolveu entra no bloco de
      // revisão com os slides, sem mudar o status (não vira rascunho).
      editorialReviewIssues: [...(reviewStatus === 'needs_attention' ? (editorialViolations.length ? editorialViolations : editorialIssues) : []), ...repetitionRemaining].map(issue => ({
            slideIndex: issue.slideIndex ?? null,
            field: issue.field || null,
            kind: issue.kind || null,
            category: issue.category || null,
            ...(typeof issue.code === 'string' ? { code: issue.code } : {}),
            ...(Number.isInteger(issue.completedCount) ? { completedCount: issue.completedCount, totalCount: issue.totalCount } : {}),
            ...(presentationInterruptionMessage(issue.interruptionReason) ? { interruptionReason: issue.interruptionReason } : {}),
            ...(typeof issue.claim === 'string' ? { claim: issue.claim.slice(0, 240) } : {}),
            // Reteste 37ef9da (N1): o aviso diz qual título de reserva entrou.
            ...(typeof issue.fallbackTitle === 'string' && issue.fallbackTitle ? { fallbackTitle: issue.fallbackTitle.slice(0, 120) } : {}),
          })),
      ...(generationPlan ? {
        presentationPlan: generationPlan,
        presentationQuality: {
          version: 1,
          reviewStatus,
          ...(generationIncomplete ? { incomplete: true, completedCount: generatedCount, totalCount: requestedCount } : {}),
          ...(presentationInterruptionMessage(generationInterruptionReason) ? { interruptionReason: generationInterruptionReason } : {}),
          writingDiagnostics: generationWritingDiagnostics,
          ...(() => {
            const planBlockFits = plannedBlockFits.length ? plannedBlockFits : planningBlockFits(generationPlanningDiagnostics);
            return planBlockFits.length ? { planBlockFits } : {};
          })(),
          // Reteste 0b1cb62 (D06): motivo de cada tentativa da revisão.
          reviewDiagnostics: generationReviewDiagnostics,
          // Diretor criativo (02/12): aplicado, mantido o roteiro ou falha, com o motivo.
          ...(generationPlan.creativeDirection ? { creativeDirection: generationPlan.creativeDirection } : {}),
          repairs: visualQuality?.repairs || [],
          issues: visualQuality?.issues || [],
          checkedAt: new Date().toISOString(),
        },
      } : !isPresentationGeneration ? { presentationPlan: null, presentationQuality: null } : {}),
      // Diretor criativo no carrossel (03/12): aplicado, parcial, mantido ou
      // falha, com o motivo (como presentationQuality.creativeDirection).
      carouselCreativeDirection: !isPresentationGeneration && carouselCreativeDirection ? carouselCreativeDirection : null,
      editorialContext: {
        topic,
        niche: n || '',
        generatedAt: new Date().toISOString(),
        suggestedStructureId: isPresentationGeneration
          ? presentationPathId
          : performanceGuidance.preferredStructureId,
      },
      });
    });
    setCreationPreviewSlides(newSlides);
    setCreationPreviewCompletedCount(newSlides.length);
    setCreationPreviewPhase(['needs_attention', 'unavailable'].includes(reviewStatus) ? reviewStatus : 'reviewed');
    setActiveIdx(0); setShellView('project');
    // A IA escreveu subtítulos, logo eles têm de aparecer. Vários padrões visuais
    // versões antigas podiam deixar `subtitleVisible: false` gravado no projeto e
    // esconder o texto recém-gerado sem o utilizador perceber.
    if (!remix && newSlides.some((sl) => String(sl.subtitle || '').trim())) {
      setBrand((b) => (b?.subtitleVisible === false ? { ...b, subtitleVisible: true } : b));
    }
    const quickTplSynced = isQuickTemplatePreset(cp) ? TEMPLATES.find((x) => x.id === quickTemplateIdFromPreset(cp)) : null;
    if (quickTplSynced && !remix && !preserveBrandIdentity && !effectiveVisualPreset) {
      const pal = PALETTES[quickTplSynced.palette] || PALETTES[0];
      setBrand((b) => ({
        ...b,
        bg: pal.bg,
        titleColor: pal.title,
        subtitleColor: pal.subtitle,
        textColor: pal.text,
        accent: pal.accent,
      }));
    }
    if (isMobile) {
      setTab(appMode === 'criador' ? 'ajustes' : 'narrativa');
      setDrawerOpen(true);
    }
    if (n) setNiche(n);
    if (result.caption) setCaption(result.caption);

    // GPT Image: preenche bgImage assincronamente (slide a slide)
    // Guard contra race-condition: cancela qualquer loop anterior ainda em voo.
    if (imgGenAbortRef.current) imgGenAbortRef.current.cancelled = true;
    const abort = { cancelled: false };
    imgGenAbortRef.current = abort;

    let imgFailCount = 0;
    let imgQuotaStop = false;

    // A leitura desta geração. O remix social não a reaplica no lote; uma
    // foto regenerada depois a reutiliza pelo plano salvo.
    const generationReferenceVisualAnalysis = isSocialFreeGeneration
      ? (remix ? null : generationSocialPlan?.referenceVisualAnalysis)
      : generationPlan?.referenceVisualAnalysis;
    if (fetchImagesNow) {
      if (hasOpenAI) {
        const slidesWithImage = newSlides.map((sl, i) => ({
          sl, slideId:sl.id, i, q:result.slides[i]?.imageQuery || sl.imageQuery,
          expectedImageIdentity:slideImageIdentity(sl),
        }))
          // Modo livre: página que o diretor deixou sem foto não pede imagem.
          .filter(x => !concurrentMediaSlideIds.has(x.slideId) && !slideSkipsImageGeneration(x.sl) && !!(x.q && String(x.q).trim()));
        // Direção de arte, parte 4: a arte de fundo conta 1 imagem a mais no lote.
        const wantsDeckArt = (isPresentationGeneration || isSocialFreeGeneration) && deckNeedsArt(newSlides);
        const totalImgs = slidesWithImage.length + (wantsDeckArt ? 1 : 0);
        let doneImgs = 0;
        const attemptedImageSlideIds = new Set();
        // Spec 1.1 entrega 5: imagens deste laço, em memória, para o mosaico da auditoria.
        const auditImages = [];
        // MF-03: a primeira imagem gerada com a pessoa da ficha vira referência
        // de identidade para os cards seguintes em que ela aparece.
        const personAnchor = { url: null };
        const anchorPerson = !isPresentationGeneration && visualBibleHasPerson(generationVisualBible);
        setGenProgress({ phase: 'images', current: 0, total: totalImgs, label: `Gerando imagens (0/${totalImgs})…` });
        for (const { slideId, i, q, expectedImageIdentity } of slidesWithImage) {
          if (abort.cancelled || activeProjectRef.current !== generationProjectId) break;
          attemptedImageSlideIds.add(slideId);
          // FE-10: confere o alvo antes de pagar. Card apagado, com foto nova ou
          // com imagem avulsa em andamento sai do lote sem chamada e sem falha.
          if (imageBatchSkipReason({ slides: history.getState()?.slides, slideId, expectedImageIdentity, generatingIds: slideImgGenIdsRef.current })) {
            doneImgs++;
            continue;
          }
          slideImgGenIdsRef.current.add(slideId);
          setSlideImgGenBusy(prev => ({ ...prev, [slideId]:true }));
          setGenProgress({
            phase: 'images',
            current: doneImgs,
            total: totalImgs,
            label: `Gerando imagem do ${isPresentationGeneration ? 'slide' : 'card'} ${i+1} (${doneImgs+1}/${totalImgs})…`,
          });
          try {
            checkActive();
            // Diretor criativo (02/12): sem a foto de estilo do kit quando a cena é
            // dirigida e a leitura está gravada (Livre de apresentação e, desde
            // 03/12, Livre social). Mesma proporção que composeImageDirection usa.
            const baseRefs = presentationStyleAttachments({
              slide: newSlides[i], fmt: isPresentationGeneration ? 'apresentacao' : (fmt && fmt !== 'apresentacao' ? fmt : 'carrossel'), referenceVisualAnalysis: generationReferenceVisualAnalysis,
              baseRefs: await resolveImageReferences(referenceKit, newSlides[i]?.refImage, newSlides[i]?.refImageId || newSlides[i]?.refImageAssetId, newSlides[i]?.imageReferences),
            });
            // Reteste T04: a âncora vai em toda imagem com pessoa na cena. Reteste
            // 0b1cb62 (E04): cena sem pessoa não recebe a âncora nem a pessoa da ficha.
            const anchorPlan = anchorPerson
              ? planPersonAnchor({ visualBible: generationVisualBible, imageQuery: q, anchorUrl: personAnchor.url, refCount: baseRefs.length })
              : { refImages: [], direction: '', canBecomeAnchor: false, excludeEntityIds: [] };
            // As referências podem demorar; a foto do card pode ter mudado nesse tempo.
            if (imageBatchSkipReason({ slides: history.getState()?.slides, slideId, expectedImageIdentity })) {
              doneImgs++;
              continue;
            }
            const url = await generateDALLEWithRetry(q, openaiKey, effectiveAxes, {
              signal: job.signal,
              refImages: [...baseRefs, ...anchorPlan.refImages],
              imageDirection: composeImageDirection({
                styleKit: referenceKit,
                slide: newSlides[i],
                referenceVisualAnalysis: generationReferenceVisualAnalysis,
                fmt: isPresentationGeneration ? 'apresentacao' : (fmt && fmt !== 'apresentacao' ? fmt : 'carrossel'),
                visualBible: isPresentationGeneration ? null : generationVisualBible,
                anchorPlan,
                baseReferenceCount: baseRefs.length,
                // Painel planejado: sinalizado à parte; não desliga a direção de arte padrão.
                presentationPanel: !!generationPlan,
                // A mesma família enviada ao modelo de texto, agora em inglês para o gerador.
                presentationFamily: isPresentationGeneration && !effectiveVisualPresetDef?.isCustom ? (effectiveVisualPreset || '') : '',
                // Spec 1.1 (referência): a referência do kit vai em toda imagem;
                // as cenas dos outros slides entram no pedido para variar a cena.
                deckSlides: isPresentationGeneration || isSocialFreeGeneration ? newSlides : null,
                slideIndex: i,
              }),
              aspectRatio: generationPlan
                ? presentationPhotoAspectRatio(newSlides[i])
                : isPresentationGeneration ? '16:9'
                  : imageAspectRatioForSlide(newSlides[i], fmt && fmt !== 'apresentacao' ? fmt : 'carrossel'),
              onPromptPlan: plan => imagePromptCutGateRef.current(plan, generationProjectId),
              usageContext: {
                projectId: generationProjectId,
                projectName: activeEntry?.name || '',
                cardId: slideId,
                cardNumber: i + 1,
              },
            });
            checkActive();
            if (anchorPlan.canBecomeAnchor && !personAnchor.url && typeof url === 'string' && url.startsWith('data:image/')) personAnchor.url = url;
            const patchImg = await guardarImagemDoSlide(url);
            checkActive();
            const liveTarget = activeProjectRef.current === generationProjectId
              ? slidesLiveRef.current?.find((slide) => slide.id === slideId)
              : null;
            if (!liveTarget || slideImageIdentity(liveTarget) !== expectedImageIdentity) {
              if (patchImg.bgImageId) imageDelete(patchImg.bgImageId).catch(() => {});
            } else if (!abort.cancelled) {
              const imagePatch = {
                ...patchImg, bgFit:'cover', bgX:50, bgY:50, bgZoom:100,
                bgImageFailed:false, bgImageError:null, bgImageSource:'ai',
              };
              setSlides(prev => applySlidePatchIfImageCurrent(prev, {
                id:slideId, expectedImageIdentity, patch:imagePatch,
              }));
              setCreationPreviewSlides(prev => applySlidePatchIfImageCurrent(prev, {
                id:slideId, expectedImageIdentity, patch:imagePatch,
              }));
              auditImages.push({ slideId, dataUrl: url });
            }
          } catch(e) {
            if (isGenerationCancelled(e) || job.signal.aborted) throw e;
            // IA-02: sem o sim para o pedido encurtado, o lote para sem marcar falha.
            if (e?.code === 'image_prompt_declined') break;
            imgFailCount++;
            console.warn(`Image gen slide ${i+1}:`, e.message);
            if (!abort.cancelled && activeProjectRef.current === generationProjectId) {
              const applyImageFailure = prev => reconcileFreeImageFallback(prev, applySlidePatchIfImageCurrent(prev, {
                id:slideId,
                expectedImageIdentity,
                patch:{ bgImageFailed:true, bgImageError:e?.code || e?.message || 'generation_failed' },
              }));
              setSlides(applyImageFailure);
              setCreationPreviewSlides(applyImageFailure);
            }
            // Quota esgotada / plano sem imagens / sessão: os restantes cards falhariam igual — pára aqui (auditoria H6).
            if (['reference_unsupported', 'reference_invalid', 'reference_storage_unconfigured', 'reference_upload_failed', 'quota_exhausted', 'plan_no_images', 'session_required', 'subscription_inactive', 'rate_limited'].includes(e?.code)) {
              if (!abort.cancelled) toast(e.message, 'error', 7000);
              imgQuotaStop = true;
              doneImgs++;
              setGenProgress({
                phase: 'images',
                current: doneImgs,
                total: totalImgs,
                label: `Geração interrompida (${doneImgs}/${totalImgs})`,
              });
              break;
            }
          } finally {
            slideImgGenIdsRef.current.delete(slideId);
            setSlideImgGenBusy(prev => { const next = { ...prev }; delete next[slideId]; return next; });
          }
          doneImgs++;
          setGenProgress({ phase: 'images', current: doneImgs, total: totalImgs, label: `Gerando imagens (${doneImgs}/${totalImgs})…` });
        }
        if (wantsDeckArt && !imgQuotaStop && !abort.cancelled && activeProjectRef.current === generationProjectId) {
          setGenProgress({ phase: 'images', current: doneImgs, total: totalImgs, label: `Gerando a arte de fundo (${doneImgs + 1}/${totalImgs})…` });
          try {
            await deckArtGenRef.current({
              projectId: generationProjectId, signal: job.signal, axes: effectiveAxes, deckSlides: newSlides, formato: generationFormat,
              referenceVisualAnalysis: generationReferenceVisualAnalysis,
              onSlides: patch => setCreationPreviewSlides(prev => applyDeckArt(prev, patch)),
            });
          } catch (e) {
            if (isGenerationCancelled(e) || job.signal.aborted) throw e;
            // IA-02: sem o sim para o pedido encurtado, a arte não sai e nada é marcado.
            // Sem a arte, as páginas ficam na cor base; não é falha de foto.
            if (e?.code !== 'image_prompt_declined') console.warn('Arte de fundo do deck:', e?.message);
            if (['quota_exhausted', 'plan_no_images', 'subscription_inactive'].includes(e?.code)) toast('A arte de fundo não foi gerada: não há crédito de imagem. As páginas ficaram na cor do deck.', 'info', 6000);
          }
          doneImgs++;
          setGenProgress({ phase: 'images', current: doneImgs, total: totalImgs, label: `Gerando imagens (${doneImgs}/${totalImgs})…` });
        }
        if (imgQuotaStop) {
          const remainingTargets = slidesWithImage
            .filter(({ slideId }) => !attemptedImageSlideIds.has(slideId));
          if (remainingTargets.length) {
            imgFailCount += remainingTargets.length;
            const stopPendingImages = prev => reconcileFreeImageFallback(prev, remainingTargets.reduce((current, target) => applySlidePatchIfImageCurrent(current, {
              id:target.slideId,
              expectedImageIdentity:target.expectedImageIdentity,
              patch:{ bgImageFailed:true, bgImageError:'batch_generation_stopped' },
            }), prev));
            setSlides(stopPendingImages);
            setCreationPreviewSlides(stopPendingImages);
          }
        }
        // Spec 1.1 entrega 5: auditoria de imagem, atrás da flag da conta. Uma
        // chamada com o mosaico, os títulos e as rules de imagem do roteiro. Só
        // aponta (slide, regra, evidência) no aviso de revisão; nunca gera
        // imagem. Falha ou modelo não configurado não bloqueiam nada.
        if (isPresentationGeneration && generationPlan && auditImages.length && !abort.cancelled
          && accessSessionRef.current?.imageAudit === true && activeProjectRef.current === generationProjectId) {
          setGenProgress({ phase: 'images', current: doneImgs, total: totalImgs, label: 'Conferindo as imagens…' });
          const auditResult = await runImageAudit({
            enabled: accessSessionRef.current?.imageAudit === true,
            plan: generationPlan,
            slides: newSlides,
            images: auditImages,
            signal: job.signal,
          });
          checkActive();
          if (auditResult.status !== 'done' && auditResult.status !== 'disabled') console.warn('[auditoria de imagem]', auditResult.status, auditResult.reason || '');
          const imageAuditFindings = auditResult.findings.map(({ slideId, ruleId, level, rule, evidence }) => ({ slideId, ruleId, level, rule, evidence }));
          if (imageAuditFindings.length && !abort.cancelled && activeProjectRef.current === generationProjectId) {
            history.set(current => ({ ...current, imageAuditFindings }));
          }
        }
        // Spec 1.1 entrega 5: fim da auditoria de imagem
      } else if (!abort.cancelled && result.slides.some(s => (s.imageQuery || '').trim())) {
        // Teste real 03/12: "texto e imagens" sem geração de imagem disponível
        // terminava com 0 imagens e nenhum aviso.
        toast(`As imagens não foram geradas: a geração de imagens não está disponível nesta conta. Os ${isPresentationGeneration ? 'slides' : 'cards'} ficaram com as áreas de foto para importar ou gerar depois.`, 'warning', 8000);
      }

      if (!abort.cancelled && imgFailCount > 0 && !imgQuotaStop) {
        toast(
          imgFailCount === 1
            ? '1 imagem não carregou após retry — toque na área da foto para tentar de novo.'
            : `${imgFailCount} imagens não carregaram após retry — toque nas áreas das fotos para tentar de novo.`,
          'warning',
          6000,
        );
      }
    } else if (reviewStatus !== 'needs_attention' && !remix && result.slides.some(s => (s.imageQuery || '').trim())) {
      toast(
        isPresentationGeneration
          ? 'Imagens não foram geradas agora. Os slides já têm áreas prontas para importar ou gerar uma imagem.'
          : 'Imagens não foram geradas agora. Já existem zonas de foto nos cards (toque na área para importar ou use «Gerar imagem»).',
        'info',
        5500,
      );
    }
      checkActive();
      if (isPresentationGeneration && generationPlan) {
        setGenProgress({ phase: 'text', current: 5, total: 5, label: 'Conferindo a apresentação renderizada…' });
        // Dois quadros não garantem que o React já desenhou os slides gravados;
        // a conferência lia a árvore antiga e era pulada sem registro.
        const renderedRoots = () => waitForRenderedSlides({
          slides: newSlides,
          getRoot: id => slideRefs.current[id],
          isCommitted: () => slidesLiveRef.current === history.getState().slides,
          // Aba em segundo plano não roda requestAnimationFrame: a espera não
          // via o desenho e a conferência que encolhe texto estourado era
          // pulada (reteste real 03/12: título do fecho cortado). O React
          // desenha mesmo escondido; um temporizador basta para seguir.
          nextFrame: () => new Promise(resolve => {
            if (typeof document !== 'undefined' && document.hidden) setTimeout(resolve, 60);
            else requestAnimationFrame(resolve);
          }),
          timeoutMs: typeof document !== 'undefined' && document.hidden ? 10_000 : 3_000,
        });
        const roots = await renderedRoots();
        checkActive();
        if (!roots) {
          history.set(d => ({ ...d, presentationQuality: {
            ...d.presentationQuality,
            renderCheckStatus: 'unavailable',
            renderRepairStatus: 'unavailable',
            renderedIssues: [{ code: 'render-not-mounted', severity: 'warning', message: 'A conferência visual não foi concluída porque os slides não terminaram de ser desenhados.' }],
          } }));
        } else {
          try {
          await runAIJob(() => waitForExportReadiness({ slides: newSlides, roots }), job.signal);
          checkActive();
          let rendered = auditRenderedPresentationLayout(roots);
          let renderRepairStatus = 'not_needed';
          // Já tenho o roteiro: o reparo por IA reescreveria o texto da pessoa;
          // o excesso vai direto para as notas, pelo passo sem IA abaixo.
          if (!ownScript && rendered.issues.some(issue => issue.code === 'render-overflow')) {
            setGenProgress({ phase: 'text', current: 5, total: 5, label: 'Ajustando os slides que ainda não cabem…' });
            const repair = await repairRenderedPresentation({
              slides: newSlides, plan: generationPlan, issues: rendered.issues,
              presentationPath: presentationPathId, aiOptions: { openaiKey, signal: job.signal },
            }, callAI);
            checkActive();
            renderRepairStatus = repair.status;
            if (repair.patches.length) {
              // Images may have finished hydrating while the repair was in
              // flight. Patch only text/data, and never replace a user's edit.
              history.set(d => ({ ...d, slides: d.slides.map(current => {
                const candidate = repair.patches.find(item => item.slideId === current.id);
                if (!candidate) return current;
                const unchanged = Object.entries(candidate.before).every(([key, value]) => JSON.stringify(
                  key === 'presentationBlocks' ? normalizePresentationBlocks(current[key]) : String(current[key] || ''),
                ) === JSON.stringify(value));
                return unchanged ? { ...current, ...candidate.patch } : current;
              }) }));
              const repairedRoots = await renderedRoots() || roots;
              checkActive();
              await runAIJob(() => waitForExportReadiness({ slides: newSlides, roots: repairedRoots }), job.signal);
              checkActive();
              rendered = auditRenderedPresentationLayout(repairedRoots);
            }
          }
          // Lote B (21/11): capas que ainda não cabiam barravam o PDF quando o
          // reparo por IA não respondia. Passo final sem apagar nada: linha de
          // apoio e, se preciso, a última frase do subtítulo vão para as notas.
          // Já tenho o roteiro: o texto que a redação já pôs nas notas entra no mesmo aviso.
          const movedToNotesIds = new Set((ownScriptReport?.movedToNotes || []).map(index => newSlides[index]?.id).filter(Boolean));
          // Já tenho o roteiro: depois do corpo, uma linha, item ou frase inteira por vez, até caber.
          for (let step = 0; step < (ownScript ? 8 : 2) && rendered.issues.some(issue => issue.code === 'render-overflow'); step += 1) {
            const fallback = overflowFallbackPatches(slidesLiveRef.current, rendered.issues, step);
            if (!fallback.length) continue;
            history.set(d => ({ ...d, slides: d.slides.map(current => {
              const candidate = fallback.find(item => item.slideId === current.id);
              if (!candidate) return current;
              const unchanged = Object.entries(candidate.before).every(([key, value]) => String(current[key] || '') === String(value || ''));
              if (!unchanged) return current;
              movedToNotesIds.add(current.id);
              return { ...current, ...candidate.patch };
            }) }));
            const fallbackRoots = await renderedRoots() || roots;
            checkActive();
            await runAIJob(() => waitForExportReadiness({ slides: newSlides, roots: fallbackRoots }), job.signal);
            checkActive();
            rendered = auditRenderedPresentationLayout(fallbackRoots);
            if (!rendered.issues.some(issue => issue.code === 'render-overflow')) renderRepairStatus = 'moved_to_notes';
          }
          // ZEUS 5 (01/12): a logo é da marca e não pode cobrir texto. Com as
          // letras medidas no navegador, cada slide ainda marcado testa o
          // próximo canto; os quatro falhando, a logo volta ao canto inicial.
          const logoTried = new Map();
          for (let step = 0; step < 4 && rendered.issues.some(issue => issue.code === 'logo-overlap'); step += 1) {
            const logoPatches = logoCornerRetryPatches(slidesLiveRef.current, rendered.issues, logoTried);
            if (!logoPatches.length) break;
            history.set(d => ({ ...d, slides: d.slides.map(current => {
              const candidate = logoPatches.find(item => item.slideId === current.id);
              if (!candidate || (current.logoPosition || undefined) !== (candidate.before.logoPosition || undefined)) return current;
              return { ...current, ...candidate.patch };
            }) }));
            const logoRoots = await renderedRoots() || roots;
            checkActive();
            await runAIJob(() => waitForExportReadiness({ slides: newSlides, roots: logoRoots }), job.signal);
            checkActive();
            rendered = auditRenderedPresentationLayout(logoRoots);
          }
          history.set(d => ({ ...d, presentationQuality: {
            ...d.presentationQuality,
            renderedIssues: rendered.issues,
            renderRepairStatus,
            movedToNotesSlideIds: [...movedToNotesIds],
            renderCheckStatus: rendered.ok ? 'passed' : 'needs_attention',
            renderCheckedAt: new Date().toISOString(),
          } }));
          // FE-12: as notas não entram no PDF. Quem teve texto movido precisa saber onde ele está.
          const movedNotice = movedToNotesNotice({ movedToNotesSlideIds: [...movedToNotesIds] }, newSlides);
          if (movedNotice) toast(movedNotice.message, 'warning', 10000);
          if (!rendered.ok) {
            const indexes = [...new Set(rendered.issues.filter(issue => issue.severity === 'error').map(issue => issue.slideIndex + 1))];
            toast(`Revise a composição dos slides ${indexes.join(', ')} antes de exportar. O texto completo foi preservado.`, 'warning', 8500);
          }
          } catch (renderError) {
            if (isGenerationCancelled(renderError) || job.signal.aborted) throw renderError;
            checkActive();
            // Draft creation has already succeeded. A missing font/asset must
            // not invite another paid generation or discard the editable deck.
            history.set(d => ({ ...d, presentationQuality: {
              ...d.presentationQuality,
              renderCheckStatus: 'unavailable',
              renderRepairStatus: 'unavailable',
              renderedIssues: [{ code: 'render-assets-unavailable', severity: 'warning', message: 'A conferência visual não foi concluída porque uma fonte ou imagem não carregou.' }],
            } }));
            toast('Apresentação criada e preservada. A conferência visual ficou pendente porque uma fonte ou imagem não carregou. Confira antes de exportar.', 'warning', 9000);
          }
        }
      }
      trackEvent('carousel_generate_success', {
        product: isPresentationGeneration ? 'apresentacao' : 'carrossel',
        slide_count: String(newSlides.length),
        image_failures: String(imgFailCount),
      });
      try {
        if (!lsGet(SK.backupNudgeDone, false)) {
          lsSet(SK.backupNudgeDone, true);
          // FE-013: flush síncrono antes do toast — o autosave 100ms ainda
          // podia estar pendente quando o utilizador fechasse a aba.
          // A imagem acabou de entrar por `setSlides`; esperar o próximo tick
          // evita gravar o snapshot anterior sem os blobs/IDs recém-gerados.
          window.setTimeout(() => flushPersistRef.current?.(), 0);
          toast('Projeto na sua conta e neste navegador. “Salvar” ou sincronizar atualizam a cópia remota.', 'info', 7500);
        }
      } catch { /* */ }
      return { cancelled: false };
    } catch (err) {
      if (isGenerationCancelled(err) || job.signal.aborted) return { cancelled: true };
      // Sem a mensagem bruta: pode trazer texto do briefing (MOO-37).
      if (planStepOpen) trackEvent('carousel_plan_error', { code: String(err?.code || '').slice(0, 80), stage: String(err?.stage || '').slice(0, 40) });
      else
      trackEvent('carousel_generate_error', {
        code: String(err?.code || '').slice(0, 80),
        stage: String(err?.stage || '').slice(0, 40),
      });
      throw err;
    } finally {
      job.finish();
      if (generationRef.current === job) { generationRef.current = null; setGenProgress(null); }
    }
  };

  creationGenerateRef.current = handleGenerate;

  const leaveCreation = useCallback(() => {
    const target = creationTargetRef.current;
    const inFlight = !!creationRequestRef.current;
    if (creationRequestRef.current) {
      cancelGeneration();
      creationRequestRef.current.resolve({ cancelled: true });
      creationRequestRef.current = null;
    }
    // Teste real 03/12: criação que falhou não deixa projeto vazio na
    // biblioteca. Só o projeto que esta criação abriu, já sem geração em voo,
    // na mesma conta e ainda sem conteúdo; cancelar continua como antes.
    if (target?.createdHere && target.failed && !inFlight && creationSession
      && readDataOwner() === creationSession.owner) {
      const entry = (libraryPersistRef.current || []).find(item => item?.id === target.id);
      const liveDoc = activeProjectRef.current === target.id ? history.getState() : entry?.doc;
      if (entry && isEmptyCreationProject(liveDoc)) void deleteDoc(target.id, { silent: true });
    }
    setCreationSession(null);
    creationTargetRef.current = null;
    creationValidatedDraftRef.current = null;
    setShellView('home');
    setAccountTab('projects');
  }, [cancelGeneration, setShellView, setAccountTab, creationSession, deleteDoc, history.getState]);

  const openCreationDraft = useCallback(async () => {
    const target = creationTargetRef.current;
    if (!creationSession || !target || getAIGenerationCount() > 0 || creationRequestRef.current) return;
    if (activeProjectRef.current !== target.id || readDataOwner() !== creationSession.owner
      || !accountLibraryReadyRef.current || areAccountDataWritesLocked()) return;
    const snapshot = creationValidatedDraftRef.current;
    const recover = snapshot?.cancelled && snapshot.projectId === target.id
      && snapshot.sessionId === creationSession.id && snapshot.owner === creationSession.owner
      && snapshot.draft?.slides?.length > 0 && Array.isArray(snapshot.plan?.slides);
    const referenceKit = recover ? history.getState().styleKit : null;
    const verifiedReferenceVisual = recover && snapshot.referenceVisual
      ? await resolveReferenceVisualRecordForKit(snapshot.referenceVisual, snapshot.referenceVisualSourceKit, referenceKit, {
        loadSources: () => resolveImageReferences(referenceKit, null, null, null),
      }) : null;
    // A leitura do arquivo é assíncrona. Uma saída da criação, troca de conta
    // ou nova geração durante essa espera continua prevalecendo.
    if (creationTargetRef.current !== target || creationValidatedDraftRef.current !== snapshot
      || activeProjectRef.current !== target.id || readDataOwner() !== creationSession.owner
      || !accountLibraryReadyRef.current || areAccountDataWritesLocked()
      || getAIGenerationCount() > 0 || creationRequestRef.current) return;
    flushSync(() => {
      // Abrir o rascunho é ficar com os slides: o roteiro em revisão não fica
      // esperando por baixo deles (com ou sem recuperação de lote parcial).
      history.setSilent(current => (current.presentationPlanReview ? { ...current, presentationPlanReview: null } : current));
      if (recover) history.set(current => {
        const route = getPresentationPath(snapshot.presentationPath);
        const totalCount = Math.max(snapshot.draft.slides.length, snapshot.totalCount || snapshot.plan.slides.length);
        const completedCount = snapshot.draft.slides.length;
        const incomplete = completedCount < totalCount;
        const reviewStatus = incomplete ? 'needs_attention' : 'unavailable';
        const preset = resolvePresentationVisualPresetDefinition(snapshot.visualPreset, visualPresets);
        const recoveredDeckDesign = preset?.isFree
          ? deckDesignFromBrand({ ...explicitBrandColorsFromKit(current.styleKit), ...sanitizeCustomVisualPresetBrand(snapshot.brandVisualOverrides) }, snapshot.plan?.deckDesign || undefined)
          : null;
        // O lote já passou pela leitura visual. Abrir o rascunho conserva esse
        // resultado, sem aplicar uma análise a referências alteradas depois.
        const recoveredVisual = referenceVisualRecordForKit(verifiedReferenceVisual, referenceKit, current.styleKit);
        const identity = {
          ...(snapshot.visualPreset && !snapshot.preserveBrandIdentity
            ? applyVisualPreset(current.brand, snapshot.visualPreset, visualPresets, { keepBrandIdentity: snapshot.keepBrandIdentity === true }) : current.brand),
          ...explicitBrandColorsFromKit(current.styleKit),
          ...sanitizeCustomVisualPresetBrand(snapshot.brandVisualOverrides),
          ...(recoveredDeckDesign ? freeBrandPatch(recoveredDeckDesign) : {}),
          subtitleVisible: true,
        };
        const presetOverrides = getSlideOverridesForPreset(snapshot.visualPreset, visualPresets);
        const sourceHosts = collectSourceHosts(current.material?.content, current.material?.sources, current.material?.context, current.styleKit?.contextMd, current.styleKit?.stylePrompt);
        const text = value => restoreSourceHosts(stripLeadingSlideCardLabel(String(value || '').trim()), sourceHosts);
        const recoveredRhythm = [];
        const recoveredInput = (slide, index) => {
          const stageIndex = totalCount > 1 ? Math.round(index * (route.stages.length - 1) / (totalCount - 1)) : 0;
          return { slide, stage: { ...route.stages[stageIndex], deliveryMode: route.deliveryMode,
            visualRole: slide.presentationPlan?.visualRole, purpose: slide.presentationPlan?.purpose } };
        };
        const recovered = snapshot.draft.slides.map((slide, index) => {
          const { stage } = recoveredInput(slide, index);
          const composition = preset?.isCustom ? {} : getPresentationCompositionOverrides(snapshot.visualPreset, {
            slide, stage, index, count: totalCount, previous: recoveredRhythm,
            next: index + 1 < snapshot.draft.slides.length ? recoveredInput(snapshot.draft.slides[index + 1], index + 1) : null,
            deckDesign: recoveredDeckDesign,
          });
          recoveredRhythm.push(composition);
          return {
            ...mkSlide(index + 1, identity), ...presetOverrides, ...composition,
            title: text(slide.title), subtitle: text(slide.subtitle), bodyAfterImage: text(slide.bodyAfterImage),
            imageQuery: slide.imageQuery || '', bgImage: null, bgImageId: null, bgImageAssetId: null,
            presentationPlan: slide.presentationPlan || null, presentationQualityVersion: 1,
            presentationBlocks: normalizePresentationBlocks(slide.presentationBlocks),
            caption: slide.speakerNotes || '', photoFraming: 'auto', useCultureLayout: false, showSwipeCue: false,
            presentationStageId: stage.id || null, presentationStageLabel: stage.label || '',
          };
        });
        return {
          ...current, brand: identity, fmt: 'apresentacao', productKind: 'apresentacao', creativePreset: 'apresentacao',
          slides: applyFinalizeCanvasMarginsToSlides(recovered, 'apresentacao'), caption: snapshot.draft.caption || '',
          quickCardCount: totalCount, presentationPath: snapshot.presentationPath, visualPreset: snapshot.visualPreset,
          ...(recoveredDeckDesign ? { presentationDeckDesign: recoveredDeckDesign } : {}),
          ...(recoveredVisual ? { styleKit: { ...normalizeStyleKit(current.styleKit), referenceVisual: recoveredVisual } } : {}),
          presentationPlan: snapshot.plan, editorialReviewStatus: reviewStatus,
          editorialReviewIssues: incomplete ? [{ code: 'presentation_incomplete', kind: 'incomplete', slideIndex: null, completedCount, totalCount }] : [],
          presentationQuality: { version: 1, reviewStatus, incomplete, completedCount, totalCount, renderCheckStatus: 'pending' },
        };
      });
      setCreationSession(null);
      creationTargetRef.current = null;
      creationValidatedDraftRef.current = null;
      setCreationPreviewPhase('needs_attention');
      setActiveIdx(0);
      setAppMode('studio');
      setTab('texto');
      setShellView('project');
    });
    if (recover) {
      // Match successful creation's atomic flush, so the pending seed autosave
      // cannot replace recovered slides when the user immediately reloads.
      const persisted = flushPersistRef.current?.();
      if (Array.isArray(persisted)) setLibrary(persisted);
    }
  }, [creationSession, history.set, history.getState, visualPresets, setAppMode, setShellView]);

  const createBlankProject = useCallback(async ({ name = '', productKind = 'carrossel' } = {}) => {
    if (!creationSession || creationRequestRef.current || getAIGenerationCount() > 0) return false;
    if (!accountLibraryReadyRef.current || areAccountDataWritesLocked()
      || readDataOwner() !== creationSession.owner) {
      throw new Error('A conta ainda está carregando. Aguarde antes de abrir o editor.');
    }
    if (freeLimitBlocks()) return false;
    const isPresentation = productKind === 'apresentacao';
    const brandId = uid();
    const identity = hydrateBrandTextColors({ ...DEFAULT_BRAND, id:brandId, name:'' });
    const emptySlide = {
      ...mkSlide(1, identity),
      title:'', subtitle:'', bodyAfterImage:'', imageQuery:'', imgExtraPrompt:'',
      bgImage:null, bgImageId:null, bgImageAssetId:null,
      ...(isPresentation ? {
        layout:'ml', align:'left', photoRegion:'full', showSwipeCue:false,
      } : {}),
    };
    const seed = {
      ...(isPresentation ? presentationDocPatch() : {}),
      productKind:isPresentation ? 'apresentacao' : 'carrossel',
      fmt:isPresentation ? 'apresentacao' : 'carrossel',
      brand:identity,
      styleKit:normalizeStyleKit({}),
      material:{ content:'', sources:'', context:'', refProfileId:null },
      slides:[emptySlide],
      caption:'',
      quickCardCount:1,
      quickPromptDraft:'',
      visualPreset:isPresentation ? DEFAULT_PRESENTATION_VISUAL_PRESET_ID : null,
    };
    const projectName = String(name || '').trim()
      || (isPresentation ? 'Nova apresentação' : 'Novo carrossel');
    flushSync(() => {
      newDoc(seed, projectName, { shellView:'project' });
      setCreationSession(null);
      creationTargetRef.current = null;
      setAppMode('studio');
      setTab('texto');
      setShellView('project');
    });
    window.setTimeout(() => flushPersistRef.current?.(), 0);
    trackEvent('blank_project_created', { product:isPresentation ? 'apresentacao' : 'carrossel' });
    return true;
  }, [creationSession, newDoc, setAppMode, setShellView]);

  // Um submit cria um único destino. Falha/cancelamento conservam esse rascunho
  // para repetir a tentativa; nunca reutilizamos o projeto anterior.
  const createAndGenerateProject = async (draft) => {
    if (!creationSession) return { cancelled: true };
    // Teste real 03/12: outra geração em curso avisa no assistente, em vez de "Geração interrompida".
    if (creationRequestRef.current || getAIGenerationCount() > 0) return aiBusyResult();
    if (!accountLibraryReadyRef.current || areAccountDataWritesLocked()
      || readDataOwner() !== creationSession.owner) {
      throw new Error('A conta ainda está carregando. Aguarde antes de gerar.');
    }
    const isPresentation = draft.productKind === 'apresentacao';
    const count = Number(draft.generation?.count);
    // Já tenho o roteiro: a quantidade é a de blocos, a partir de 2.
    const minCount = isPresentation ? (draft.generation?.scriptMode === 'own' ? 2 : 5) : 1;
    if (!Number.isInteger(count) || count < minCount || count > 24) {
      throw new Error(`Escolha de ${minCount} a 24 ${isPresentation ? 'slides' : 'cards'}.`);
    }
    const target = creationTargetRef.current;
    if (target && activeProjectRef.current !== target.id) {
      throw new Error('O projeto aberto mudou. Volte ao início para criar com segurança.');
    }
    // Roteiro esperando revisão neste projeto ("Voltar às escolhas" e depois
    // "Revisar o roteiro"): escolha que muda o roteiro pede confirmação e faz
    // outro; tom ou identidade só atualizam as escolhas e o editor reabre.
    const awaitingReview = target ? normalizePlanReviewRecord(history.getState().presentationPlanReview) : null;
    // O roteiro esperando é de apresentação ou de carrossel (03/12): trocar de produto o descarta.
    const reviewKind = awaitingReview ? planReviewProductKind(awaitingReview) : null;
    const reviewKindChanged = !!awaitingReview && reviewKind !== (isPresentation ? 'apresentacao' : 'carrossel');
    let keptReview = null;
    if (awaitingReview) {
      const { planFirst: _planFirst, ...nextChoices } = draft.generation || {};
      if (reviewKindChanged || planReviewInvalidatedBy(awaitingReview, nextChoices, draft.material, history.getState().material)) {
        const discard = await new Promise(resolve => setPlanDiscardPrompt({ resolve, toCarousel: reviewKindChanged && !isPresentation,
          toPresentation: reviewKindChanged && isPresentation, carousel: !reviewKindChanged && reviewKind === 'carrossel' }));
        // O roteiro fica; as escolhas novas não foram aplicadas (o assistente pergunta de novo na próxima vez).
        if (!discard) return { planReady: true, choicesIgnored: true };
        // A confirmação é assíncrona: outra criação, troca de conta ou de projeto prevalecem.
        if (!creationSession || creationRequestRef.current || getAIGenerationCount() > 0) return { cancelled: true };
        if (creationTargetRef.current !== target || activeProjectRef.current !== target.id
          || readDataOwner() !== creationSession.owner || !accountLibraryReadyRef.current || areAccountDataWritesLocked()) {
          throw new Error('O projeto aberto mudou. Volte ao início para criar com segurança.');
        }
      } else {
        keptReview = { ...awaitingReview, status: 'awaiting', context: { ...awaitingReview.context, generation: nextChoices } };
      }
    }
    const existingBrand = brandRoster.find(item => item.id === draft.brandId);
    const brandId = existingBrand?.id
      || (target?.sourceBrandId === draft.brandId ? target.brandId : null)
      || uid();
    const identity = hydrateBrandTextColors({ ...DEFAULT_BRAND, ...(draft.brand || {}), id: brandId });
    const seed = {
      ...(isPresentation ? presentationDocPatch() : {}),
      productKind: isPresentation ? 'apresentacao' : 'carrossel',
      fmt: isPresentation ? 'apresentacao' : ['carrossel', 'quadrado', 'stories'].includes(draft.formatId) ? draft.formatId : 'carrossel',
      brand: identity,
      styleKit: normalizeStyleKit(draft.styleKit),
      material: { content: '', sources: '', context: '', ...(draft.material || {}) },
      creativePreset: draft.generation.creativePreset,
      presentationPath: normalizePresentationPath(draft.generation.presentationPath),
      mode: draft.generation.mode,
      contentObjective: normalizeContentObjective(draft.generation.contentObjective),
      slideTextDensity: draft.generation.slideTextDensity,
      cardVisualStyle: normalizeCardVisualStyle(draft.generation.cardVisualStyle),
      visualPreset: draft.generation.visualPreset || null,
      // "Cores da marca / Cores do estilo" (09/12, item 2): vale também para os estilos trocados no editor.
      ...(draft.generation.brandColorSource ? { brandColorSource: draft.generation.brandColorSource } : {}),
      imgParams: draft.generation.imgParams,
      quickCardCount: count,
      quickPromptDraft: draft.generation.topic,
      quickNarrativeMode: draft.generation.mode,
      quickGenerationScope: draft.generation.fetchImagesNow ? 'text_images' : 'text',
      // As escolhas do create_project (MCP) viram a criação de agora: não reabrem o assistente.
      pendingCreation: null,
    };
    let targetId;
    let readySlideId;
    // Flush the destination and its identity before the deferred generation.
    // Studio also keeps project-only identity overrides out of the brand roster.
    flushSync(() => {
      setAppMode('studio');
      setQuickPrompt(draft.generation.topic);
      if (draft.brandId === '__new__') {
        const ownsReservedBrand = target?.sourceBrandId === '__new__' && target.brandId === brandId;
        const profile = { ...identity, styleKit: seed.styleKit };
        setBrandRoster(items => {
          if (!items.some(item => item.id === brandId)) return [...items, profile];
          // Only a profile created by this attempt may be refreshed on retry.
          // Selecting a pre-existing brand always keeps its saved preset intact.
          return ownsReservedBrand ? items.map(item => item.id === brandId ? profile : item) : items;
        });
      }
      setActiveBrandId(brandId);
      if (!target) {
        const entry = newDoc(seed, String(draft.name || '').trim() || (isPresentation ? 'Nova apresentação' : 'Novo carrossel'), { shellView: 'home' });
        targetId = entry.id;
        readySlideId = entry.doc.slides[0].id;
      } else {
        targetId = target.id;
        readySlideId = slides[0]?.id;
        renameDoc(target.id, String(draft.name || '').trim() || activeEntry.name);
        (awaitingReview ? history.setSilent : history.set)(current => ({
          ...current, ...seed,
          ...(awaitingReview ? {
            // Roteiro mantido continua esperando; roteiro descartado sai antes do novo.
            presentationPlanReview: normalizePlanReviewRecord(keptReview),
            // A paleta e a leitura da referência gravadas com o roteiro seguem
            // no kit; cada uso confere se ainda são das mesmas referências.
            styleKit: { ...seed.styleKit,
              ...(current.styleKit?.referencePalette && !seed.styleKit.referencePalette ? { referencePalette: current.styleKit.referencePalette } : {}),
              ...(current.styleKit?.referenceVisual && !seed.styleKit.referenceVisual ? { referenceVisual: current.styleKit.referenceVisual } : {}),
            },
          } : {}),
        }));
      }
      // createdHere: projeto aberto por esta criação (Teste real 03/12, item 5).
      creationTargetRef.current = { id: targetId, brandId, sourceBrandId: draft.brandId, createdHere: !target || !!target.createdHere };
    });
    if (keptReview) {
      // Nenhuma chamada de IA: grava as escolhas novas e devolve a pessoa ao editor do roteiro.
      await waitForPendingDocCommit();
      const persisted = flushPersistRef.current?.();
      if (Array.isArray(persisted)) setLibrary(persisted);
      return { planReady: true };
    }
    return new Promise((resolve, reject) => {
      creationRequestRef.current = {
        projectId: targetId, readySlideId, owner: creationSession.owner,
        // Roteiro descartado pela pessoa: o novo também para na revisão.
        // Já tenho o roteiro gera direto, mesmo com um roteiro descartado.
        sessionId: creationSession.id, generation: awaitingReview && !reviewKindChanged && draft.generation?.scriptMode !== 'own' ? { ...draft.generation, planFirst: true } : draft.generation,
        resolve, reject, started: false,
      };
      setCreationRequestVersion(value => value + 1);
    });
  };

  // Edição do roteiro em revisão: grava no projeto pelo salvamento automático, fora do histórico de desfazer.
  const changePlanReviewDraft = useCallback((draft) => {
    history.setSilent(current => (current.presentationPlanReview?.status === 'awaiting'
      ? { ...current, presentationPlanReview: withPlanReviewDraft(current.presentationPlanReview, draft) }
      : current));
  }, [history.setSilent]);

  // A geração termina com `history.set` chamado depois de um `await`: o React
  // agenda essa atualização na fila normal, e `flushSync` só aplica a fila
  // síncrona. Ler o documento "ao vivo" logo em seguida devolvia o rascunho
  // anterior. Esta espera agenda um marcador na mesma fila, depois do
  // documento gerado, e só resolve quando o React o aplicou: nesse ponto o
  // documento gerado já foi renderizado e `editorSyncStateRef` o enxerga.
  const [docCommitTick, setDocCommitTick] = useState(0);
  const docCommitWaitersRef = useRef([]);
  useEffect(() => {
    docCommitWaitersRef.current.splice(0).forEach(resolve => resolve());
  }, [docCommitTick]);
  useEffect(() => () => {
    // Ao desmontar, ninguém fica esperando um render que não virá.
    docCommitWaitersRef.current.splice(0).forEach(resolve => resolve());
  }, []);
  const waitForPendingDocCommit = useCallback(() => new Promise((resolve) => {
    docCommitWaitersRef.current.push(resolve);
    setDocCommitTick(tick => tick + 1);
  }), []);

  useEffect(() => {
    const request = creationRequestRef.current;
    if (!request || request.started || !creationSession) return undefined;
    if (activeDocId !== request.projectId || readDataOwner() !== request.owner) {
      creationRequestRef.current = null;
      request.resolve({ cancelled: true });
      return undefined;
    }
    if (slides[0]?.id !== request.readySlideId) return undefined;
    // A macrotask follows the active-project lifecycle (including cancellation
    // of the previous project's jobs) and uses the newest document closure.
    const timer = window.setTimeout(async () => {
      if (creationRequestRef.current !== request) return;
      if (readDataOwner() !== request.owner || activeProjectRef.current !== request.projectId) {
        creationRequestRef.current = null;
        request.resolve({ cancelled: true });
        return;
      }
      request.started = true;
      try {
        const result = await creationGenerateRef.current(request.generation);
        if (creationRequestRef.current !== request) return;
        const stillTarget = () => readDataOwner() === request.owner
          && activeProjectRef.current === request.projectId;
        // Roteiro esperando revisão: o assistente continua aberto no passo 7.
        const planReady = result?.planReady === true;
        if (!result?.cancelled && stillTarget()) {
          // Wait for React to apply the generated document before reading its
          // live persistence snapshot; flushSync alone leaves it pending.
          await waitForPendingDocCommit();
          if (creationRequestRef.current !== request) return;
        }
        if (planReady && stillTarget()) {
          // Grava o roteiro já: recarregar a página logo depois não o perde.
          const persisted = flushPersistRef.current?.();
          if (Array.isArray(persisted)) setLibrary(persisted);
        }
        if (!planReady && !result?.cancelled && stillTarget()) {
          flushSync(() => {
            setCreationSession(current => current?.id === request.sessionId ? null : current);
            setTab('texto');
            setShellView('project');
          });
          const persisted = flushPersistRef.current?.();
          // flush cancels the pending doc autosave. Keep React's library in
          // step with that snapshot so its next save cannot restore the seed.
          if (Array.isArray(persisted)) setLibrary(persisted);
          creationTargetRef.current = null;
        }
        request.resolve(result || { cancelled: true });
      } catch (error) {
        // A falha fica marcada no destino: sair da criação depois disso não
        // deixa um projeto vazio na biblioteca (Teste real 03/12).
        const failedTarget = creationTargetRef.current;
        if (failedTarget?.id === request.projectId) creationTargetRef.current = { ...failedTarget, failed: true };
        request.reject(error);
      } finally {
        if (creationRequestRef.current === request) creationRequestRef.current = null;
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [creationRequestVersion, creationSession, activeDocId, slides[0]?.id, setShellView]);

  useEffect(() => {
    if (creationSession && readDataOwner() !== creationSession.owner) leaveCreation();
  }, [access.email, access.active, creationSession, leaveCreation]);

  // Roteiro revisado → apresentação. Parte do roteiro que a pessoa aprovou e do
  // contexto gravado com ele; nunca planeja de novo. Falha ou cancelamento antes
  // de a apresentação ser gravada devolvem o roteiro à espera, com as edições.
  const writeReviewedPlan = async () => {
    const target = creationTargetRef.current;
    if (!creationSession || !target) return { cancelled: true };
    if (creationRequestRef.current || getAIGenerationCount() > 0) return aiBusyResult();
    if (activeProjectRef.current !== target.id || readDataOwner() !== creationSession.owner
      || !accountLibraryReadyRef.current || areAccountDataWritesLocked()) {
      throw new Error('A conta ainda está carregando. Aguarde antes de escrever a partir do roteiro.');
    }
    const record = normalizePlanReviewRecord(history.getState().presentationPlanReview);
    if (!record) throw new Error('O roteiro não está mais neste projeto. Volte às escolhas para criar outro.');
    // Lança com a regra que falhou (campo vazio, menos de 5 slides) antes de qualquer chamada.
    const approved = applyPlanReview(record.originalPlan, record.draft);
    const owner = creationSession.owner;
    const sessionId = creationSession.id;
    const stillTarget = () => readDataOwner() === owner && activeProjectRef.current === target.id;
    const setReviewStatus = status => history.setSilent(current => (current.presentationPlanReview
      ? { ...current, presentationPlanReview: withPlanReviewStatus(current.presentationPlanReview, status) }
      : current));
    // O roteiro volta ao editor da revisão; a prévia de leitura não o repete no resumo.
    const backToReview = () => { if (stillTarget()) { setReviewStatus('awaiting'); setCreationPreviewPlan(null); } };
    // Marca a escrita como pedido em curso: sair da criação cancela a geração
    // e nenhuma outra criação começa por cima.
    const request = { projectId: target.id, owner, sessionId, started: true, resolve: () => {}, reject: () => {} };
    creationRequestRef.current = request;
    setReviewStatus('writing');
    try {
      const result = await handleGenerate({
        ...record.context.generation,
        // A quantidade é a do roteiro aprovado: texto, limites, imagens e estimativa.
        count: approved.plan.slides.length,
        approvedPlanReview: { plan: approved.plan, editedText: approved.editedText,
          context: { ...record.context, planBlockFits: remapPlanBlockFits(record.context.planBlockFits, record.originalPlan, record.draft) } },
      });
      if (!result || result.cancelled) {
        // Só há registro se a apresentação ainda não foi gravada.
        backToReview();
        return { cancelled: true };
      }
      if (creationRequestRef.current === request && stillTarget()) {
        await waitForPendingDocCommit();
        if (creationRequestRef.current === request && stillTarget()) {
          flushSync(() => {
            setCreationSession(current => current?.id === sessionId ? null : current);
            setTab('texto');
            setShellView('project');
          });
          const persisted = flushPersistRef.current?.();
          if (Array.isArray(persisted)) setLibrary(persisted);
          creationTargetRef.current = null;
        }
      }
      return result;
    } catch (error) {
      backToReview();
      throw error;
    } finally {
      if (creationRequestRef.current === request) creationRequestRef.current = null;
    }
  };

  // Projeto ainda sem slides e com roteiro esperando revisão: ABRIR o projeto
  // leva de volta ao assistente, no passo 7, com as edições gravadas. A
  // retomada pertence à abertura: cada abertura é avaliada uma vez
  // (`planReviewOpenRef`), então Desfazer, uma gravação da nuvem ou fechar o
  // assistente não reabrem nada. Projeto com conteúdo nunca volta ao assistente.
  // `writing` sem geração em curso é uma escrita interrompida (aba fechada,
  // recarga) e volta a esperar.
  const planReviewOpenRef = useRef(null);
  // Com geração em curso a abertura fica por avaliar; o fim da geração refaz o efeito.
  const generationIdle = !genProgress;
  useLayoutEffect(() => {
    if (shellView !== 'project' || !accountLibraryReady || !activeEntry?.id) { planReviewOpenRef.current = null; return; }
    if (creationSession || accessFree || planReviewOpenRef.current === activeEntry.id) return;
    if (generationRef.current || getAIGenerationCount() > 0) return;
    planReviewOpenRef.current = activeEntry.id;
    // Lê o documento vivo: na troca de projeto, `doc` deste render ainda pode ser o anterior.
    const opened = history.getState();
    const record = planReviewToResume(opened, { hasContent: projectHasCarouselContent(opened.slides) });
    // Projeto criado pelo MCP (create_project): vazio, com as escolhas esperando o Gerar.
    const pendingCreation = record ? null : pendingCreationToResume(opened, { hasContent: projectHasCarouselContent(opened.slides) });
    if (!record && !pendingCreation) return;
    if (record && opened.presentationPlanReview?.status === 'writing') {
      history.setSilent(current => (current.presentationPlanReview
        ? { ...current, presentationPlanReview: withPlanReviewStatus(current.presentationPlanReview, 'awaiting') }
        : current));
    }
    const resume = record ? creationStateFromPlanReview({
      name: activeEntry.name, doc: opened, generation: record.context.generation, brandRoster,
    }) : creationStateFromPendingCreation({
      name: activeEntry.name, doc: opened, record: pendingCreation, brandRoster, defaultBrand: DEFAULT_BRAND,
    });
    creationTargetRef.current = { id: activeEntry.id, brandId: resume.brand.id || brand.id, sourceBrandId: resume.brandId };
    creationValidatedDraftRef.current = null;
    setCreationPreviewSlides([]);
    setCreationPreviewPlan(null);
    setCreationPreviewCompletedCount(0);
    setCreationPreviewTotalCount(0);
    setCreationPreviewPhase('draft');
    setLibraryOpen(false);
    setSetupOpen(false);
    setDrawerOpen(false);
    setModesIntroOpen(false);
    setTourOpen(false);
    setCreationSession({ id: uid(), owner: readDataOwner(), productKind: resume.productKind === 'carrossel' ? 'carrossel' : 'apresentacao', name: activeEntry.name || '', resume });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shellView, accountLibraryReady, activeEntry?.id, creationSession, accessFree, generationIdle]);

  const refineSlide = async (instruction) => {
    const projectId = activeProjectRef.current;
    const targetSlideId = slide.id;
    setRefining(true); setError('');
    const job = startAIJob();
    try {
      const ctx = buildCarouselTextContext(slides);
      const isPresentationRefine = isApresentacaoPreset(creativePreset);
      const brandBlock = buildBrandBlock(brand);
      const projectContextBlock = buildProjectContextBlock(styleKit);
      const styleKitTextHint = buildStyleKitTextHint(styleKit);
      const { materialBlock, materialPriorityBlock, factualSource = '' } = await runAIJob(() => resolveMaterialPromptParts(material, toast, { presentationPath: isPresentationRefine ? presentationPath : null }), job.signal);
      const factualConfig = { presetId: creativePreset, densityId: slideTextDensity,
        factualSource: [doc.editorialContext?.topic, factualSource, styleKit.contextMd, brand.bio].filter(Boolean).join('\n'),
        userInstructions: [material.context, instruction].filter(Boolean).join('\n') };
      const voiceRefine = buildRefineVoiceRules(creativePreset, mode);
      const nSl = slides.length;
      const presentationRefineTextLimits = isPresentationRefine
        ? presentationTextLimitsFromSlides(slides)
        : null;
      const presentationRefineLimitsBlock = isPresentationRefine
        ? buildPresentationLimitsBlock(
            { presentationTextLimits: presentationRefineTextLimits },
            nSl,
            [activeIdx],
          )
        : '';
      const isCultureSandwichSlide =
        isTendenciaCulturaPreset(creativePreset) && activeIdx > 0 && activeIdx < nSl - 1;
      const isPersoHybridRefineSlide =
        isPersoHybridDensity(creativePreset, slideTextDensity) && activeIdx >= 2;
      const refineNeedsBodyAfter = isPresentationRefine || isCultureSandwichSlide || isPersoHybridRefineSlide;
      const singleJson = refineNeedsBodyAfter
        ? '{"title":"...","subtitle":"...","bodyAfterImage":"..."}'
        : '{"title":"...","subtitle":"..."}';
      const r = await callAI(
        `${isPresentationRefine
          ? 'Atue como editor de apresentações profissionais 16:9.'
          : 'Atue como editor de carrossel para Instagram.'} Responda APENAS com JSON.

${isPresentationRefine ? '' : buildNarrativeModeReminder(mode)}
${isPresentationRefine ? '' : buildContentObjectiveReminder(contentObjective)}

Contexto ${isPresentationRefine ? 'da apresentação' : 'do carrossel'}:\n${ctx}
${brandBlock}${projectContextBlock}${styleKitTextHint}${materialBlock}${materialPriorityBlock}
Slide ${activeIdx+1} (atual):
Título: "${slide.title}"
Subtítulo: "${slide.subtitle}"
${refineNeedsBodyAfter ? `${isPresentationRefine ? 'Conteúdo complementar' : 'Corpo abaixo da imagem / bloco inferior'} — bodyAfterImage atual:\n${JSON.stringify(slide.bodyAfterImage ?? '')}\n` : ''}
Instrução de refinamento: ${instruction}

REGRAS:
${voiceRefine}
${isPresentationRefine ? '' : buildFactualGroundingPrompt(factualConfig)}
${isPresentationRefine ? buildApresentacaoRefineHint(presentationPath) : ''}
${presentationRefineLimitsBlock}
${isPresentationRefine ? '- Desenvolva subtitle e bodyAfterImage quando necessário à instrução e à função do slide, dentro dos limites. Preserve fatos, números, unidades, períodos e ressalvas reais.\n' : ''}
${isPersoHybridRefineSlide ? '- Layout Personalizado (1/1 ou 1/2): slides desta posição usam formato sanduíche — mantenha payoff em bodyAfterImage abaixo da foto.\n' : ''}
${buildRefineSingleSlideRules(mode, slideTextDensity, { presetId: creativePreset, slideIndex: activeIdx, slideCount: nSl, presentationPath })}
- Mantenha coerência com os outros slides e com o modo narrativo acima.
- Respeite a identidade verbal e o material acima.

Retorne exatamente: ${singleJson}`,
        { json:true, openaiKey, signal: job.signal, ...presentationAIOptions(creativePreset, presentationPath) }
      );
      throwIfGenerationCancelled(job.signal);
      const patch = {
        title: stripLeadingSlideCardLabel(String(r.title ?? slide.title ?? '').trim()),
        subtitle: stripLeadingSlideCardLabel(String(r.subtitle ?? slide.subtitle ?? '').trim()),
      };
      if (typeof r.bodyAfterImage === 'string' && refineNeedsBodyAfter) {
        patch.bodyAfterImage = stripLeadingSlideCardLabel(String(r.bodyAfterImage).trim());
      }
      if (isPresentationRefine) {
        if (isPitchPath(presentationPath)) Object.assign(patch, cleanPitchSlide(patch));
        const candidateSlides = slides.map((item, index) => (
          index === activeIdx ? { ...item, ...patch } : item
        ));
        const currentSlideOnlyLimits = presentationRefineTextLimits.map((limits, index) => (
          index === activeIdx ? limits : {}
        ));
        assertPresentationTextLimits(
          candidateSlides,
          currentSlideOnlyLimits,
          'Refinamento',
        );
      }
      if (!isPresentationRefine) assertSocialRefinement({ slides: [slide] }, { slides: [{ ...slide, ...patch }] }, factualConfig);
      if (activeProjectRef.current === projectId) setSlides(current => current.map(item => item.id === targetSlideId ? { ...item, ...patch } : item));
    } catch(e) { if (!isGenerationCancelled(e)) setError(e.message); }
    finally { job.finish(); setRefining(false); }
  };

  // ── Editar por conversa (aba Texto: apresentação e carrossel) ────────────
  // docs/superpowers/specs/2026-12-01-editar-por-conversa-design.md. A conversa
  // não entra no documento: zera ao trocar de projeto. Cada alteração aplicada
  // é um passo próprio do histórico; o Desfazer da mensagem só vale enquanto
  // nenhum outro passo veio depois.
  const [chatMessages, setChatMessages] = useState([]);
  const [chatScope, setChatScope] = useState('slide');
  const [chatBusy, setChatBusy] = useState(false);
  const chatJobRef = useRef(null);
  const chatIdRef = useRef(0);
  const chartsAvailable = normalizePresentationBlocks([{ type: 'comparison', headers: ['A', 'B'], rows: [['x', '1'], ['y', '2']], chart: 'bar' }])[0]?.chart === 'bar';
  useEffect(() => { setChatMessages([]); setChatScope('slide'); chatJobRef.current?.cancel?.(); }, [activeDocId]);
  const chatId = () => { chatIdRef.current += 1; return `chat-${chatIdRef.current}`; };
  const pushChat = message => setChatMessages(current => [...current, { id: chatId(), ...message }]);
  const updateChat = (id, patch) => setChatMessages(current => current.map(message => (message.id === id ? { ...message, ...patch } : message)));
  const chatCompositionCtx = (allSlides, index) => ({
    presetId: visualPreset || DEFAULT_PRESENTATION_VISUAL_PRESET_ID,
    stage: { ...presentationStageAt(presentationPath, index, allSlides.length), deliveryMode: getPresentationPath(presentationPath).deliveryMode },
    index, count: allSlides.length, previous: null, next: null, deckDesign: doc.presentationDeckDesign || null,
  });
  // Carrossel (03/12): a mesma conversa nos cards, com os limites do contrato
  // social, o quadro só no Livre social e o excesso na legenda do post.
  // Mesma regra do painel (SidebarContent): pedido e textos do painel concordam.
  const chatCarousel = !(activeProductKind === 'apresentacao' || doc.productKind === 'apresentacao'
    || creativePreset === 'apresentacao' || fmt === 'apresentacao');
  const chatLabel = chatCarousel ? 'Card' : 'Slide';
  const chatItem = chatCarousel ? 'card' : 'slide';
  const chatSocialConfig = { presetId: creativePreset, densityId: slideTextDensity, socialFree: isFreeSocialPreset(visualPreset) };
  const CHAT_OUT_OF_SCOPE = chatCarousel ? {
    photo: 'Para trocar ou gerar outra foto, use as opções de imagem do card.',
    visual: 'Cores e fontes ficam na aba Visual; a posição dos elementos, na aba Layout.',
    slides: 'Para criar, apagar ou reordenar cards, use as miniaturas no topo do editor.',
    other: '',
  } : {
    photo: 'Para trocar ou gerar outra foto, use Regenerar imagem, embaixo do slide.',
    visual: 'Cores e fontes ficam na aba Visual; a posição dos elementos, na aba Layout.',
    slides: 'Para criar, apagar ou reordenar slides, use as miniaturas no topo do editor.',
    other: '',
  };
  const chatMovedLine = chatCarousel ? 'Parte do texto foi para a legenda do post.' : 'Parte do texto foi para as notas do apresentador.';
  const chatErrorText = (error) => {
    if (error?.code === 'slide_chat_ungrounded') return `Não apliquei: "${error.claim || 'um dado novo'}" não está no ${chatItem}, no material nem no pedido.`;
    if (error?.code === 'slide_chat_limits') return error.field ? `O texto ficou longo demais para este ${chatItem}. Peça um texto mais curto.` : `O título ficou longo demais para este ${chatItem}. Peça um título mais curto.`;
    if (error?.code === 'text_quota_exhausted') return 'Você chegou ao limite de pedidos de texto de hoje.';
    // Defeitos 09/12 (item 10): tabela grande demais diz o motivo.
    if (error?.code === 'slide_chat_table_size') return `Não apliquei: a tabela tem ${error.count} ${error.kind === 'rows' ? 'linhas' : 'colunas'}, e o quadro aceita até ${error.max}. Peça com menos ${error.kind === 'rows' ? 'linhas' : 'colunas'}.`;
    // Teste real 03/12: falha do serviço (ex.: provedor sem saldo) não é pedido mal escrito.
    return slideChatServiceError(error) || 'Não consegui montar essa alteração. Tente pedir de outro jeito.';
  };
  const chatReasonShort = (error) => (error?.code === 'slide_chat_ungrounded' ? 'dado sem fonte' : error?.code === 'slide_chat_limits' ? 'texto longo' : error?.code === 'slide_chat_out_of_scope' ? 'pedido fora do texto' : error?.code === 'slide_chat_table_size' ? `tabela com ${error.count} ${error.kind === 'rows' ? 'linhas' : 'colunas'}, o quadro aceita até ${error.max}` : 'resposta inválida');
  // Aplica um lote já validado: recompõe o slide quando o quadro muda e confere os limites.
  const settleChatSlides = (base, applied) => {
    const out = []; const confirms = []; let moved = false;
    applied.slides.forEach((after, index) => {
      const before = base[index];
      if (after === before) { out.push(before); return; }
      const ctx = chatCompositionCtx(base, index);
      const recomposed = recomposeAfterBlockChange(before, after, ctx);
      if (recomposed.needsConfirm) { confirms.push({ index, before, after, ctx }); out.push(before); return; }
      const fitted = fitSlideToLimits(recomposed.slide);
      if (fitted.moved || applied.movedToNotes.includes(after.id)) moved = true;
      out.push(fitted.slide);
    });
    return { slides: out, confirms, moved };
  };
  // Carrossel: recompõe pelo Livre social quando o quadro muda e confere os
  // limites do contrato social; o texto que sai do card vai para a legenda.
  const settleCarouselChat = (base, applied) => {
    const out = []; const confirms = [];
    const captionAdditions = new Map(applied.captionAdditions || []);
    applied.slides.forEach((after, index) => {
      const before = base[index];
      if (after === before) { out.push(before); return; }
      const recomposed = socialChatRecompose(before, after);
      if (recomposed.needsConfirm) {
        confirms.push({ index, before, after, overflow: captionAdditions.get(after.id) || [] });
        captionAdditions.delete(after.id);
        out.push(before);
        return;
      }
      const fitted = fitSocialChatSlide(before, recomposed.slide, { index, count: base.length, config: chatSocialConfig });
      if (fitted.overflow.length) captionAdditions.set(after.id, [...(captionAdditions.get(after.id) || []), ...fitted.overflow]);
      out.push(fitted.slide);
    });
    return { slides: out, confirms, moved: captionAdditions.size > 0, captionAdditions };
  };
  const chatTurns = () => {
    const turns = [];
    chatMessages.forEach((message, index) => {
      const reply = chatMessages[index + 1];
      if (message.role === 'user' && reply?.role === 'moont') turns.push({ instruction: message.text, reply: reply.text });
    });
    return turns.slice(-SLIDE_CHAT_TURNS);
  };
  // Grava só slides que continuam iguais ao que a IA leu: edição feita pela
  // pessoa durante a chamada (ou depois da prévia) nunca é sobrescrita.
  // Devolve os ids gravados e os que ficaram de fora por terem mudado.
  // Carrossel: o texto que saiu dos cards gravados entra na legenda do post no
  // mesmo passo do histórico (um Desfazer volta cards e legenda juntos).
  const commitChatSlides = (projectId, nextById, baseById, captionAdditions = null) => {
    if (activeProjectRef.current !== projectId) return { applied: [], skipped: [...nextById.keys()] };
    const present = history.getState().slides || [];
    const applied = []; const skipped = [];
    for (const id of nextById.keys()) {
      const current = present.find(item => item.id === id);
      if (current && current === baseById.get(id)) applied.push(id); else skipped.push(id);
    }
    if (applied.length) {
      const writes = new Map(applied.map(id => [id, nextById.get(id)]));
      const additions = captionAdditions ? present.filter(item => writes.has(item.id)).flatMap(item => captionAdditions.get(item.id) || []) : [];
      history.set((d) => {
        const nextSlides = d.slides.map(item => writes.get(item.id) || item);
        if (!additions.length) return { ...d, slides: nextSlides };
        const currentCaption = d.captionScope === 'publication' ? String(d.caption || '') : (String(d.caption || '') || joinSlideCaptions(d.slides));
        const nextCaption = appendToPostCaption(currentCaption, additions);
        return nextCaption === currentCaption ? { ...d, slides: nextSlides } : { ...d, slides: nextSlides, captionScope: 'publication', caption: nextCaption };
      }, { step: true });
    }
    return { applied, skipped };
  };
  const sendSlideChat = async (rawInstruction, { scope: requestedScope } = {}) => {
    if (accessFree) { openUpgrade('text'); return; }
    const typed = String(rawInstruction || '').trim();
    if (!typed || chatBusy) return;
    const instruction = slideChatShortcuts({ carousel: chatCarousel }).find(item => item.label === typed)?.instruction || typed;
    pushChat({ role: 'user', text: typed });
    if (getAIGenerationCount() > 0) { pushChat({ role: 'moont', text: 'Há outra operação de IA em andamento.', tone: 'error' }); return; }
    const projectId = activeProjectRef.current;
    const base = (history.getState().slides || slides).map(item => item);
    // O escopo vem de quem chama (Refinar com IA é sempre este slide).
    const scope = requestedScope || chatScope;
    const targetIds = scope === 'deck' ? base.map(item => item.id) : [base[activeIdx]?.id].filter(Boolean);
    if (!targetIds.length) return;
    setChatBusy(true);
    const job = startAIJob();
    chatJobRef.current = job;
    try {
      const { materialBlock = '', materialPriorityBlock = '', factualSource = '' } = await runAIJob(() => resolveMaterialPromptParts(material, toast, { presentationPath: chatCarousel ? null : presentationPath }), job.signal);
      const factual = [doc.editorialContext?.topic, factualSource, styleKit.contextMd, brand.bio].filter(Boolean).join('\n');
      const limits = chatCarousel ? null : presentationTextLimitsFromSlides(base);
      const chatCaption = new Map();
      const turns = chatTurns();
      const batches = [];
      for (let i = 0; i < targetIds.length; i += SLIDE_CHAT_BATCH) batches.push(targetIds.slice(i, i + SLIDE_CHAT_BATCH));
      let working = base;
      const lines = []; let reply = ''; let moved = false; const confirms = [];
      for (const batch of batches) {
        const indexes = batch.map(id => base.findIndex(item => item.id === id));
        try {
          const chatPrompt = buildSlideChatPrompt({
            slides: working, targetIds: batch, instruction, turns,
            materialBlock: [materialBlock, materialPriorityBlock].filter(Boolean).join('\n'),
            limitsBlock: chatCarousel
              ? buildSocialChatLimitsBlock(working, indexes, chatSocialConfig)
              : buildPresentationLimitsBlock({ presentationTextLimits: limits }, base.length, indexes),
            free: !!doc.presentationDeckDesign, charts: chartsAvailable, carousel: chatCarousel,
          });
          const slideById = id => working.find(item => item.id === id);
          const parseOptions = chatCarousel ? {
            carousel: true, blockIds: batch.filter(id => socialChatBlocksAllowed(slideById(id))),
            visualKeysFor: id => socialChatVisualKeys(slideById(id), CHAT_VISUAL_KEYS),
          } : {};
          // Teste real 02/12: com o raciocínio ligado, a resposta saía cortada
          // (finish_reason length). Mesmo teto da geração e uma nova tentativa
          // quando a resposta vem cortada ou fora do formato.
          let parsed = null;
          for (let attempt = 1; !parsed; attempt += 1) {
            try {
              const raw = await callAI(chatPrompt, { json: true, openaiKey, signal: job.signal, ...presentationAIOptions(creativePreset, presentationPath), thinking: 'disabled', maxTokens: 8192 });
              throwIfGenerationCancelled(job.signal);
              parsed = parseSlideChatResponse(raw, { targetIds: batch, ...parseOptions, instruction });
            } catch (attemptError) {
              const retry = attempt === 1 && !isGenerationCancelled(attemptError) && !job.signal.aborted
                && (['slide_chat_invalid', 'ai_output_truncated', 'ai_invalid_json'].includes(attemptError?.code) || attemptError?.name === 'SyntaxError');
              if (!retry) throw attemptError;
            }
          }
          if (parsed.outOfScope && scope !== 'deck') {
            pushChat({ role: 'moont', text: [parsed.reply, CHAT_OUT_OF_SCOPE[parsed.outOfScope]].filter(Boolean).join(' ') || 'Esse pedido não muda o texto nem o quadro.' });
            return;
          }
          if (parsed.outOfScope) throw Object.assign(new Error('Fora do escopo.'), { code: 'slide_chat_out_of_scope' });
          reply = reply || parsed.reply;
          const applied = parsed.edits.length ? applySlideChatEdits({ slides: working, edits: parsed.edits, factualSource: factual, instruction, carousel: chatCarousel, postCaption: caption }) : null;
          const settled = applied ? (chatCarousel ? settleCarouselChat : settleChatSlides)(working, applied) : { slides: working, moved: false, confirms: [] };
          for (const [id, list] of settled.captionAdditions || []) chatCaption.set(id, [...(chatCaption.get(id) || []), ...list]);
          // Ajustes visuais (03/12): depois do texto, sobre o slide já acomodado.
          working = applyChatVisual(settled.slides, parsed.visual || [], { brand }); moved = moved || settled.moved; confirms.push(...settled.confirms);
        } catch (error) {
          if (isGenerationCancelled(error) || job.signal.aborted) throw error;
          if (scope !== 'deck' || slideChatServiceError(error) || error?.code === 'text_quota_exhausted') throw error;
          const first = indexes[0] + 1; const last = indexes[indexes.length - 1] + 1;
          lines.push(`${first === last ? `${chatLabel} ${first}` : `${chatLabel}s ${first} a ${last}`}: não alterados (${chatReasonShort(error)}).`);
        }
      }
      if (activeProjectRef.current !== projectId) return;
      // Reteste 21d1877 (M2): fundo trocado num card que a foto cobre inteiro
      // não aparece; a resposta avisa em vez de dar a troca como feita.
      const hiddenBackgrounds = []; let visibleBackground = false;
      working.forEach((item, index) => {
        if (item === base[index] || item?.customBg === base[index]?.customBg) return;
        const hidden = backgroundHiddenReason(item);
        if (!hidden) { visibleBackground = true; return; }
        hiddenBackgrounds.push({ index, color: item.customBg });
        lines.push(`${chatLabel} ${index + 1}: ${hidden === 'photo' ? BACKGROUND_COVERED_LINE : BACKGROUND_FAMILY_LINE}`);
      });
      reply = backgroundHiddenReply(reply, { hidden: hiddenBackgrounds, label: chatLabel, visibleChange: visibleBackground });
      // Reteste 21d1877 (M3): "área branca" num card sem área branca. A
      // resposta diz o que mudou de verdade, não o que a IA repetiu do pedido.
      const areaReply = backgroundAreaReply({ instruction, label: chatLabel, changes: working.flatMap((item, index) => (
        item !== base[index] && item?.customBg && item.customBg !== base[index]?.customBg
          ? [{ index, before: resolveSlideBrandBg(brand, index, base[index]), after: item.customBg }] : [])) });
      if (areaReply) reply = areaReply;
      const baseById = new Map(base.map(item => [item.id, item]));
      const changed = new Map(working.filter((item, index) => item !== base[index]).map(item => [item.id, item]));
      const summary = [...summarizeSlideChatChanges(base, working, { label: chatLabel }), ...summarizeChatVisual(base, working, { label: chatLabel }), ...lines,
        ...(scope === 'deck' ? confirms.map(item => `${chatLabel} ${item.index + 1}: organizado à mão, não alterado.`) : []),
        ...(moved ? [chatMovedLine] : [])];
      const captionAdditions = chatCarousel ? chatCaption : null;
      if (scope !== 'deck' && confirms.length) {
        pushChat({ role: 'moont', text: reply, confirm: { text: `Este ${chatItem} foi organizado à mão. Transformar em quadro reorganiza a página.` }, confirmData: { projectId, baseById, ...confirms[0] } });
        return;
      }
      if (scope === 'deck') {
        if (!changed.size) { pushChat({ role: 'moont', text: reply || 'Nada foi alterado.', lines: summary }); return; }
        pushChat({ role: 'moont', text: reply || 'Revise antes de aplicar.', pending: { lines: summary }, pendingData: { projectId, slides: changed, baseById, lines: summary, captionAdditions } });
        return;
      }
      if (!changed.size) { pushChat({ role: 'moont', text: reply || `Nada mudou neste ${chatItem}.` }); return; }
      if (!commitChatSlides(projectId, changed, baseById, captionAdditions).applied.length) { pushChat({ role: 'moont', text: `O ${chatItem} mudou enquanto eu respondia. Nada foi alterado.`, tone: 'error' }); return; }
      pushChat({ role: 'moont', text: reply || 'Pronto.', lines: summary, applied: true, stateRef: history.getState() });
    } catch (error) {
      if (!isGenerationCancelled(error)) pushChat({ role: 'moont', text: chatErrorText(error), tone: 'error' });
    } finally {
      job.finish();
      if (chatJobRef.current === job) chatJobRef.current = null;
      setChatBusy(false);
    }
  };
  const lastAppliedChatId = [...chatMessages].reverse().find(message => message.applied && !message.undone)?.id;
  // O Desfazer da mensagem só age se o estado ainda é exatamente o que a
  // alteração deixou (nenhum passo novo, nenhum desfazer depois).
  const chatUndoable = message => message.id === lastAppliedChatId && history.getState() === message.stateRef && history.canUndo;
  const undoSlideChat = (messageId) => {
    const message = chatMessages.find(item => item.id === messageId);
    if (!message || !chatUndoable(message)) return;
    history.undo();
    updateChat(messageId, { undone: true });
  };
  const applyChatPending = (messageId) => {
    const message = chatMessages.find(item => item.id === messageId);
    if (!message?.pendingData) return;
    const { applied, skipped } = commitChatSlides(message.pendingData.projectId, message.pendingData.slides, message.pendingData.baseById, message.pendingData.captionAdditions);
    const skippedLines = skipped.map(id => `${chatLabel} ${(history.getState().slides || []).findIndex(item => item.id === id) + 1}: mudou depois da prévia, não alterado.`).filter(line => !line.startsWith(`${chatLabel} 0:`));
    if (!applied.length) {
      updateChat(messageId, { pending: null, pendingData: null, text: `O ${chatCarousel ? 'carrossel' : 'deck'} mudou depois da prévia. Nada foi alterado.`, tone: 'error', lines: skippedLines });
      return;
    }
    updateChat(messageId, { pending: null, pendingData: null, text: 'Apliquei as alterações.', lines: [...message.pendingData.lines, ...skippedLines], applied: true, stateRef: history.getState() });
  };
  const cancelChatPending = (messageId) => updateChat(messageId, { pending: null, pendingData: null, text: 'Cancelado. Nada foi alterado.' });
  const confirmChatRecompose = (messageId, accepted) => {
    const message = chatMessages.find(item => item.id === messageId);
    if (!message?.confirmData) return;
    const { projectId, before, after, ctx, baseById } = message.confirmData;
    if (!accepted) { updateChat(messageId, { confirm: null, confirmData: null, text: `Mantive o ${chatItem} como estava.` }); return; }
    if (chatCarousel) {
      try {
        const { index, overflow = [] } = message.confirmData;
        const fitted = fitSocialChatSlide(before, socialChatRecompose(before, after, { force: true }).slide, { index, count: baseById.size, config: chatSocialConfig });
        const additions = [...overflow, ...fitted.overflow];
        if (!commitChatSlides(projectId, new Map([[after.id, fitted.slide]]), baseById, new Map([[after.id, additions]])).applied.length) {
          updateChat(messageId, { confirm: null, confirmData: null, text: 'O card mudou enquanto eu respondia. Nada foi alterado.', tone: 'error' });
          return;
        }
        updateChat(messageId, { confirm: null, confirmData: null, text: message.text || 'Pronto.', applied: true, stateRef: history.getState(),
          lines: [...summarizeSlideChatChanges([before], [fitted.slide], { label: 'Card' }).map(line => line.replace(/^Card 1:/, `Card ${index + 1}:`)), ...(additions.length ? [chatMovedLine] : [])] });
      } catch (error) {
        updateChat(messageId, { confirm: null, confirmData: null, text: chatErrorText(error), tone: 'error' });
      }
      return;
    }
    try {
      const fitted = fitSlideToLimits(forceRecompose(before, after, ctx).slide);
      if (!commitChatSlides(projectId, new Map([[after.id, fitted.slide]]), baseById).applied.length) {
        updateChat(messageId, { confirm: null, confirmData: null, text: 'O slide mudou enquanto eu respondia. Nada foi alterado.', tone: 'error' });
        return;
      }
      updateChat(messageId, { confirm: null, confirmData: null, text: message.text || 'Pronto.', applied: true, stateRef: history.getState(),
        lines: [...summarizeSlideChatChanges([before], [fitted.slide]).map(line => line.replace(/^Slide 1:/, `Slide ${ctx.index + 1}:`)), ...(fitted.moved ? ['Parte do texto foi para as notas do apresentador.'] : [])] });
    } catch (error) {
      updateChat(messageId, { confirm: null, confirmData: null, text: chatErrorText(error), tone: 'error' });
    }
  };
  const cancelSlideChat = () => chatJobRef.current?.cancel?.();
  // O que o painel desenha: o Desfazer só vale na última alteração e sem passo novo depois.
  const chatMessagesView = chatMessages.map(({ confirmData: _c, pendingData: _p, stateRef, applied, undone, ...message }) => ({
    ...message,
    ...(applied ? { undoable: undone ? undefined : chatUndoable({ ...message, stateRef }) } : {}),
    ...(undone ? { text: `${message.text} (desfeito)` } : {}),
  }));

  const generateCaption = async () => {
    if (accessFree) { openUpgrade('text'); return; }
    const projectId = activeProjectRef.current;
    // FE-13: o slide do clique é guardado pelo id; o índice muda se a pessoa reordenar.
    const notesSlideId = slides[activeIdx]?.id;
    const previousSummary = doc.captionScope === 'publication' ? String(doc.caption || '') : '';
    setGenCaption(true); setError('');
    const job = startAIJob();
    try {
      const ctx = buildCarouselTextContext(slides);
      const brandBlock = buildBrandBlock(brand);
      const projectContextBlock = buildProjectContextBlock(styleKit);
      const isPresentationSummary = isApresentacaoPreset(creativePreset);
      const capRules = buildCaptionVoiceRules(creativePreset, mode);
      const captionLanguageRule = buildContentLanguageRule({
        instructions:material?.context,
        topic:doc.editorialContext?.topic || '',
        content:[material?.content, ctx].filter(Boolean).join('\n'),
      });
      const { materialBlock, materialPriorityBlock, factualSource = '' } = await runAIJob(() => resolveMaterialPromptParts(material, toast, { presentationPath: isPresentationSummary ? presentationPath : null }), job.signal);
      const factualConfig = { factualSource: [doc.editorialContext?.topic, factualSource, styleKit.contextMd, brand.bio].filter(Boolean).join('\n'), userInstructions: material.context };
      const r = await callAI(
        `${isPresentationSummary
          ? 'Atue como editor de apresentações. Crie um resumo executivo e notas breves para acompanhar este deck.'
          : 'Atue como estrategista de conteúdo para Instagram. Crie a legenda para este carrossel.'}

${captionLanguageRule}

${isPresentationSummary ? '' : buildNarrativeModeReminder(mode)}
${isPresentationSummary ? '' : buildContentObjectiveReminder(contentObjective)}

${isPresentationSummary ? 'Apresentação' : 'Carrossel'}:
${ctx}
${brandBlock}${projectContextBlock}${materialBlock}${materialPriorityBlock}
${buildCaptionOutlineInstructions(mode, creativePreset)}

REGRAS:
${capRules}
${isPresentationSummary ? '' : buildFactualGroundingPrompt(factualConfig)}
${isPresentationSummary ? buildPresentationSummaryRules(presentationPath) : ''}
${isPresentationSummary
  ? '- Sintetize a tese, os principais pontos e a decisão ou próximo passo. Não use hashtags, gatilhos sociais ou pedidos para compartilhar.'
  : '- Hashtags no final, na quantidade indicada nas REGRAS acima.'}
- Respeite a identidade verbal e use o material para conferir os fatos.
- Entregue apenas ${isPresentationSummary ? 'o resumo e as notas' : 'a legenda e as hashtags'}, nada mais.`,
        { openaiKey, signal: job.signal, ...presentationAIOptions(creativePreset, presentationPath) }
      );
      throwIfGenerationCancelled(job.signal);
      const finalCaption = isPresentationSummary
        ? (isPitchPath(presentationPath) ? cleanPitchText(r?.summary ?? r?.caption ?? r) : String(r?.summary ?? r?.caption ?? r ?? '').trim())
        : normalizeInstagramCaption(r);
      if (!isPresentationSummary && auditDraftFactuality({ slides: [], caption: finalCaption }, factualConfig).length) {
        throw new Error('A legenda acrescentou informações sem apoio no briefing. Mantive a legenda anterior; confira o material antes de tentar novamente.');
      }

      if (activeProjectRef.current === projectId) {
        setCaption(finalCaption);
        if (isPresentationSummary) {
          // O resumo é do deck. Notas próprias do slide não são trocadas por ele.
          const notesIndex = (slidesLiveRef.current || []).findIndex(item => item.id === notesSlideId);
          const notesPatch = summaryNotesPatchForSlide({ slide: slidesLiveRef.current?.[notesIndex], summary: finalCaption, previousSummary });
          if (notesPatch) updateSlideAt(notesIndex, notesPatch);
          else if (notesIndex >= 0) toast('Resumo da apresentação atualizado. As notas deste slide foram mantidas; use "Copiar" para levar o resumo.', 'info', 7000);
        }
      }
      return finalCaption;
    } catch(e) {
      if (!isGenerationCancelled(e)) setError(e.message);
      return '';
    }
    finally { job.finish(); setGenCaption(false); }
  };

  // Garante que: (a) fontes web carregaram (b) imagens dos slides estão carregadas
  // (c) o React já flushou o DOM offscreen. Sem isso, o html2canvas pode capturar
  // texto sem fonte ou imagens ainda em loading.
  const {
    waitForRender,
    renderSlideToCanvas,
    exportSlide,
    exportAll,
    exportPhotosOnly,
    exportPDF,
    cancelExport,
  } = useExport({
    slides, fmt, slideRefs,
    projectName: activeEntry?.name,
    productKind: doc.productKind === 'apresentacao' ? 'apresentacao' : activeProductKind,
    setExporting, setExportProgress, setError, toast,
  });

  const { handleCopyCaption, handleExportPackage } = useCaptionDelivery({
    caption, generateCaption, exportAll, toast, isPresentation:activeProductKind === 'apresentacao',
  });

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    consumePhotoZoneFileForSlide(activeIdx, file);
  };

  // B1: Remix com tom alternativo — re-roda handleGenerate com os mesmos args mas
  // adicionando um hint de tom. Usuário pode comparar com Cmd+Z (undo) depois.
  const remixWithTone = async (toneHint, hintLabel, { withImages = false } = {}) => {
    const prev = lastGenerateArgsRef.current;
    if (!prev) {
      toast('Gere um projeto primeiro — depois use o remix para variar o tom.', 'info');
      return;
    }
    toast(`Refazendo com tom «${hintLabel}»… o atual fica em Cmd+Z.`, 'info', 4000);
    const blendedTone = (prev.tone || '').trim()
      ? `${prev.tone} — variação solicitada: ${toneHint}`
      : `Variação solicitada: ${toneHint}`;
    try {
      return await handleGenerate({
        ...prev, tone: blendedTone, count: slides.length, remix: true,
        mode, creativePreset, slideTextDensity, contentObjective, cardVisualStyle, imgParams,
        fetchImagesNow: withImages && hasOpenAI,
      });
    } catch (e) {
      toast(e?.message || 'Não foi possível refazer com o novo tom.', 'error', 6000);
    }
  };

  /** Geração rápida a partir do prompt da aba Narrativa (usa styleKit + material). */
  const handleQuickGenerateFromNarrativa = async (promptText, {
    withImages = doc.quickGenerationScope === 'text_images',
    narrativeMode = doc.quickNarrativeMode || 'none',
    cardCount = quickCardCount,
    productKind = null,
    presentationPath: quickPresentationPath = null,
  } = {}) => {
    if (accessSessionRef.current?.free) { openUpgradeRef.current?.('text'); return undefined; }
    const topic = String(promptText || '').trim();
    if (!topic) {
      toast('Escreva o que você quer gerar no prompt.', 'error');
      return;
    }
    try {
      const wantPresentation = productKind
        ? productKind === 'apresentacao'
        : isApresentacaoPreset(creativePreset);
      const selectedPresentationPath = normalizePresentationPath(quickPresentationPath ?? presentationPath);
      const presentationRoute = getPresentationPath(selectedPresentationPath);
      const maxSlides = 24;
      const resolved = resolveQuickGenerationRequest(
        topic,
        wantPresentation ? presentationRoute.defaultSlideCount : 6,
        maxSlides,
      );
      const preferredCount = cardCount === 'auto' ? resolved.count : Number(cardCount);
      const count = wantPresentation
        ? (Number.isInteger(preferredCount) && preferredCount >= 1 && preferredCount <= maxSlides
            ? preferredCount
            : clampPresentationSlideCount(preferredCount, presentationRoute.defaultSlideCount))
        : (Number.isInteger(preferredCount) && preferredCount >= 1 && preferredCount <= maxSlides
            ? preferredCount
            : resolved.count);
      const { announcement } = resolved;
      const toneFromBrand = (brandToneIsReady(brand) && brand.useBrandVoice !== false)
        ? (brand.brandTone?.summary || brand.defaultTone || '').trim()
        : generationToneOrDefault(brand.defaultTone);
      const currentVisualPresetDef = resolvePresentationVisualPresetDefinition(
        visualPreset,
        visualPresets,
      );
      return await handleGenerate({
        topic,
        count,
        niche: styleKit.contextMd.trim() ? '' : (niche || ''),
        tone: styleKit.contextMd.trim() && !(brandToneIsReady(brand) && brand.useBrandVoice !== false)
          ? 'Use a voz do brief do projeto; na ausência, seja direto e concreto no idioma definido para o conteúdo'
          : generationToneOrDefault(toneFromBrand),
        audience: styleKit.contextMd.trim() ? '' : (brand.defaultAudience || ''),
        imgMode: 'dalle',
        imgParams,
        mode: wantPresentation ? 'editorial' : normalizeNarrativeModeId(narrativeMode),
        announcement: wantPresentation ? false : announcement,
        creativePreset: wantPresentation
          ? APRESENTACAO_PRESET_ID
          : (isApresentacaoPreset(creativePreset) ? 'livre' : (creativePreset || 'livre')),
        contentObjective: wantPresentation ? 'auto' : (announcement ? 'leads' : contentObjective),
        slideTextDensity: wantPresentation ? '1_2' : (announcement ? '1_5' : slideTextDensity),
        cardVisualStyle,
        visualPreset: wantPresentation
          ? (currentVisualPresetDef?.productKind === 'apresentacao'
              ? currentVisualPresetDef.id
              : presentationRoute.suggestedVisualPreset)
          : (currentVisualPresetDef?.productKind === 'apresentacao'
              ? DEFAULT_CAROUSEL_VISUAL_PRESET_ID
              : (currentVisualPresetDef?.id || visualPreset)),
        presentationPath: selectedPresentationPath,
        fetchImagesNow: withImages && hasOpenAI,
      });
    } catch (e) {
      if (!isGenerationCancelled(e)) toast(e?.message || 'Não foi possível gerar a partir do prompt.', 'error', 6000);
      return { cancelled: true };
    }
  };

  const [analyzingBrandTone, setAnalyzingBrandTone] = useState(false);
  /** Analisa e devolve o rascunho — o painel confirma antes de gravar (spec Fatia 2 / alinhamento). */
  const analyzeBrandTone = useCallback(async (options = {}) => {
    if (analyzingBrandTone) return null;
    if (!hasAnyAI) {
      openKeys();
      toast('Ative a IA de texto para analisar o tom.', 'info');
      return null;
    }
    const job = startAIJob(options.signal);
    setAnalyzingBrandTone(true);
    try {
      const prompt = buildBrandToneAnalysisPrompt({
        brand,
        styleKit,
        projectName: activeEntry?.name || styleKit?.name || '',
        socialEvidence: options.socialEvidence,
      });
      const raw = await runAIJob(
        () => callAI(prompt, {
          json: true,
          jsonParser: parseBrandToneAnalysisResponse,
          openaiKey,
          signal: job.signal,
          maxTokens: 3072,
        }),
        job.signal,
      );
      throwIfGenerationCancelled(job.signal);
      const parsed = raw?.result ?? raw;
      const tone = brandToneFromAnalysis(parsed);
      if (!tone?.method) throw new Error('A IA não devolveu um perfil de tom utilizável.');
      return tone;
    } catch (e) {
      if (isGenerationCancelled(e)) return null;
      throw e;
    } finally {
      job.finish?.();
      setAnalyzingBrandTone(false);
    }
  }, [analyzingBrandTone, hasAnyAI, brand, styleKit, activeEntry?.name, openaiKey, toast, setKeysOpen]);

  // Refina TODOS os slides com uma instrução geral (passa contexto para coerência)
  const refineAll = useCallback(async (instruction) => {
    const projectId = activeProjectRef.current;
    if (!slides.length) return;
    setRefining(true);
    const job = startAIJob();
    try {
      const refiningPresentation = isApresentacaoPreset(creativePreset);
      const refineAllHybrid = isPersoHybridDensity(creativePreset, slideTextDensity);
      const refineAllWantsBody = refiningPresentation
        || isTendenciaCulturaPreset(creativePreset)
        || refineAllHybrid;
      const presentationRefineTextLimits = refiningPresentation
        ? presentationTextLimitsFromSlides(slides)
        : null;
      const presentationRefineLimitsBlock = refiningPresentation
        ? buildPresentationLimitsBlock(
            { presentationTextLimits: presentationRefineTextLimits },
            slides.length,
          )
        : '';
      const ctx = slides.map((s, i) =>
        `${i + 1}. Título: "${s.title}" | Subtítulo: "${s.subtitle}"${
          refineAllWantsBody ? ` | bodyAfterImage: ${JSON.stringify(s.bodyAfterImage ?? '')}` : ''
        }`,
      ).join('\n');
      const brandBlock = buildBrandBlock(brand);
      const projectContextBlock = buildProjectContextBlock(styleKit);
      const styleKitTextHint = buildStyleKitTextHint(styleKit);
      const { materialBlock, materialPriorityBlock, factualSource = '' } = await runAIJob(() => resolveMaterialPromptParts(material, toast, { presentationPath: refiningPresentation ? presentationPath : null }), job.signal);
      const factualConfig = { presetId: creativePreset, densityId: slideTextDensity,
        factualSource: [doc.editorialContext?.topic, factualSource, styleKit.contextMd, brand.bio].filter(Boolean).join('\n'),
        userInstructions: [material.context, instruction].filter(Boolean).join('\n') };
      const voiceBulk = buildRefineVoiceRules(creativePreset, mode);
      const layoutBulk = buildGenerationSlideLayoutRules(mode, creativePreset, slideTextDensity, slides.length, presentationPath);
      const refinePrompt = refiningPresentation
        ? `Atue como editor de apresentações profissionais. Reescreva TODOS os slides do deck 16:9 abaixo aplicando a instrução do usuário, preservando uma progressão própria de apresentação e o caminho ${getPresentationPath(presentationPath).label}.

Deck atual:
${ctx}
${brandBlock}${projectContextBlock}${styleKitTextHint}${materialBlock}${materialPriorityBlock}
Instrução: ${instruction}

REGRAS:
${voiceBulk}
${buildApresentacaoRefineHint(presentationPath)}
${presentationRefineLimitsBlock}
- Mantenha exatamente ${slides.length} slides na mesma ordem e uma ideia central por slide.
- Nos slides de conteúdo, escreva o título como conclusão sustentada pelo subtítulo ou pela evidência disponível.
- Não invente números, fontes, resultados ou fatos ausentes do material.
- Desenvolva subtitle e bodyAfterImage conforme a função de cada slide, com argumento, exemplo ou evidência disponíveis; preserve os fatos e as ressalvas, sem repetir slogans.
- Não use ganchos, cliffhangers, “arraste”, hashtags nem CTA de Instagram.
- Respeite a identidade verbal, o modo de entrega e o material acima.

${layoutBulk}

Retorne APENAS JSON: {"slides":[{"title":"...","subtitle":"...","bodyAfterImage":"..."}]}`
        : `Atue como editor de carrossel para Instagram. Reescreva TODOS os slides do carrossel abaixo aplicando a instrução do usuário, mantendo coerência narrativa entre eles.

${buildNarrativeModeReminder(mode)}
${buildContentObjectiveReminder(contentObjective)}

Carrossel atual:
${ctx}
${brandBlock}${projectContextBlock}${styleKitTextHint}${materialBlock}${materialPriorityBlock}
Instrução: ${instruction}

REGRAS DE VOZ:
${voiceBulk}
${buildFactualGroundingPrompt(factualConfig)}
${buildTendenciaCulturaRefineSlideHint(creativePreset, slideTextDensity)}
${isApresentacaoPreset(creativePreset) ? buildApresentacaoRefineHint() : ''}
${refineAllHybrid ? '- Layout Personalizado (1/1 ou 1/2): do 3.º slide em diante o card é sanduíche — reescreva também "bodyAfterImage" (payoff abaixo da foto) mantendo o campo vazio nos slides 1–2.\n' : ''}- Mantenha exatamente ${slides.length} slides na mesma ordem (slide 1 = abertura do arco do modo; último = fecho/CTA conforme o modo).
- Respeite a identidade verbal e o material acima.

${layoutBulk}

Retorne APENAS JSON: ${refineAllWantsBody
          ? '{"slides":[{"title":"...","subtitle":"...","bodyAfterImage":"..."}]}'
          : '{"slides":[{"title":"...","subtitle":"..."}]}'}`;
      const r = await callAI(
        refinePrompt,
        { json:true, openaiKey, signal: job.signal, ...presentationAIOptions(creativePreset, presentationPath), maxTokens: refiningPresentation ? Math.min(8192, 3072 + slides.length * 512) : 4096 }
      );
      throwIfGenerationCancelled(job.signal);
      if (!Array.isArray(r?.slides) || r.slides.length !== slides.length) throw new Error('O refinamento mudou a quantidade de cards. Mantive o conteúdo anterior.');
      if (activeProjectRef.current !== projectId) return;
      const applyRefinedSlides = source => source.map((s, i) => {
        const total = source.length;
        const isCultureSandwich =
          isTendenciaCulturaPreset(creativePreset) && i !== 0 && i !== total - 1;
        const isHybridSandwich =
          isPersoHybridDensity(creativePreset, slideTextDensity) && i >= 2;
        const allowBodyAfter = refiningPresentation || isCultureSandwich || isHybridSandwich;
        const refined = {
          ...s,
          title: stripLeadingSlideCardLabel(String(r.slides[i]?.title ?? s.title ?? '').trim()),
          subtitle: stripLeadingSlideCardLabel(String(r.slides[i]?.subtitle ?? s.subtitle ?? '').trim()),
          ...(allowBodyAfter && typeof r.slides[i]?.bodyAfterImage === 'string'
            ? { bodyAfterImage: stripLeadingSlideCardLabel(String(r.slides[i].bodyAfterImage).trim()) }
            : {}),
        };
        return refiningPresentation && isPitchPath(presentationPath) ? cleanPitchSlide(refined) : refined;
      });
      const refinedSlides = applyRefinedSlides(slides);
      if (refiningPresentation) {
        assertPresentationTextLimits(
          refinedSlides,
          presentationRefineTextLimits,
          'Refinamento',
        );
      } else assertSocialRefinement({ slides }, { slides: refinedSlides }, factualConfig);
      setSlides(prev => applyRefinedSlides(prev));
      toast('Todos os slides refinados', 'success');
    } catch(e) { if (!isGenerationCancelled(e)) setError(e.message); }
    finally { job.finish(); setRefining(false); }
  }, [slides, setSlides, setError, toast, openaiKey, brand, material, styleKit, creativePreset, mode, slideTextDensity, contentObjective, presentationPath, doc.editorialContext?.topic]);

  // Aplica um template pronto (preenche slides + brand + composições)
  const applyTemplate = useCallback((tpl, { generateImages = false } = {}) => {
    if (activeProductKind === 'apresentacao') {
      setTemplatesOpen(false);
      toast('Os templates prontos são de carrossel. Abra ou crie um carrossel para aplicá-los.', 'info', 5200);
      return;
    }
    const projectId = activeProjectRef.current;
    const palette = PALETTES[tpl.palette] || PALETTES[0];
    // Fontes vêm SÓ do pairing — os índices titleFont/bodyFont dos templates
    // eram ignorados aqui mas exibidos no preview do modal, então o card do
    // modal podia mostrar uma fonte que nunca seria aplicada.
    const pairing = FONT_PAIRINGS.find((p) => p.id === tpl.pairingId) || FONT_PAIRINGS[0];
    const titleFont = { val: pairing.titleFont };
    const bodyFont = { val: pairing.bodyFont };
    const zonesByKey = {
      cover: DEFAULT_CANVAS_ZONES_COVER_FULLBLEED,
      classic: DEFAULT_CANVAS_ZONES_CLASSIC,
      sandwich: DEFAULT_CANVAS_ZONES_SANDWICH,
      stat: DEFAULT_CANVAS_ZONES_STAT,
    };
    let newSlides = [];
    history.set((d) => {
      // Assinatura do template (barra editorial, contador, selo) substitui a
      // anterior por inteiro — a mesma regra anti-acúmulo dos padrões visuais.
      const brandLimpo = { ...d.brand };
      for (const k of PRESET_BRAND_SIGNATURE_KEYS) delete brandLimpo[k];
      const nextBrand = {
        ...brandLimpo,
        ...(tpl.signature || {}),
        bg: palette.bg,
        titleColor: palette.title,
        subtitleColor: palette.subtitle,
        textColor: palette.text,
        accent: palette.accent,
        titleFont: titleFont.val,
        bodyFont: bodyFont.val,
        textTitleWeight: clampTitleWeight(
          titleFont.val,
          pairing?.textTitleWeight ?? d.brand?.textTitleWeight ?? 700,
        ),
        showSwipeCue: true,
      };
      const hb = hydrateBrandTextColors(nextBrand);
      const n = tpl.slides.length;
      newSlides = tpl.slides.map((s, i) => {
        const composition = s.composition || inferCompositionId({
          index: i,
          total: n,
          hasPhoto: !!s.q,
          hasBodyAfter: !!s.body,
          isStat: s.composition === 'stat_proof' || (!s.q && /%|×|x\b|\d/.test(String(s.title || ''))),
        });
        const base = {
          ...mkSlide(i + 1, hb),
          title: s.title,
          subtitle: s.subtitle,
          bodyAfterImage: s.body || '',
          imageQuery: s.q || '',
          imgMode: 'dalle',
          bgImage: null,
          layout: i === 0 ? 'mc' : 'bl',
          align: i === 0 ? 'center' : 'left',
        };
        return applyCompositionToSlide(base, composition, zonesByKey);
      });
      return docAfterReadyTemplate(d, { slides: newSlides, brand: hb, creativePreset: tpl.creativePreset });
    });
    setActiveIdx(0);
    toast(`Template "${tpl.name}" aplicado`, 'success');
    trackEvent('template_applied', { template: tpl.id || tpl.name, slides: tpl.slides.length, images: generateImages ? 'confirmed' : 'layout_only' });
    if (!generateImages) return;
    if (!hasOpenAI) {
      toast('O layout foi aplicado, mas a geração de imagens não está disponível nesta conta.', 'warning', 6000);
      return;
    }
    // Guard contra race-condition (mesmo padrão do handleGenerate)
    if (imgGenAbortRef.current) imgGenAbortRef.current.cancelled = true;
    const templateJob = startAIJob();
    const abort = { cancelled: false };
    templateJob.signal.addEventListener('abort', () => { abort.cancelled = true; }, { once: true });
    imgGenAbortRef.current = abort;
    (async () => {
      let failCount = 0;
      let stoppedByQuota = false;
      const targets = tpl.slides.map((slide, index) => ({
        index,
        q:String(slide?.q || '').trim(),
        slideId:newSlides[index]?.id,
        expectedImageIdentity:slideImageIdentity(newSlides[index]),
      })).filter(item => item.q && item.slideId);
      let completed = 0;
      const templateAnchor = { url: null };
      setGenProgress({ phase:'template_images', current:0, total:targets.length, label:`Gerando imagens do template (0/${targets.length})…` });
      try {
        // Teste real 03/12: referência ausente não faz cada card falhar.
        const templateKit = await kitWithAvailableReferences(styleKit).catch(() => styleKit);
        for (const { index:i, q, slideId, expectedImageIdentity } of targets) {
          if (abort.cancelled || activeProjectRef.current !== projectId) break;
          // FE-10: mesma conferência do lote da geração, antes de pagar.
          if (imageBatchSkipReason({ slides: history.getState()?.slides, slideId, expectedImageIdentity, generatingIds: slideImgGenIdsRef.current })) {
            completed += 1;
            continue;
          }
          slideImgGenIdsRef.current.add(slideId);
          setSlideImgGenBusy(prev => ({ ...prev, [slideId]:true }));
          setGenProgress({ phase:'template_images', current:completed, total:targets.length, label:`Gerando imagem do card ${i + 1} (${completed + 1}/${targets.length})…` });
          try {
            // Mesma função única dos anexos; o modelo pede imagem como carrossel e
            // não tem cena dirigida, então os anexos seguem como antes.
            const baseRefs = presentationStyleAttachments({
              slide: newSlides[i], fmt: fmt === 'apresentacao' ? 'carrossel' : fmt,
              baseRefs: await resolveImageReferences(templateKit, newSlides[i]?.refImage, newSlides[i]?.refImageId || newSlides[i]?.refImageAssetId, newSlides[i]?.imageReferences),
            });
            const anchorPlan = fmt !== 'apresentacao'
              ? planPersonAnchor({ visualBible: null, imageQuery: q, anchorUrl: templateAnchor.url, refCount: baseRefs.length })
              : { refImages: [], direction: '', canBecomeAnchor: false, excludeEntityIds: [] };
            if (imageBatchSkipReason({ slides: history.getState()?.slides, slideId, expectedImageIdentity })) continue;
            const url = await generateDALLEWithRetry(q, openaiKey, imgParams, {
              signal: templateJob.signal,
              refImages: [...baseRefs, ...anchorPlan.refImages],
              imageDirection: composeImageDirection({
                styleKit: templateKit, slide: newSlides[i], fmt: fmt === 'apresentacao' ? 'carrossel' : fmt, visualBible: null,
                anchorPlan, baseReferenceCount: baseRefs.length,
              }),
              aspectRatio: imageAspectRatioForSlide(newSlides[i], fmt === 'apresentacao' ? 'carrossel' : fmt),
              onPromptPlan: plan => imagePromptCutGateRef.current(plan, projectId),
              usageContext: {
                projectId,
                projectName: activeEntry?.name || '',
                cardId: slideId,
                cardNumber: i + 1,
              },
            });
            if (anchorPlan.canBecomeAnchor && !templateAnchor.url && typeof url === 'string' && url.startsWith('data:image/')) templateAnchor.url = url;
            const patchImg = await guardarImagemDoSlide(url);
            const liveTarget = activeProjectRef.current === projectId
              ? slidesLiveRef.current?.find((slide) => slide.id === slideId)
              : null;
            if (!liveTarget || slideImageIdentity(liveTarget) !== expectedImageIdentity) {
              if (patchImg.bgImageId) imageDelete(patchImg.bgImageId).catch(() => {});
            } else if (!abort.cancelled) {
              setSlides(prev => applySlidePatchIfImageCurrent(prev, {
                id:slideId,
                expectedImageIdentity,
                patch:{ ...patchImg, bgImageFailed:false, bgImageError:null, bgImageSource:'ai' },
              }));
            }
          } catch (e) {
            if (isGenerationCancelled(e)) break;
            if (e?.code === 'image_prompt_declined') break;
            failCount++;
            console.warn(`Template imagem slide ${i + 1}:`, e.message);
            if (!abort.cancelled && activeProjectRef.current === projectId)
              setSlides(prev => applySlidePatchIfImageCurrent(prev, {
                id:slideId,
                expectedImageIdentity,
                patch:{ bgImageFailed:true, bgImageError:e?.code || e?.message || 'generation_failed' },
              }));
            // Referência incompatível com o gerador: os demais cards falhariam igual; avisa e para.
            if (['reference_unsupported', 'quota_exhausted', 'plan_no_images', 'session_required', 'subscription_inactive', 'rate_limited'].includes(e?.code)) {
              stoppedByQuota = true;
              toast(e.message || 'A geração parou porque não há créditos disponíveis.', 'error', 7000);
              break;
            }
          } finally {
            completed += 1;
            slideImgGenIdsRef.current.delete(slideId);
            setSlideImgGenBusy(prev => { const next = { ...prev }; delete next[slideId]; return next; });
            setGenProgress({ phase:'template_images', current:completed, total:targets.length, label:`Gerando imagens do template (${completed}/${targets.length})…` });
          }
        }
      } finally {
        templateJob.finish();
        setGenProgress(prev => prev?.phase === 'template_images' ? null : prev);
      }
      if (!abort.cancelled && failCount > 0 && !stoppedByQuota)
        toast(failCount === 1
          ? '1 imagem do template não carregou. Toque no card para tentar de novo.'
          : `${failCount} imagens do template não carregaram. Toque no card para tentar de novo.`, 'warning', 5000);
    })();
  }, [activeProductKind, fmt, history, toast, setSlides, hasOpenAI, openaiKey, imgParams, styleKit, activeEntry?.name]);

  // Reordena slides (drag-and-drop)
  const reorderSlides = useCallback((from, to) => {
    if (from === to || from < 0 || to < 0 || from >= slides.length || to >= slides.length) return;
    setSlides(prev => moveSlideTo(prev, from, to));
    setActiveIdx(to);
  }, [slides.length, setSlides]);

  // Atalhos de teclado globais
  useEffect(() => {
    const isEditable = (el) => {
      if (!el) return false;
      const tag = (el.tagName || '').toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
    };
    const onKey = (e) => {
      // Permite undo/redo mesmo com modais abertos? Não — bloqueamos se houver modal.
      // Qualquer overlay bloqueia os atalhos. Landing/paywall/login e a intro de
      // modos faltavam: com eles abertos, setas/Delete/F agiam no documento por baixo.
      // Alguns diálogos vivem dentro dos painéis e não têm estado neste
      // componente (ex.: Importar texto). A semântica do próprio DOM também
      // deve bloquear atalhos que editariam o documento por trás do modal.
      const modalInDom = typeof document !== 'undefined'
        && !!document.querySelector('[role="dialog"][aria-modal="true"]');
      const anyModalOpen = modalInDom || resultsOpen || setupOpen || researchOpen || seriesOpen || keysOpen || templatesOpen || hookVarsOpen || helpOpen || imgPrompt.open || fullscreenOpen || tourOpen || libraryOpen || brandsOpen || imageCropOpen || photoPositionOpen || modesIntroOpen || landingOpen || paywallOpen || loginOpen || !!templateGalleryTab;
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key;
      if (creationSession) {
        if (mod && k.toLowerCase() === 's') e.preventDefault();
        return;
      }

      // Cmd/Ctrl+S: grava já. Vale mesmo com modal aberto — nunca é destrutivo.
      if (mod && (k === 's' || k === 'S')) {
        e.preventDefault();
        salvarProjeto();
        return;
      }

      // Só o salvamento explícito atravessa overlays. Todo o restante pertence
      // ao diálogo aberto; nunca editar/exportar o documento escondido atrás.
      if (anyModalOpen) return;

      if (resultsOpen) return;
      if (shellView === 'home') {
        if (mod && k === '/') {
          e.preventDefault();
          setHelpOpen(o => !o);
          return;
        }
        if (!mod && !isEditable(e.target) && !anyModalOpen && k === '?') {
          e.preventDefault();
          setHelpOpen(o => !o);
          return;
        }
        return;
      }

      // Atalhos com modificador (funcionam mesmo em campos de texto, exceto undo dentro do campo)
      if (mod && !e.shiftKey && (k === 'z' || k === 'Z')) {
        if (isEditable(e.target)) return; // deixa o input fazer undo nativo
        e.preventDefault(); history.undo(); return;
      }
      if (mod && ((e.shiftKey && (k === 'z' || k === 'Z')) || k === 'y' || k === 'Y')) {
        if (isEditable(e.target)) return;
        e.preventDefault(); history.redo(); return;
      }
      const layerAction = layerActionForKey(e);
      if (layerAction) {
        // Vale também com o foco no campo do painel: selecionar o título abre o
        // campo de texto, e ⌘[ / ⌘] não fazem nada dentro de um campo.
        const selectedKey = selectedCardElement?.slideId === slides[activeIdx]?.id ? selectedCardElement.key : null;
        if (selectedKey) { e.preventDefault(); cardActionsRef.current?.applyLayerAction(activeIdx, selectedKey, layerAction); }
        return;
      }
      if (mod && (k === 'd' || k === 'D')) {
        if (isEditable(e.target)) return;
        e.preventDefault();
        // Elemento inserido selecionado: ⌘D duplica o elemento, como no Canva.
        const selectedKey = selectedCardElement?.slideId === slides[activeIdx]?.id ? selectedCardElement.key : null;
        if (selectedKey?.startsWith('ov_')) { cardActionsRef.current?.duplicateCardElement(activeIdx, selectedKey); return; }
        duplicateSlide(activeIdx); return;
      }
      if (mod && (k === 'e' || k === 'E')) {
        if (isEditable(e.target)) return;
        e.preventDefault(); exportSlide(activeIdx); return;
      }
      if (mod && (k === 's' || k === 'S')) {
        if (isEditable(e.target)) return;
        e.preventDefault(); exportAll(); return;
      }
      if (mod && (k === '/' )) {
        e.preventDefault(); setHelpOpen(o=>!o); return;
      }

      // Atalhos sem modificador — só fora de campos de texto e sem modal aberto
      if (isEditable(e.target) || anyModalOpen) return;
      if (k === 'ArrowLeft')  { e.preventDefault(); setActiveIdx(i => Math.max(0, i-1)); return; }
      if (k === 'ArrowRight') { e.preventDefault(); setActiveIdx(i => Math.min(slides.length-1, i+1)); return; }
      if (k === 'Delete' || k === 'Backspace') {
        // Com elemento seleccionado: apaga só esse (CTA, texto, logo…).
        // Sem selecção: não apaga o card inteiro — use o ícone do lixo.
        if (selectedCardElement?.slideId === slides[activeIdx]?.id && selectedCardElement.key) {
          e.preventDefault();
          deleteCardTarget(activeIdx);
        }
        return;
      }
      if (k === 'n' || k === 'N') { e.preventDefault(); addSlide(); return; }
      if (k === 'f' || k === 'F') { e.preventDefault(); setFullscreenOpen(o=>!o); return; }
      if (k === '?') { e.preventDefault(); setHelpOpen(o=>!o); return; }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIdx, slides, selectedCardElement, deleteCardTarget, history, setupOpen, researchOpen, seriesOpen, resultsOpen, keysOpen, templatesOpen, hookVarsOpen, helpOpen, imgPrompt.open, fullscreenOpen, tourOpen, libraryOpen, brandsOpen, imageCropOpen, photoPositionOpen, modesIntroOpen, landingOpen, paywallOpen, loginOpen, templateGalleryTab, shellView, creationSession]); // eslint-disable-line

  const openCardElement = useCallback((slideId, key, { navigate = false } = {}) => {
    if (!slideId || !key) return;
    const index = slides.findIndex((item) => item.id === slideId);
    if (index >= 0) setActiveIdx(index);
    setSelectedCardElement({ slideId, key });
    const elementTarget = cardElementEditorTarget(key);
    if (!elementTarget) return;
    const target = appMode === 'criador'
      ? { ...elementTarget, tab: 'ajustes', section: key === 'photo' ? 'imagem-ajustes'
        : ['title', 'subtitle', 'text', 'eyebrow', 'bodyAfterImage', 'offer'].includes(key) || key.startsWith('ov_') ? 'texto-caixa'
          : key === 'logo' ? 'marca-logo' : 'ajustes-estilos' }
      : elementTarget;
    const rank = { criador: 1, diretor: 2, studio: 3 };
    if (navigate) {
      if ((rank[appMode] || 1) < (rank[target.mode] || 1)) setAppMode(target.mode);
      setTab(target.tab);
      setDrawerOpen(true);
    } else if (target.tab !== tab) {
      return;
    }
    setEditorFocus({ slideId, key, tab: target.tab, section: target.section, at: Date.now() });
  }, [slides, appMode, tab, setAppMode]);

  const currentDocumentFingerprint = useMemo(() => projectCacheFingerprint(activeEntry ? { ...activeEntry, doc } : null), [activeEntry, doc]);
  const cloudReceipt = cloudReceipts[activeDocId];
  const confirmedCloudAt = cloudReceipt && cloudReceipt.owner === readDataOwner()
    && cloudReceipt.fingerprint === currentDocumentFingerprint ? cloudReceipt.at : null;
  const saveIndicator = <ProjectSaveStatus localSavedAt={lastSavedAt} cloudSavedAt={confirmedCloudAt} busy={!accessFree && (cloudSyncBusy || autoSaveBusy)} error={cloudUnsaved} onRetry={salvarProjeto} deviceOnly={accessFree} onUpgrade={accessFree ? () => openUpgrade('cloud') : undefined} />;

  const editingCardVisual = !!panelSlide.visualBrand && ['texto', 'visual', 'ajustes'].includes(tab);
  const sidebarBrand = editingCardVisual ? { ...displayBrand, ...sanitizeCustomVisualPresetBrand(panelSlide.visualBrand) } : displayBrand;
  const setSidebarBrand = editingCardVisual ? next => history.set(d => editCardVisualBrand(d, activeIdx, next)) : setBrand;

  const applyPublishedTemplate = (template) => {
    try {
      history.set((current) => applyTemplateToDoc(current, template.content));
      setTemplateGalleryTab('');
      toast(`Modelo «${template.name}» aplicado. Textos e fotos foram mantidos.`, 'success', 5000);
      trackEvent('published_template_applied', { template: template.id });
      recordTemplateUse(template.id).catch(() => { /* contagem de uso não bloqueia */ });
    } catch (error) {
      toast(error?.message || 'Não foi possível aplicar este modelo.', 'error', 5000);
    }
  };

  const sidebarProps = {
    freePlan: accessFree, onUpgrade: openUpgrade,
    onOpenTemplateGallery: (tab = 'gallery') => setTemplateGalleryTab(tab),
    saveIndicator,
    onReviewChange: review => history.set(d => ({ ...d, clientReview: review })),
    // setHookLibrary/niche: botão "salvar hook na biblioteca" (SidebarContent).
    // hookLibrary em si só é lido pelo GenerateModal — não entra aqui.
    setHookLibrary, niche,
    onOpenResults: () => setResultsOpen(true),
    slide: panelSlide, slides, activeIdx, brand: sidebarBrand, setBrand:setSidebarBrand, updateSlide,
    onSaveBrandLogo: appMode === 'criador' ? saveQuickProjectLogo : editingCardVisual ? null : saveBrandLogo,
    setSlides,
    // Ações "em todos os cards" do painel: um passo de desfazer, na proporção aberta.
    editDoc: (transform) => history.set(transform),
    addSlide, deleteSlide, duplicateSlide, moveSlide, refineSlide, refining,
    onAddCardPhotos: () => openCardPhotoPicker(activeIdx),
    // Editar por conversa (aba Texto, só apresentação).
    chatMessages: chatMessagesView, chatScope, setChatScope, sendSlideChat, undoSlideChat, applyChatPending, cancelChatPending,
    confirmChatRecompose, cancelSlideChat, chartsAvailable, chatBusy,
    generateCaption, genCaption, caption, setCaption, handleCopyCaption, handleExportPackage,
    setSetupOpen: setSetupOpenForSidebar,
    setResearchOpen, fileInputRef,
    exportSlide, exportAll, exportPDF, exporting, exportProgress, tab, setTab,
    openaiKey, hasOpenAI, imageGenerationAvailability, hasTextAI: hasAnyAI, ownTextKey: !!String(aiSettings.keys[selectedTextProvider] || '').trim(), setKeysOpen,
    setTemplatesOpen, setHookVarsOpen, refineAll, askPrompt, toast,
    material, setMaterial,
    styleKit, setStyleKit,
    onQuickGenerate: handleQuickGenerateFromNarrativa,
    quickPrompt, setQuickPrompt,
    quickNarrativeMode: doc.quickNarrativeMode || 'none',
    generationScope: doc.quickGenerationScope || 'text',
    onGenerationScopeChange: value => history.set(d => ({ ...d, quickGenerationScope:value })),
    onQuickNarrativeModeChange: value => history.set(d => ({ ...d, quickNarrativeMode: value })),
    genBusy: !!genProgress,
    imgParams, setImgParams,
    setBrandsOpen, brandRoster, activeBrandId,
    onSelectBrand: selectBrandForProduction,
    onSaveBrandContext: saveBrandContext,
    setLibraryOpen, libraryCount: library.length,
    library,
    activeDocId,
    onOpenProject: openDoc,
    onNewProject: createProjectByKind,
    onDeleteProject: (docId) => {
      const id = docId || activeDocId;
      if (!id) return;
      const entry = library.find((e) => e.id === id);
      const name = (entry?.name || 'este projeto').trim() || 'este projeto';
      const cloudLibrary = PROJECTS_V2 && !accessFree;
      if (!window.confirm(`Apagar o projeto «${name}» por completo?\n\nTodos os cards serão removidos da biblioteca ${cloudLibrary ? 'da sua conta' : 'deste navegador'}.`)) return;
      void deleteDoc(id);
      if (!cloudLibrary) toast('Projeto apagado.', 'success', 3000);
    },
    selectedCardElement,
    editorFocus,
    onSelectCardElement: (key) => openCardElement(slide.id, key),
    onCreateText: () => createTextAreaAt(activeIdx),
    onGenerateProject: generateProjectByKind,
    onPickVideo: () => videoFileInputRef.current?.click(),
    onRemoveVideo: removeVideoFromActiveSlide,
    openRefImagePicker,
    removeSlideReference,
    renameSlideReference,
    slideImgGenBusy,
    generateSlideImageAt,
    creativePreset,
    setCreativePreset,
    fmt,
    applyTypographyToAllCards,
    applyBrandTypographyToAllSlides,
    setBrandTypography,
    canRestoreStyleHierarchy,
    restoreStyleHierarchy,
    canvasEditMode, setCanvasEditMode,
    showPreviewAlignGrid, setShowPreviewAlignGrid,
    anyCanvasEnabled: displaySlides.some((s) => s.canvas?.enabled),
    anyCanvasSaved: displaySlides.some((s) => !!s.canvas?.zones),
    removeCanvasLayout,
    patchCanvasZonesAt,
    openPhotoZoneImport,
    onImportPhotoAt: consumePhotoZoneFileForSlide,
    handleBatchPhotos,
    batchPhotoInputRef,
    enableCanvasLayout,
    disableCanvasLayout,
    onOpenImageCrop: () => setImageCropOpen(true),
    onOpenPhotoPosition: () => setPhotoPositionOpen(true),
    remixWithTone,
    hasLastGenerate,
    exportPhotosOnly,
    visualPreset,
    applyVisualPreset: applyVisualStylePreset,
    brandColorSource: doc.brandColorSource || (savedBrandIdentity ? 'style' : null),
    setBrandColorSource: savedBrandIdentity || doc.brandColorSource ? setBrandColorSource : null,
    visualPresets,
    saveCustomVisualPreset,
    quickCardCount,
    setQuickCardCount,
    presentationPath,
    setPresentationPath,
    autoAdjustAllSlides,
    appMode,
    setActiveIdx,
    activeEntry,
    analyzingBrandTone,
    analyzeBrandTone,
    setAppMode,
    exportDoc,
    onImportTextApply: handleImportTextApply,
    onTeamShareLinked: handleTeamShareLinked,
    onTeamDocPulled: handleTeamDocPulled,
    onTeamShareJoined: handleTeamShareJoined,
    historyDoc: doc,
    generateMissingImages: async (targetSlideIds = null) => {
      // FE-11: mesma regra da contagem do painel; foto que existe na conta não é candidata.
      const candidates = slidesPendingImageGeneration(slides, targetSlideIds)
        .map(({ slide, index }) => ({ s: slide, i: index }));
      // Direção de arte, parte 4: a arte de fundo que faltou entra no lote (1 imagem).
      const missingDeckArt = activeProductKind === 'apresentacao' && !(Array.isArray(targetSlideIds) && targetSlideIds.length) && deckNeedsArt(slides);
      if (!candidates.length && !missingDeckArt) {
        toast(`Nenhum ${activeProductKind === 'apresentacao' ? 'slide' : 'card'} pendente de imagem (ou sem palavras-chave).`, 'info');
        return;
      }
      trackEvent('criar_rapido_images', { count: String(candidates.length) });
      // Mantém um job pai vivo durante o lote. Sem ele, cancelar abortava apenas
      // a imagem atual e o loop começava o card seguinte como uma nova geração.
      const batchJob = startAIJob();
      const generationProjectId = activeProjectRef.current;
      let generated = 0;
      let restored = 0;
      let failed = 0;
      try {
        for (const { s, i } of candidates) {
          throwIfGenerationCancelled(batchJob.signal);
          if (activeProjectRef.current !== generationProjectId) break;
          // Um ID persistido pode estar apenas aguardando hidratação. Recupera
          // seus bytes antes de gastar quota; se o registro sumiu, limpa o ID
          // órfão para que a geração abaixo possa reparar o slide.
          if (s.bgImageId) {
            let storageReadFailed = false;
            try {
              const cached = imagemUrlsRef.current.get(s.bgImageId);
              const entry = cached ? null : await imageGet(s.bgImageId);
              const restoredUrl = cached || (entry?.blob ? URL.createObjectURL(entry.blob) : null);
              if (restoredUrl) {
                imagemUrlsRef.current.set(s.bgImageId, restoredUrl);
                setSlides(prev => activeProjectRef.current !== generationProjectId ? prev : applyPersistedImagePatches(prev, [{
                  id: s.id,
                  expectedImageId: s.bgImageId,
                  patch: { bgImage: restoredUrl, bgImageFailed: false, bgImageError: null },
                }]));
                restored++;
                continue;
              }
            } catch (error) {
              console.warn('[imagem] recuperação antes do lote falhou:', error?.message || error);
              storageReadFailed = true;
            }
            if (storageReadFailed) {
              // Uma falha de leitura pode ser temporária. Não apaga a referência
              // persistida nem gasta quota gerando outra imagem por cima dela.
              setSlides(prev => activeProjectRef.current !== generationProjectId ? prev : applyPersistedImagePatches(prev, [{
                id: s.id,
                expectedImageId: s.bgImageId,
                patch: { bgImageFailed: true, bgImageError: 'stored_image_unavailable' },
              }]));
              failed++;
              continue;
            }
          }
          // eslint-disable-next-line no-await-in-loop
          const result = await generateSlideImageAt(i, batchJob.signal, {
            projectId: generationProjectId,
            slideId: s.id,
          });
          if (result?.reason === 'image_prompt_declined') break;
          if (result?.ok) generated++;
          else {
            failed++;
            if (s.bgImageId && result?.reason !== 'stale_target' && result?.reason !== 'already_generating') {
              setSlides(prev => activeProjectRef.current !== generationProjectId ? prev : applyPersistedImagePatches(prev, [{
                id: s.id,
                expectedImageId: s.bgImageId,
                patch: {
                  bgImage: null,
                  bgImageId: null,
                  bgImageFailed: true,
                  bgImageError: 'stored_image_missing',
                },
              }]));
            }
          }
          throwIfGenerationCancelled(batchJob.signal);
        }
        if (missingDeckArt && activeProjectRef.current === generationProjectId) {
          try {
            const art = await deckArtGenRef.current({ projectId: generationProjectId, signal: batchJob.signal, axes: imgParams, deckSlides: slidesLiveRef.current || slides });
            if (art?.ok) generated++;
          } catch (error) {
            if (isGenerationCancelled(error)) throw error;
            if (error?.code !== 'image_prompt_declined') failed++;
          }
        }
        const parts = [];
        if (generated) parts.push(`${generated} gerada${generated === 1 ? '' : 's'}`);
        if (restored) parts.push(`${restored} recuperada${restored === 1 ? '' : 's'}`);
        if (failed) parts.push(`${failed} com falha`);
        if (parts.length) {
          toast(`Imagens: ${parts.join(' · ')}.`, failed ? 'warning' : 'success', 5200);
        }
      } catch (error) {
        if (!isGenerationCancelled(error)) {
          toast(error?.message || 'Não foi possível concluir as imagens.', 'error');
        }
      } finally {
        batchJob.finish();
      }
    },
    imagesBatchBusy: Object.values(slideImgGenBusy || {}).some(Boolean),
    onOpenSeries: () => setSeriesOpen(true),
    libraryFolders,
    setDocFolder,
    setDocPublicationDate,
    createFolder,
    setDocStatus,
  };

  const desktopThumbWidth = f.w * previewScale;
  const isPresentationProject = activeProductKind === 'apresentacao';
  const stripThumbWidth = isPresentationProject ? 80 : 44;
  const stripThumbHeight = isPresentationProject ? 45 : 56;
  const completePasswordLogin = () => {
    // Passa pelo mesmo isolamento/restauração usado no retorno do Google.
    lockAccountDataWrites();
    window.location.assign('/?app=1&login=password');
  };

  if (landingOpen) {
    return (
      <div
        className="vc-landing-shell"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 10000,
          overflowY: 'auto',
          overflowX: 'hidden',
          WebkitOverflowScrolling: 'touch',
          background: 'var(--bg-primary, #0e0c14)',
        }}
      >
        <style>{GLOBAL_STYLE}</style>
        <Suspense fallback={<BootScreen />}>
          <OnboardingLandingProduct
            onEnter={completeLanding}
            onLogin={() => { setLoginMode('login'); setLoginHint(''); setLoginOpen(true); }}
            onRegister={() => { setLoginMode('register'); setLoginHint(''); setLoginOpen(true); }}
          />
          <LoginModal
            open={loginOpen}
            initialMode={loginMode}
            onClose={() => setLoginOpen(false)}
            initialEmail={paywallEmail}
            hint={loginHint}
            onLoggedIn={completePasswordLogin}
          />
        </Suspense>
      </div>
    );
  }

  if (access.status === 'loading' || (canUseStudio && !accountLibraryReady)) {
    return (
      <BootScreen
        label={accessActive ? 'Restaurando seus projetos…' : 'Abrindo sua conta…'}
        busy={!accountRestoreError}
      >
        {accountRestoreError && <div role="alert" style={{ lineHeight: 1.6 }}>
          <p>{accountRestoreError}</p>
          <button className="vc-btn vc-btn-primary" onClick={() => window.location.reload()}>Tentar novamente</button>
        </div>}
      </BootScreen>
    );
  }

  if (paywallOpen || !canUseStudio) {
    return (
      <div
        className="vc-landing-shell"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 10000,
          overflowY: 'auto',
          overflowX: 'hidden',
          WebkitOverflowScrolling: 'touch',
          background: 'var(--bg-primary, #0e0c14)',
        }}
      >
        <style>{GLOBAL_STYLE}</style>
        <Suspense fallback={<BootScreen label="Abrindo sua conta…" />}>
          <Paywall
            isMobile={isMobile}
            initialEmail={paywallEmail || (accessFree ? access.email || '' : '')}
            loginHint={accessFree ? '' : loginHint}
            paymentUnconfirmed={billingUnconfirmed}
            freeAccount={accessFree}
            upgradeReason={accessFree ? loginHint : ''}
            upgradeFeature={accessFree ? upgradeFeature : ''}
            onContinueFree={accessFree ? continueOnFreePlan : undefined}
            onBack={accessFree ? undefined : reopenLanding}
            onManageBilling={!accessFree && access.email && !access.verificationUnavailable && ['active', 'inactive'].includes(access.status) ? openPortal : undefined}
            onLogin={accessFree ? undefined : () => { setLoginMode('login'); setLoginOpen(true); }}
            onRegister={accessFree ? undefined : () => { setLoginMode('register'); setLoginOpen(true); }}
          />
          <LoginModal
            open={loginOpen}
            initialMode={loginMode}
            onClose={() => setLoginOpen(false)}
            initialEmail={paywallEmail}
            hint={loginHint}
            onLoggedIn={completePasswordLogin}
          />
        </Suspense>
      </div>
    );
  }

  return (
    <ContentLabelLanguageContext.Provider value={contentLabelLang}>
    <div style={{
      width:'100%', height:'100dvh', background:'var(--bg-base)', color:'var(--text-primary)',
      display:'flex', flexDirection:'column', overflow:'hidden', fontFamily:'var(--font-ui)',
      ...(activeProductKind === 'apresentacao' ? {
        '--accent-primary': '#d7ff5a',
        '--accent-hover': '#c5ed45',
        '--accent-rgb': '215, 255, 90',
        '--accent-gradient-start': '#d7ff5a',
        '--accent-gradient-end': '#a8d43d',
        '--accent': '#d7ff5a',
        '--accent-focus': '#d7ff5a',
        '--accent-secondary': '#e8ff9b',
        '--accent-surface': 'rgba(215, 255, 90, 0.11)',
        '--accent-surface-strong': 'rgba(215, 255, 90, 0.18)',
        '--accent-glow': 'rgba(215, 255, 90, 0.28)',
        '--text-on-accent': '#090a0f',
      } : {}),
    }}>

      {creationSession ? (
        <CreateProjectFlow
          key={creationSession.id}
          initialProductKind={creationSession.productKind}
          initialName={creationSession.name}
          brandRoster={brandRoster}
          activeBrandId={activeBrandId}
          defaultBrand={DEFAULT_BRAND}
          visualPresets={visualPresets}
          hasOpenAI={hasOpenAI}
          hasAnthropic={hasAnyAI}
          imageQuota={access.imageQuota}
          useOwnImageKey={useOwnImageKey}
          onOpenKeys={openKeys}
          onCreate={createAndGenerateProject}
          resume={creationSession.resume || null}
          planReview={creationTargetRef.current?.id === activeDocId ? doc.presentationPlanReview || null : null}
          onPlanReviewChange={changePlanReviewDraft}
          onWritePlan={writeReviewedPlan}
          onCreateBlank={createBlankProject}
          freePlan={accessFree}
          onUpgrade={openUpgrade}
          onCancel={leaveCreation}
          onCancelGeneration={cancelGeneration}
          onOpenDraft={openCreationDraft}
          hasDraft={!!creationTargetRef.current && (projectHasCarouselContent(slides)
            || (creationValidatedDraftRef.current?.cancelled && creationValidatedDraftRef.current.projectId === activeDocId && creationPreviewSlides.length > 0))}
          progress={genProgress}
          previewSlides={creationPreviewSlides}
          previewPhase={creationPreviewPhase}
          generationPlan={creationPreviewPlan}
          previewCompletedCount={creationPreviewCompletedCount}
          previewTotalCount={creationPreviewTotalCount}
        />
      ) : shellView === 'home' ? (
        <AccountHomeShell
          library={library}
          activeDocId={activeDocId}
          activeEntryName={activeEntry?.name}
          brandCount={brandRoster.length}
          aiSettings={aiSettings}
          hasTextAI={hasAnyAI}
          hasImageAI={hasOpenAI}
          isMobile={isMobile}
          useOwnImageKey={useOwnImageKey}
          appMode={appMode}
          onStartCreation={() => createProjectByKind()}
          onGenerate={generateProjectByKind}
          onOpenLibrary={() => setLibraryOpen(true)}
          onOpenTemplates={() => setTemplatesOpen(true)}
          onOpenResearch={() => setResearchOpen(true)}
          onOpenHelp={() => setHelpOpen(true)}
          onOpenSettings={openKeys}
          onContinueEditor={() => setShellView('project')}
          onManageBilling={access.billingDisabled ? undefined : openPortal}
          onLogout={handleLogout}
          onSyncCloud={access.active ? handleSyncCloud : null}
          cloudSyncBusy={cloudSyncBusy || !accountLibraryReady}
          photoLoad={photoLoad}
          openingDocId={openingDocId}
          unsentProjects={unsentProjects}
          onOpenBrands={() => setBrandsOpen(true)}
          accessEmail={access.email}
          accessStatus={access}
          onUpgrade={accessFree ? openUpgrade : undefined}
          currentPeriodEnd={access.currentPeriodEnd}
          currentPeriodStart={access.currentPeriodStart}
          planTier={access.tier || null}
          onRefreshUsage={refreshImageUsage}
          onProfileSaved={(profile) => {
            if (!PROJECTS_V2) return;
            v2UserProfileRef.current = profile;
            setProfileRevision((value) => value + 1);
            if (!cloudSyncInFlightRef.current) void syncProjectLibrary('profile');
          }}
          cloudProfile={PROJECTS_V2 ? v2UserProfileRef.current : undefined}
          imageQuota={access.imageQuota}
          accountTab={accountTab}
          setAccountTab={setAccountTab}
          openDoc={openDoc}
          newDoc={createProjectByKind}
          renameDoc={renameDoc}
          duplicateDoc={duplicateDoc}
          deleteDoc={deleteDoc}
          setDocStatus={setDocStatus}
          exportDoc={exportDoc}
          askPrompt={askPrompt}
        />
      ) : (
      <>
      {/* ── HEADER ── No mobile, esconde quando drawer aberto (mais espaço
          pros cards). Reaparece quando user fecha o drawer (pull down). */}
      <header style={{
        borderBottom:'1px solid var(--border)', background:'var(--bg-sidebar)',
        flexShrink:0,
        overflow: 'hidden',
        /* Mobile collapse: slide up + colapsa altura quando drawerOpen */
        ...(isMobile && drawerOpen ? {
          maxHeight: 0,
          opacity: 0,
          paddingTop: 0,
          paddingBottom: 0,
          borderBottom: 'none',
          pointerEvents: 'none',
          transform: 'translateY(-12px)',
        } : {}),
        transition: 'max-height 0.32s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s cubic-bezier(0.22, 1, 0.36, 1), padding 0.32s, transform 0.32s, border-color 0.22s',
        ...(isMobile ? {
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'stretch',
          gap: 6,
          padding: `calc(6px + env(safe-area-inset-top, 0)) max(10px, env(safe-area-inset-left, 0px)) 6px max(10px, env(safe-area-inset-right, 0px))`,
          /* maxHeight grande pra não cortar quando aberto; collapse pra 0 quando drawer abre */
          maxHeight: drawerOpen ? 0 : 240,
        } : {
          display: 'grid',
          /* Direita = auto (largura de conteúdo). Com 1fr o grupo de
             ferramentas transbordava para a esquerda e sobrepunha o CTA
             "Gerar com IA" (28px a 1440px, 87px a 1100px). */
          gridTemplateColumns: 'minmax(0, 1fr) auto auto',
          alignItems: 'center',
          ...(landscapeCompact ? {
            padding: 'env(safe-area-inset-top, 0) max(12px, env(safe-area-inset-right, 0px)) 0 max(12px, env(safe-area-inset-left, 0px))',
            height: `calc(56px + env(safe-area-inset-top, 0))`,
            gap: 8,
          } : headerTight ? {
            /* 2 linhas: histórico + formato descem, em vez de sobrepor o CTA. */
            padding: 'env(safe-area-inset-top, 0) 14px 8px',
            rowGap: 8,
            columnGap: 12,
          } : {
            padding: 'env(safe-area-inset-top, 0) 14px 0',
            height: `calc(56px + env(safe-area-inset-top, 0))`,
            gap: 12,
          }),
        }),
      }}>
        {isMobile ? (
          <>
            {/* Celular (João, 19/11): o card manda. Duas linhas finas no topo:
                1) projetos · nome e gravação · Gerar · perfil
                2) modo / biblioteca / IA · formato */}
            <div style={{ display:'flex', alignItems:'center', gap:8, width:'100%', minHeight:44 }}>
              <button
                type="button"
                onClick={() => goAccount('projects')}
                title="Projetos"
                aria-label="Projetos"
                style={{
                  width: 44, height: 44, borderRadius: 9999,
                  border: '1px solid var(--border)', background: 'var(--bg-card)',
                  color: 'var(--text-muted)', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                }}
              >
                <Home size={16} />
              </button>
              <div style={{ minWidth:0, flex:1, display:'grid', gap:1 }}>
                <strong style={{ fontSize:14, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{activeEntry?.name || 'Novo projeto'}</strong>
                <div style={{ minWidth:0, overflow:'hidden' }}>{saveIndicator}</div>
              </div>
              {editorGenerateBtn}
              <button
                type="button"
                onClick={() => goAccount('profile')}
                title="Perfil"
                aria-label="Perfil"
                style={{
                  width: 44, height: 44, borderRadius: 9999,
                  border: '1px solid var(--border)', background: 'var(--bg-card)',
                  color: 'var(--text-muted)', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                }}
              >
                <User size={16} />
              </button>
            </div>
            <div style={{ display:'flex', alignItems:'center', gap:6, width:'100%', minHeight:40 }}>
              {editorHeaderActions}
              <EditorFormatSelector fmt={fmt} setFmt={setFmt} layout="mobile" compact />
            </div>
          </>
        ) : (
          <>
        {/* Esquerda — marca + Projetos */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, overflow: 'hidden' }}>
          <BrandLogo
            variant={headerVeryTight ? 'mark' : 'wordmark'}
            height={26}
            style={{ maxWidth: headerVeryTight ? 26 : 220 }}
          />
          <div style={{ minWidth: 0 }}>
            {activeEntry && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 3, flexWrap: 'nowrap', minWidth: 0 }}>
                <button
                  type="button"
                  onClick={async () => {
                    const current = activeEntry.name || 'Carrossel';
                    const next = await askPrompt({
                      title: 'Renomear projeto',
                      label: 'Nome',
                      defaultValue: current,
                      placeholder: 'Ex: Campanha de lançamento',
                      cta: 'Renomear',
                    });
                    if (next && next.trim() && next !== current) renameDoc(activeEntry.id, next.trim());
                  }}
                  style={{
                    fontSize: 11, color: 'var(--text-muted)', letterSpacing: '-0.011em',
                    background: 'none', border: 'none', cursor: 'pointer', padding: 0,
                    maxWidth: headerVeryTight ? 68 : (headerNarrow ? 96 : 160), minWidth: headerVeryTight ? 48 : 56, flexShrink: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                    textAlign: 'left',
                  }}
                  title="Clique para renomear"
                >
                  {activeEntry.name || 'Sem título'}
                </button>
                {!headerNarrow && !landscapeCompact && (
                  // O estado de gravação cede espaço primeiro; o nome do
                  // projeto não some quando o lado direito cresce.
                  <span style={{ minWidth: 0, flexShrink: 1, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{remoteProjectNotice ? <SavedIndicator savedAt={lastSavedAt} notice={remoteProjectNotice} onUpdate={() => { setRemoteProjectNotice(null); syncProjectLibrary('sync'); }} /> : saveIndicator}</span>
                )}
                <button
                  type="button"
                  onClick={salvarProjeto}
                  disabled={cloudSyncBusy || !accountLibraryReady}
                  aria-busy={cloudSyncBusy}
                  title="Salvar projeto agora (⌘S)"
                  aria-label="Salvar projeto agora"
                  style={{
                    width: headerVeryTight ? 30 : 'auto', height: headerVeryTight ? 30 : 24,
                    padding: headerVeryTight ? 0 : '0 10px', borderRadius: 9999,
                    border: '1px solid var(--border)', background: 'var(--bg-card)',
                    color: 'var(--text-primary)', fontSize: 11, fontWeight: 600,
                    fontFamily: 'var(--font-ui)', cursor: 'pointer',
                    display: 'inline-flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap', flexShrink: 0,
                  }}
                >
                  <Save size={11} aria-hidden/>
                  {!headerVeryTight && (cloudSyncBusy ? 'Salvando…' : 'Salvar')}
                </button>
              </div>
            )}
          </div>
          {!headerNarrow && !landscapeCompact && editorPillBtn(() => goAccount('projects'), 'Projetos', Home)}
        </div>

        {/* Centro — Gerar com IA */}
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          {editorGenerateBtn}
        </div>

        {/* Direita — ferramentas + Perfil (extremo direito) */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: landscapeCompact ? 6 : 8, minWidth: 0 }}>
          {landscapeCompact ? (
            <>
              <HistoryButtons onUndo={history.undo} onRedo={history.redo} canUndo={history.canUndo} canRedo={history.canRedo} />
              <EditorFormatSelector fmt={fmt} setFmt={setFmt} layout="mobile" touch />
            </>
          ) : (
            <>
              {!headerTight && historyFormatGroup}
              {editorHeaderActions}
            </>
          )}
          {shortLandscape && landscapeBarsToggle}
          {editorAccountNav}
        </div>

        {/* Linha 2 (desktop estreito) — histórico + formato */}
        {headerTight && (
          <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            {historyFormatGroup}
          </div>
        )}
          </>
        )}
      </header>

      {photoLoad?.projectId === activeDocId && (
        <div style={{ padding: '6px 16px', flexShrink: 0, background: 'var(--bg-sidebar)' }}>
          <CloudPhotoProgress progress={photoLoad} compact />
        </div>
      )}

      {!(isMobile && drawerOpen) && !landscapeCompact && <ProjectContextBanner
        styleKit={styleKit}
        projectName={activeEntry?.name}
        compact={isMobile}
      />}

      {/* ── BODY ── */}
      <div className="vc-editor-shell" style={{ flex:1, display:'flex', overflow:'hidden' }}>

        {/* Desktop sidebar — glass dark panel premium (Narrative OS) */}
        {!isMobile && !landscapeCompact && (
          <aside style={{
            width:272,
            borderRight:'1px solid var(--glass-border)',
            background:'linear-gradient(180deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.01) 100%), var(--bg-secondary)',
            backdropFilter:'blur(32px) saturate(180%)',
            WebkitBackdropFilter:'blur(32px) saturate(180%)',
            boxShadow:'inset -1px 0 0 rgba(255,255,255,0.04)',
            display:'flex', flexDirection:'column', overflow:'hidden', flexShrink:0,
          }}>
            <SidebarContent {...sidebarProps}/>
          </aside>
        )}

        {/* Mobile drawer com backdrop + swipe-to-dismiss
            (puxa o handle pra baixo > 80px ou velocidade > 0.4 → fecha) */}
        {isMobile && (
          <MobileDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)}
            renderPreview={empty ? null : ({ width, height }) => (
              <div data-vc-drawer-preview-card style={{ borderRadius:10, overflow:'hidden', boxShadow:'0 8px 24px rgba(0,0,0,0.35)' }}>
                <SlideCard
                  slide={displaySlides[activeIdx] || slide}
                  fmt={fmt}
                  brand={displayBrand}
                  num={activeIdx + 1}
                  total={slides.length}
                  scale={Math.min(width / f.w, height / f.h)}
                  creativePreset={creativePreset}
                  slideIndex={activeIdx}
                  showCanvasChrome={false}
                />
              </div>
            )}>
            <SidebarContent {...sidebarProps}/>
          </MobileDrawer>
        )}

        {/* ── CANVAS ── */}
        <main style={{ flex:1, display:'flex', flexDirection:'column', overflow:'hidden', background:'var(--bg-base)' }}>

          {/* ── THUMBNAIL STRIP ── Mobile: colapsa junto com header quando
              drawer aberto. Desktop: sempre visível. */}
          {!landscapeCompact && <div
            data-vc-tour="thumbnails"
            style={{
            background:'var(--bg-sidebar)', borderBottom:'1px solid var(--border)',
            padding: isMobile ? '8px 10px' : '10px 14px',
            flexShrink:0,
            overflow: 'hidden',
            ...(isMobile && drawerOpen ? {
              maxHeight: 0,
              opacity: 0,
              paddingTop: 0,
              paddingBottom: 0,
              borderBottom: 'none',
              pointerEvents: 'none',
              transform: 'translateY(-8px)',
            } : isMobile ? {
              maxHeight: 200,
            } : {}),
            transition: 'max-height 0.32s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s, padding 0.32s, transform 0.32s, border-color 0.22s',
          }}
          >
            <div style={{ display:'flex', alignItems:'center', gap:8 }}>
            <div
              ref={thumbnailStripRef}
              style={{ display:'flex', alignItems:'center', gap:6, overflowX:'auto', paddingBottom:2, scrollPaddingInline:8, flex:'1 1 auto', minWidth:0 }}
            >
              {displaySlides.map((s, i) => {
                const stripThumbFil = slideStoredPresentationCssFilter(s);
                return (
                <button
                  key={s.id}
                  ref={(el) => { thumbnailRefs.current[i] = el; }}
                  onClick={() => { setActiveIdx(i); setBoardJump((n) => n + 1); }}
                  draggable
                  onDragStart={e=>{
                    e.dataTransfer.setData('text/plain', String(i));
                    e.dataTransfer.effectAllowed = 'move';
                    e.currentTarget.style.opacity = '0.5';
                  }}
                  onDragEnd={e=>{ e.currentTarget.style.opacity = ''; setThumbDrop(null); }}
                  onDragOver={e=>{ e.preventDefault(); e.dataTransfer.dropEffect='move'; if (thumbDrop !== i) setThumbDrop(i); }}
                  onDragLeave={() => setThumbDrop((cur) => (cur === i ? null : cur))}
                  onDrop={e=>{
                    e.preventDefault();
                    setThumbDrop(null);
                    const from = parseInt(e.dataTransfer.getData('text/plain'), 10);
                    if (Number.isFinite(from)) reorderSlides(from, i);
                  }}
                  className={`slide-thumb ${i===activeIdx?'active':''}`}
                  style={{ background:'none', border:'none', padding:0, cursor:'grab', borderRadius:4, outline: thumbDrop === i ? '2px solid var(--accent)' : 'none', outlineOffset:2 }}
                  title="Clique para selecionar · arraste para reordenar"
                  aria-label={`${isPresentationProject ? 'Slide' : 'Card'} ${i+1} de ${slides.length}`}
                >
                  <CardThumbnail
                    slide={s}
                    brand={displayBrand}
                    index={i}
                    width={stripThumbWidth}
                    height={stripThumbHeight}
                    isPresentation={isPresentationProject}
                    imageFilter={stripThumbFil}
                  />
                </button>
                );
              })}
              <button onClick={() => addSlide()} aria-label={`Adicionar ${isPresentationProject ? 'slide à apresentação' : 'card ao carrossel'}`} style={{
                flexShrink:0, width:stripThumbWidth, height:stripThumbHeight, borderRadius:4,
                border:'1px dashed var(--border)', background:'transparent',
                color:'var(--text-muted)', cursor:'pointer', display:'flex',
                alignItems:'center', justifyContent:'center',
                transition:'all 0.15s',
              }}
              onMouseEnter={e=>{e.currentTarget.style.borderColor='var(--accent)';e.currentTarget.style.color='var(--accent)';}}
              onMouseLeave={e=>{e.currentTarget.style.borderColor='var(--border)';e.currentTarget.style.color='var(--text-muted)';}}
              ><Plus size={14}/></button>
            </div>
            {isMobile && mobileHistoryGroup}
            </div>
          </div>}

          {/* ── MAIN CANVAS AREA ── */}
          {!empty && isMobile && Math.round(canvasZoom * 100) !== 100 && (
            <div style={{ position:'relative', height:0, zIndex:5 }}>
              <button type="button" onClick={() => { changeZoom(1); setBoardJump(n => n + 1); }}
                aria-label="Ajustar card à tela"
                style={{ position:'absolute', right:10, top:8, minHeight:40, padding:'0 14px', borderRadius:9999,
                  border:'1px solid var(--border)', background:'var(--bg-card)', color:'var(--text-primary)',
                  fontSize:12, fontWeight:600, display:'inline-flex', alignItems:'center', gap:6, boxShadow:'0 4px 12px rgba(0,0,0,0.35)' }}>
                Ajustar · <output aria-label="Zoom da área de trabalho">{Math.round(canvasZoom * 100)}%</output>
              </button>
            </div>
          )}
          {!empty && !isMobile && <CanvasNavigator zoom={canvasZoom} onZoom={changeZoom} onFit={() => {
            const root = boardScrollRef.current;
            if (!root) return;
            changeZoom(Math.min(1, (root.clientWidth - (isMobile ? 56 : 96)) / (f.w * previewBaseScale), (root.clientHeight - (isMobile ? 108 : 110)) / (f.h * previewBaseScale)));
            setBoardJump(n => n + 1);
          }} index={activeIdx} count={slides.length} isPresentation={isPresentationProject} onNavigate={index => { setActiveIdx(index); setBoardJump(n => n + 1); }} />}
          <div style={{ flex: 1, minHeight: 0, position: 'relative', display: 'flex' }}>
          <div id="vc-cards-viewport" className="vc-cards-viewport" ref={boardScrollRef} style={{ flex:1, minWidth:0, overflow:'auto', overscrollBehavior:'contain', touchAction:'pan-x pan-y',
            // Painel aberto no celular: quem mostra o card é a miniatura acima
            // dele. O quadro some para os controles do card não vazarem por cima.
            ...(isMobile && drawerOpen ? { visibility:'hidden' } : {}) }}>
            {!setupOpen && generationPreviewContext?.projectId === activeDocId && ((generationRef.current && genProgress) || (['draft', 'writing', 'reviewing'].includes(creationPreviewPhase) && (creationPreviewSlides.length > 0 || creationPreviewPlan))) && <div className="vc-editor-generation-preview">
              <GenerationPreview active={!!generationRef.current && !!genProgress} startedAt={generationPreviewContext.startedAt} progress={genProgress} slides={creationPreviewSlides} phase={creationPreviewPhase} isPresentation={generationPreviewContext.isPresentation} plan={creationPreviewPlan} completedCount={creationPreviewCompletedCount} totalCount={creationPreviewTotalCount}/>
              {!genProgress && <button type="button" className="vc-btn vc-btn-ghost" onClick={() => { setCreationPreviewSlides([]); setGenerationPreviewContext(null); }}>Fechar prévia da geração</button>}
            </div>}
            <EditorialReviewNotice status={doc.editorialReviewStatus} issues={doc.editorialReviewIssues} isPresentation={isPresentationProject} onReviewed={() => history.set(current => ({ ...current, editorialReviewStatus:'reviewed_by_user', editorialReviewIssues:[] }))}
              materialNotice={doc.materialNotice || doc.presentationMaterialNotice || ''}
              onDismissMaterialNotice={() => history.set(current => ({ ...current, materialNotice: '', presentationMaterialNotice: '' }))}
              presentationQuality={doc.presentationQuality} slides={slides}
              onDismissMovedToNotes={() => history.set(current => ({ ...current, presentationQuality: { ...current.presentationQuality, movedToNotesReviewed: true } }))}
              imageAuditFindings={doc.imageAuditFindings} onRegenerateAuditImage={regenerateAuditImage}
              onRetryImage={slideId => { const index = slides.findIndex(slide => slide.id === slideId); if (index >= 0) void generateSlideImageAt(index); }}
              onDismissImageAudit={() => history.set(current => ({ ...current, imageAuditFindings: [] }))}/>
            {empty ? (
              // Empty state
              <div className="empty-grid" style={{
                minHeight:'100%',
                display:'flex',
                alignItems:'center',
                justifyContent:'center',
                padding: isMobile ? '20px 16px calc(108px + env(safe-area-inset-bottom, 0))' : 24,
                boxSizing: 'border-box',
              }}>
                <div style={{
                  textAlign:'center',
                  maxWidth: isMobile ? 'min(100%, 440px)' : 520,
                  width: '100%',
                  padding: '0 12px',
                  boxSizing: 'border-box',
                  animation:'fadeUp 0.3s var(--ease-smooth)',
                }}>
                  <div style={{
                    width: isMobile ? 64 : 72,
                    height: isMobile ? 64 : 72,
                    borderRadius: 18,
                    margin: '0 auto 24px',
                    overflow: 'hidden',
                    boxShadow: '0 0 28px rgba(91, 83, 232, 0.28)',
                  }}>
                    <BrandLogo variant="mark" height={isMobile ? 64 : 72} style={{ borderRadius: 18 }} />
                  </div>
                  <div style={{
                    fontSize: isMobile ? 26 : 36,
                    fontWeight:600,
                    fontFamily:'var(--font-display)',
                    color:'var(--text-primary)',
                    letterSpacing:'-0.022em',
                    marginBottom:12,
                    lineHeight:1.1,
                    padding: '0 4px',
                    wordBreak: 'break-word',
                  }}>
                    {appMode === 'criador' ? 'Descreva a ideia.' : <>Escolha como sua ideia<br/><span style={{ color:'var(--accent)' }}>vai avançar.</span></>}
                  </div>
                  {appMode === 'criador' ? (
                    <>
                    <textarea
                      data-vc-center-prompt=""
                      aria-label={activeProductKind === 'apresentacao' ? 'Pedido para gerar a apresentação' : 'Pedido para gerar o carrossel'}
                      value={quickPrompt}
                      onChange={(event) => setQuickPrompt(event.target.value)}
                      rows={4}
                      placeholder={activeProductKind === 'apresentacao'
                        ? 'O que a apresentação precisa explicar.'
                        : 'O que os cards precisam dizer.'}
                      style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        minHeight: 120,
                        margin: '0 0 16px',
                        padding: 16,
                        borderRadius: 16,
                        border: '1px solid var(--hairline)',
                        background: 'var(--bg-base)',
                        color: 'var(--text-primary)',
                        fontSize: 16,
                        lineHeight: 1.45,
                        fontFamily: 'var(--font-ui)',
                        resize: 'vertical',
                        textAlign: 'left',
                      }}
                    />
                    {quickPromptCardScript && (
                      <div role="status" style={{ margin:'-6px 0 16px', padding:'9px 11px', border:'1px solid var(--accent)', borderRadius:10, background:'var(--accent-surface)', color:'var(--text-secondary)', fontSize:11, lineHeight:1.45, textAlign:'left' }}>
                        Roteiro reconhecido: {quickPromptCardScript.count} cards. A ordem de cada bloco será mantida.
                      </div>
                    )}
                    </>
                  ) : (
                  <p style={{
                    fontSize:15,
                    color:'var(--text-secondary)',
                    marginBottom: isMobile ? 24 : 32,
                    lineHeight:1.45,
                    letterSpacing:'-0.011em',
                    fontWeight:400,
                    padding: '0 4px',
                    wordBreak: 'break-word',
                  }}>
                    Comunicação transforma uma ideia em sequência de cards.<br/>
                    Apresentação organiza contexto, argumento e evidência em slides.
                  </p>
                  )}
                  {appMode === 'criador' && <div style={{ marginBottom:16, textAlign:'left', display:'grid', gap:12 }}>
                    <GenerationScopePicker value={hasOpenAI ? (doc.quickGenerationScope || 'text') : 'text'} onChange={value => history.set(d => ({ ...d, quickGenerationScope:value }))} hasImages={hasOpenAI} disabled={!!genProgress} />
                    <label style={{ display:'flex', alignItems:'center', justifyContent:'space-between', fontSize:12 }}>Quantidade de páginas
                      <select className="vc-input" aria-label="Quantidade de páginas" value={quickPromptCardScript?.count ?? quickCardCount} disabled={!!quickPromptCardScript} onChange={event => setQuickCardCount(event.target.value)} style={{ width:130 }}>
                        <option value="auto">Pelo pedido</option>
                        {Array.from({length:24}, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                      </select>
                    </label>
                  </div>}
                  <div style={{ display:'flex', flexDirection:'column', gap:10, width: '100%' }}>
                    <button
                      type="button"
                      onClick={() => {
                        if (appMode === 'criador') {
                          if (activeProductKind === 'apresentacao') setCreativePreset('livre');
                          const cardScript = parseExplicitCardScript(quickPrompt)
                            || parseExplicitCardScript(material?.content);
                          const topic = String(quickPrompt || '').trim()
                            || (cardScript ? 'Siga exatamente o roteiro explícito por card do material de apoio.' : '');
                          if (!topic) {
                            document.querySelector('[data-vc-center-prompt]')?.focus?.();
                            return;
                          }
                          handleQuickGenerateFromNarrativa(topic, { productKind: 'carrossel', cardCount:cardScript?.count ?? quickCardCount, narrativeMode:doc.quickNarrativeMode || 'none' });
                          return;
                        }
                        generateProjectByKind('carrossel');
                      }}
                      aria-label={appMode === 'criador' ? 'Gerar o carrossel com o pedido do centro' : 'Gerar carrossel com IA'}
                      style={{
                      minHeight:56,
                      width: '100%',
                      boxSizing: 'border-box',
                      borderRadius:9999,
                      border:'none',
                      cursor:'pointer',
                      background:'var(--accent)',
                      color:'#fff',
                      fontSize:15,
                      fontWeight:400,
                      fontFamily:'var(--font-ui)',
                      letterSpacing:'-0.016em',
                      display:'flex',
                      alignItems:'center',
                      justifyContent:'center',
                      gap:10,
                      padding: '10px 18px',
                      overflow: 'hidden',
                      transition:'background-color 0.15s var(--ease-smooth), transform 0.1s var(--ease-smooth)',
                    }}>
                      <Sparkles size={16} style={{ flexShrink: 0 }}/>
                      <span style={{ display:'grid', gap:2, textAlign:'left', minWidth: 0 }}>
                        <strong style={{ fontSize:15, lineHeight:1.1 }}>Moont Comunica</strong>
                        <span style={{ fontSize:12, lineHeight:1.2, opacity:0.82, fontWeight:500 }}>Ideia → sequência de cards</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (appMode === 'criador') {
                          setCreativePreset(APRESENTACAO_PRESET_ID);
                          const topic = String(quickPrompt || '').trim();
                          if (!topic) {
                            document.querySelector('[data-vc-center-prompt]')?.focus?.();
                            return;
                          }
                          handleQuickGenerateFromNarrativa(topic, { productKind: 'apresentacao', cardCount:quickCardCount });
                          return;
                        }
                        generateProjectByKind('apresentacao');
                      }}
                      aria-label="Gerar apresentação com IA"
                      style={{
                        minHeight:56,
                        width: '100%',
                        boxSizing: 'border-box',
                        borderRadius:9999,
                        border:'1px solid var(--border)',
                        cursor:'pointer',
                        background:'var(--bg-elevated)',
                        color:'var(--text-primary)',
                        fontSize:15,
                        fontWeight:600,
                        fontFamily:'var(--font-ui)',
                        letterSpacing:'-0.016em',
                        display:'flex',
                        alignItems:'center',
                        justifyContent:'center',
                        gap:10,
                        padding: '10px 18px',
                        overflow: 'hidden',
                        transition:'border-color 0.15s var(--ease-smooth), transform 0.1s var(--ease-smooth)',
                      }}
                      onMouseDown={(e) => { e.currentTarget.style.transform = 'scale(0.95)'; }}
                      onMouseUp={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
                    >
                      <Layers size={16} style={{ flexShrink: 0 }}/>
                      <span style={{ display:'grid', gap:2, textAlign:'left', minWidth: 0 }}>
                        <strong style={{ fontSize:15, lineHeight:1.1 }}>Moont Apresenta</strong>
                        <span style={{ fontSize:11, lineHeight:1.2, color:'var(--text-muted)', fontWeight:500 }}>Contexto → argumento → evidência</span>
                      </span>
                    </button>
                    <div style={{
                      display:'grid',
                      gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
                      gap:8,
                    }}>
                      <button onClick={()=>setTemplatesOpen(true)} aria-label="Abrir templates" style={{
                        minHeight: isMobile ? 44 : 42,
                        borderRadius:10,
                        cursor:'pointer',
                        background:'var(--bg-elevated)',
                        border:'1px solid var(--border)',
                        color:'var(--text-secondary)',
                        fontSize:13,
                        fontWeight:600,
                        fontFamily:'var(--font-ui)',
                        display:'flex',
                        alignItems:'center',
                        justifyContent:'center',
                        gap:6,
                        transition:'all 0.12s',
                      }}
                      onMouseEnter={e=>{e.currentTarget.style.color='var(--text-primary)';e.currentTarget.style.borderColor='var(--accent)';}}
                      onMouseLeave={e=>{e.currentTarget.style.color='var(--text-secondary)';e.currentTarget.style.borderColor='var(--border)';}}
                      >
                        <Layout size={12}/>Templates
                      </button>
                      <button onClick={()=>setResearchOpen(true)} aria-label="Pesquisar nicho" style={{
                        minHeight: isMobile ? 44 : 42,
                        borderRadius:10,
                        cursor:'pointer',
                        background:'var(--bg-elevated)',
                        border:'1px solid var(--border)',
                        color:'var(--text-secondary)',
                        fontSize:13,
                        fontWeight:600,
                        fontFamily:'var(--font-ui)',
                        display:'flex',
                        alignItems:'center',
                        justifyContent:'center',
                        gap:6,
                        transition:'all 0.12s',
                      }}
                      onMouseEnter={e=>{e.currentTarget.style.color='var(--text-primary)';e.currentTarget.style.borderColor='var(--accent)';}}
                      onMouseLeave={e=>{e.currentTarget.style.color='var(--text-secondary)';e.currentTarget.style.borderColor='var(--border)';}}
                      >
                        <Search size={12}/>Pesquisar
                      </button>
                    </div>
                    <div style={{
                      marginTop:6, fontSize:10, color:'var(--text-muted)', fontFamily:'var(--font-mono)',
                      display:'flex', justifyContent:'center', alignItems:'center', gap:6, letterSpacing:'0.04em',
                    }}>
                      <span className="kbd">?</span> para ver atalhos
                    </div>
                  </div>
                </div>
              </div>
            ) : isMobile ? (
              // Mobile: single slide with floating arrows + swipe — com modo canvas, reduzimos conflito com o swipe lateral
              <div
                style={{
                  display:'flex', flexDirection:'column', alignItems:'center',
                  padding:`${MOBILE_BOARD_TOP}px ${MOBILE_BOARD_SIDE}px calc(${mobileBoardBottom}px + env(safe-area-inset-bottom, 0)) ${MOBILE_BOARD_SIDE}px`,
                  minWidth: Math.max(vw, f.w * previewScale + MOBILE_BOARD_SIDE * 2), boxSizing: 'border-box',
                  minHeight:'100%', position:'relative',
                }}
                onTouchStart={e => {
                  if (canvasEditMode || canvasZoom > 1 || e.touches.length > 1) return;
                  e.currentTarget.dataset.tx = String(e.touches[0].clientX);
                }}
                onTouchEnd={e => {
                  if (canvasEditMode || canvasZoom > 1 || boardScrollRef.current?.dataset.pinching || e.touches.length) return;
                  const start = parseFloat(e.currentTarget.dataset.tx || '0');
                  const dx = e.changedTouches[0].clientX - start;
                  if (Math.abs(dx) > 50) {
                    if (dx < 0) setActiveIdx(Math.min(slides.length-1, activeIdx+1));
                    else setActiveIdx(Math.max(0, activeIdx-1));
                  }
                }}
              >
                <div data-canvas-card data-canvas-active="true"
                  style={{
                    animation:'fadeUp 0.2s var(--ease-smooth)',
                    position:'relative',
                    ...(canvasEditMode ? { touchAction: 'none' } : {}),
                  }}
                >
                  <SlideCard
                    slide={displaySlides[activeIdx] || slide}
                    fmt={fmt}
                    brand={displayBrand}
                    num={activeIdx+1}
                    total={slides.length}
                    scale={previewScale}
                    creativePreset={creativePreset}
                    slideIndex={activeIdx}
                    showCanvasChrome={canvasEditMode && !!((displaySlides[activeIdx] || slide).canvas?.enabled && (displaySlides[activeIdx] || slide).canvas?.zones)}
                    onCanvasZonePatch={patchCanvasZonesAt}
                    onPhotoZoneRequest={openPhotoZoneImport}
                    onPhotoZoneNativeFile={handlePhotoZoneNativeFile}
                    generateImageBusy={!!slideImgGenBusy[slide.id]}
                    enableZoneSwapDrag={canvasEditMode}
                    movableElements={!canvasEditMode}
                    onElementOffsetChange={patchElementOffsetAt}
                    onTextBlockWidthChange={patchTextBlockWidthAt}
                    showTextResize
                    onInlineTextChange={(field, text) => patchInlineTextAt(activeIdx, field, text)}
                    onCreateText={(position) => createTextAreaAt(activeIdx, position)}
                    autoEditOverlayId={editingTextArea?.slideId === slide.id ? editingTextArea.overlayId : null}
                    onOverlayEditEnd={finishTextAreaEdit}
                    // No celular, tocar na foto só seleciona: o painel aberto encolhia o
                    // card e não dava para mover, redimensionar nem recortar com o dedo.
                    // Texto: o primeiro toque seleciona e mostra a roda de tamanho;
                    // tocar de novo no mesmo texto abre o painel para editar.
                    onElementSelect={(key) => {
                      const again = selectedCardElement?.slideId === slide.id && selectedCardElement.key === key;
                      const wheel = !!textSizeTarget(panelSlide, key);
                      openCardElement(slide.id, key, { navigate: !(isMobile && (key === 'photo' || (wheel && !again))) });
                    }}
                    selectedElement={selectedCardElement?.slideId === slide.id ? selectedCardElement.key : null}
                    onPhotoFrameChange={patchPhotoFrameAt}
                  />
                  {mobileTextWheel && mobileArrowsBeside ? (
                    <FontSizeWheel
                      {...mobileTextWheel}
                      orientation="vertical"
                      length={Math.round(Math.min(280, Math.max(200, f.h * previewScale / 2 - 30)))}
                      onChange={setMobileTextSize}
                      onClose={closeMobileTextWheel}
                      style={{ position:'absolute', left:-(MOBILE_ARROW_SIZE + 6), top:`calc(50% + ${MOBILE_ARROW_SIZE / 2 + 10}px)` }}
                    />
                  ) : null}
                  {showPreviewAlignGrid ? (
                    <div
                      aria-hidden
                      style={{
                        position:'absolute',
                        inset:0,
                        zIndex:6,
                        pointerEvents:'none',
                        borderRadius:10,
                        backgroundImage: 'linear-gradient(rgba(99,102,241,0.14) 1px, transparent 1px), linear-gradient(90deg, rgba(99,102,241,0.14) 1px, transparent 1px)',
                        backgroundSize: '10% 10%',
                      }}
                    />
                  ) : null}

                  {/* Onboarding hint — só aparece quando slide ainda tem texto-placeholder */}
                  {slide.title === 'Seu título aqui' && slides.length === 1 ? (
                    <div
                      aria-hidden
                      style={{
                        position:'absolute', inset:0, zIndex:10, pointerEvents:'none',
                        display:'flex', alignItems:'flex-start', justifyContent:'center',
                        padding: `${f.h * previewScale * 0.05}px`,
                      }}
                    >
                      <div style={{
                        background:'rgba(20,20,22,0.92)', color:'#fff',
                        padding:'10px 14px', borderRadius:10,
                        fontSize:11, fontFamily:'var(--font-ui)', letterSpacing:'-0.011em',
                        lineHeight:1.5, maxWidth:'88%',
                        backdropFilter:'blur(8px)', WebkitBackdropFilter:'blur(8px)',
                        boxShadow:'0 8px 24px rgba(0,0,0,0.32)',
                        animation:'fadeUp 0.4s var(--ease-smooth)',
                      }}>
                        <div style={{ fontWeight:600, marginBottom:4, display:'flex', alignItems:'center', gap:6 }}>
                          <Sparkles size={12} style={{ color:'var(--accent)' }}/>
                          {appMode === 'criador' ? 'Comece pelo pedido' : 'Comece em 3 caminhos'}
                        </div>
                        <div style={{ opacity:0.85, fontSize:10, lineHeight:1.6 }}>
                          {appMode === 'criador' ? (
                            <>→ Escreva o pedido em <strong style={{ color:'#fff' }}>Criar rápido</strong><br/>
                            → Toque em <strong style={{ color:'#fff' }}>{activeProductKind === 'apresentacao' ? 'Gerar apresentação' : 'Moont Comunica'}</strong><br/>
                            → Revise e baixe {activeProductKind === 'apresentacao' ? 'o PDF' : 'os PNGs'}</>
                          ) : activeProductKind === 'apresentacao' ? (
                            <>→ Clique em <strong style={{ color:'#fff' }}>Gerar com IA</strong> no canto<br/>
                            → Escolha a <strong style={{ color:'#fff' }}>estrutura da apresentação</strong><br/>
                            → Ou edite o slide aqui mesmo</>
                          ) : (
                            <>→ Clique em <strong style={{ color:'#fff' }}>Gerar com IA</strong> no canto<br/>
                            → Escolha um <strong style={{ color:'#fff' }}>Template pronto</strong><br/>
                            → Ou edite o card aqui mesmo</>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {/* Setas fora do card (João, 28/11: por cima da foto sumiam).
                      Com folga dos lados (Stories), ficam ao lado do card; sem
                      folga (4:5, 1:1, 16:9), vão para a linha de ações abaixo. */}
                  {mobileArrowsBeside && activeIdx > 0 && renderMobileSlideArrow('prev', { position:'absolute', left:-(MOBILE_ARROW_SIZE + 6), top:'50%', transform:'translateY(-50%)' })}
                  {mobileArrowsBeside && activeIdx < slides.length-1 && renderMobileSlideArrow('next', { position:'absolute', right:-(MOBILE_ARROW_SIZE + 6), top:'50%', transform:'translateY(-50%)' })}
                </div>

                {/* Ações rápidas do card atual — pill flutuante com tela cheia,
                    baixar, grade. Acima dos dots pra ficar visível mesmo quando
                    o drawer está aberto (área do card é metade superior). */}
                {/* Sem margem ao lado do card, a roda fica deitada numa linha
                    própria; a barra de ações continua visível embaixo. */}
                {mobileTextWheel && !mobileArrowsBeside ? (
                  <div style={{ display:'flex', justifyContent:'center', marginTop:8 }}>
                    <FontSizeWheel
                      {...mobileTextWheel}
                      orientation="horizontal"
                      length={Math.round(Math.min(320, vw - 2 * MOBILE_BOARD_SIDE - 16))}
                      onChange={setMobileTextSize}
                      onClose={closeMobileTextWheel}
                    />
                  </div>
                ) : null}
                {/* Navegação e zoom (10/12/2026): setas e contador juntos logo
                    abaixo do card; o zoom fica ao lado, fora da arte, e mexe
                    no mesmo zoom da pinça. Com folga ao lado do card (Stories)
                    as setas continuam lá e aqui fica só o contador. */}
                <div data-vc-mobile-card-nav style={{ display:'flex', justifyContent:'center', alignItems:'center', gap:12, marginTop:8, minHeight:44 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                    {!mobileArrowsBeside && (activeIdx > 0 ? renderMobileSlideArrow('prev') : <span aria-hidden style={{ width:MOBILE_ARROW_SIZE, flexShrink:0 }}/>)}
                    <span
                      data-vc-mobile-counter
                      aria-label={`${isPresentationProject ? 'Slide' : 'Card'} ${activeIdx + 1} de ${slides.length}`}
                      style={{ minWidth:58, textAlign:'center', fontSize:14, fontWeight:600, color:'var(--text-primary)', fontFamily:'var(--font-mono)', letterSpacing:'0.02em' }}
                    >
                      {String(activeIdx+1).padStart(2,'0')} / {String(slides.length).padStart(2,'0')}
                    </span>
                    {!mobileArrowsBeside && (activeIdx < slides.length-1 ? renderMobileSlideArrow('next') : <span aria-hidden style={{ width:MOBILE_ARROW_SIZE, flexShrink:0 }}/>)}
                  </div>
                  <div
                    role="group"
                    aria-label="Zoom do card"
                    style={{
                      display:'inline-flex', alignItems:'center', gap:2, padding:2, borderRadius:9999,
                      background:'var(--bg-card)', border:'1px solid var(--border)',
                    }}
                  >
                    <button
                      type="button"
                      aria-label="Diminuir zoom do card"
                      disabled={canvasZoom <= 0.25}
                      onClick={() => changeZoom(Math.round((canvasZoom - 0.1) * 10) / 10)}
                      style={{ width:40, height:40, borderRadius:9999, border:'none', background:'transparent', color:'var(--text-primary)', cursor:'pointer', display:'inline-flex', alignItems:'center', justifyContent:'center', opacity: canvasZoom <= 0.25 ? 0.35 : 1 }}
                    ><Minus size={16}/></button>
                    <span aria-hidden style={{ minWidth:44, textAlign:'center', fontSize:12, fontWeight:600, color:'var(--text-secondary)', fontVariantNumeric:'tabular-nums' }}>{Math.round(canvasZoom * 100)}%</span>
                    <button
                      type="button"
                      aria-label="Aumentar zoom do card"
                      disabled={canvasZoom >= 3}
                      onClick={() => changeZoom(Math.round((canvasZoom + 0.1) * 10) / 10)}
                      style={{ width:40, height:40, borderRadius:9999, border:'none', background:'transparent', color:'var(--text-primary)', cursor:'pointer', display:'inline-flex', alignItems:'center', justifyContent:'center', opacity: canvasZoom >= 3 ? 0.35 : 1 }}
                    ><Plus size={16}/></button>
                  </div>
                </div>

                {/* Dots */}
                <div style={{ display:'flex', justifyContent:'center', gap:5, marginTop:10 }}>
                  {slides.map((_, i) => (
                    <button
                      key={i}
                      onClick={()=>setActiveIdx(i)}
                      aria-label={`Ir para slide ${i+1}`}
                      style={{
                        width: i===activeIdx ? 18 : 6, height:6, borderRadius:99,
                        background: i===activeIdx ? 'var(--accent)' : 'var(--border)',
                        border:'none', cursor:'pointer', padding:0,
                        transition:'width 0.18s var(--ease-smooth), background 0.18s',
                      }}
                    />
                  ))}
                </div>

                {/* Ferramentas do card: as seis ações de sempre, agora com rótulo
                    curto (função confirmada no código). */}
                {(() => {
                  const hasNote = !!String(isPresentationProject ? slide?.caption || '' : caption).trim();
                  const deleteBlocked = slides.length <= 1 && selectedCardElement?.slideId !== slide.id;
                  const toolStyle = (on = false, color = null) => ({
                    flex:'1 1 0', minWidth:0, minHeight:52, padding:'6px 2px', borderRadius:12, cursor:'pointer',
                    background: on ? 'var(--accent-surface)' : 'transparent', border:'none',
                    color: color || (on ? 'var(--accent)' : 'var(--text-secondary)'),
                    display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:4,
                    fontFamily:'var(--font-ui)', fontSize:11, fontWeight:600, letterSpacing:'-0.011em',
                    transition:'background 0.12s, color 0.12s',
                  });
                  const toolLabel = (text) => <span style={{ lineHeight:1.1, whiteSpace:'nowrap' }}>{text}</span>;
                  return (
                    <div
                      data-vc-mobile-card-tools
                      style={{
                        display:'flex', alignItems:'stretch', gap:2, marginTop:12,
                        alignSelf:'stretch', width:'100%', boxSizing:'border-box',
                        padding:4, borderRadius:16,
                        background:'var(--bg-card)', border:'1px solid var(--border)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setFullscreenOpen(true)}
                        title="Visualizar em tela cheia"
                        aria-label={`Visualizar card ${activeIdx+1} em tela cheia`}
                        style={toolStyle()}
                      >
                        <Maximize2 size={17}/>{toolLabel('Ampliar')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setCaptionEditorIdx(activeIdx)}
                        title={isPresentationProject ? "Notas deste slide" : "Legenda da publicação"}
                        aria-label={isPresentationProject ? `Notas do slide ${activeIdx + 1}` : `Legenda do card ${activeIdx + 1}`}
                        style={toolStyle(hasNote)}
                      >
                        <AlignLeft size={17}/>{toolLabel(isPresentationProject ? 'Notas' : 'Legenda')}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCardTarget(activeIdx)}
                        disabled={deleteBlocked}
                        title={selectedCardElement?.slideId === slide.id ? 'Excluir elemento selecionado' : (slides.length <= 1 ? 'O projeto precisa manter pelo menos um card' : `Excluir card ${activeIdx + 1}`)}
                        aria-label={selectedCardElement?.slideId === slide.id ? 'Excluir elemento selecionado' : `Excluir card ${activeIdx + 1}`}
                        style={{ ...toolStyle(false, '#f87171'), cursor: deleteBlocked ? 'not-allowed' : 'pointer', opacity: deleteBlocked ? 0.35 : 1 }}
                      >
                        <Trash2 size={17}/>{toolLabel('Excluir')}
                      </button>
                      <button
                        type="button"
                        onClick={() => exportSlide(activeIdx)}
                        disabled={exporting}
                        title={`Baixar card ${activeIdx+1} em PNG`}
                        aria-label={`Baixar card ${activeIdx+1}`}
                        style={{ ...toolStyle(), cursor: exporting ? 'not-allowed' : 'pointer', opacity: exporting ? 0.5 : 1 }}
                      >
                        {exporting ? <Loader2 size={17} style={{animation:'spin 0.8s linear infinite'}}/> : <Download size={17}/>}{toolLabel('Baixar')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowPreviewAlignGrid(g => !g)}
                        title={showPreviewAlignGrid ? 'Esconder grade de alinhamento' : 'Mostrar grade de alinhamento'}
                        aria-label={showPreviewAlignGrid ? 'Esconder grade' : 'Mostrar grade'}
                        aria-pressed={showPreviewAlignGrid}
                        style={toolStyle(showPreviewAlignGrid)}
                      >
                        <LayoutGrid size={17}/>{toolLabel('Grade')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setThumbQaMode((v) => !v)}
                        title={thumbQaMode ? 'Sair da prévia no tamanho do celular' : 'Ver no tamanho do celular'}
                        aria-label="Prévia no tamanho do celular"
                        aria-pressed={thumbQaMode}
                        style={toolStyle(thumbQaMode)}
                      >
                        <span aria-hidden style={{ fontSize:13, fontWeight:700, fontFamily:'var(--font-mono)', lineHeight:'17px' }}>Aa</span>{toolLabel('Celular')}
                      </button>
                    </div>
                  );
                })()}

                {imageGenerationAvailability.reason === 'plan_without_images' && (
                  <p role="status" style={{ margin: '12px 0 0', fontSize: 14, lineHeight: 1.45, color: 'var(--text-primary)', textAlign: 'center' }}>
                    Seu plano não inclui imagens. Os cards saem com um padrão visual de texto. Faça upgrade ou use sua chave em Configurar IA.
                  </p>
                )}
                <PerSlideImageRefBlock
                  collapsible
                  key={`img-ref-m-${slide.id}`}
                  slide={slide}
                  width={Math.min(vw - 48, f.w * previewScale)}
                  onChangeExtra={(v) => updateSlide({ imgExtraPrompt: v })}
                  onRemoveRef={(key) => removeSlideReference(activeIdx, key)}
                  onRenameRef={(key, value) => renameSlideReference(activeIdx, key, value)}
                  onPickRef={() => openRefImagePicker(activeIdx)}
                  onReuploadRef={(key) => openRefImagePicker(activeIdx, key)}
                  onGenerateImage={() => generateSlideImageAt(activeIdx)}
                  generateImageBusy={!!slideImgGenBusy[slide.id]}
                  itemLabel={isPresentationProject ? 'slide' : 'card'}
                  generationState={slideImageGenerationState(slide, imageGenerationAvailability, styleKit)}
                />
              </div>
            ) : (
              // Desktop: all slides row
              <div style={{ padding: shortLandscape ? `${LANDSCAPE_BOARD_PAD_Y}px 24px` : '28px 48px', display:'flex', gap:20, alignItems:'flex-start', minHeight:'100%', flexWrap:'wrap' }}>
                {imageGenerationAvailability.reason === 'plan_without_images' && (
                  <p role="status" style={{ flex: '1 0 100%', margin: 0, fontSize: 14, lineHeight: 1.45, color: 'var(--text-primary)' }}>
                    Seu plano não inclui imagens. Os cards saem com um padrão visual de texto. Faça upgrade ou use sua chave em Configurar IA.
                  </p>
                )}
                {displaySlides.map((s,i)=>(
                  <div
                    key={s.id}
                    ref={(el) => { boardCardRefs.current[i] = el; }}
                    data-canvas-card
                    data-canvas-active={i === activeIdx ? 'true' : undefined}
                    style={{ position:'relative', flexShrink:0, animation:`fadeUp 0.2s ${i*0.04}s both var(--ease-smooth)` }}
                    onDragOver={(e) => {
                      if (!canvasEditMode) return;
                      if (Array.from(e.dataTransfer.types || []).includes(VC_ZONE_DRAG_MIME)) {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                      }
                    }}
                    onDrop={(e) => {
                      if (!canvasEditMode) return;
                      e.preventDefault();
                      const raw = e.dataTransfer.getData(VC_ZONE_DRAG_MIME);
                      if (raw) swapCanvasZoneContent(i, raw);
                    }}
                  >
                    {['before', 'after'].map((side) => (
                      <button
                        key={side}
                        type="button"
                        className={`vc-insert-page vc-insert-page--${side}`}
                        onClick={(e) => { e.stopPropagation(); addSlide(side === 'before' ? i : i + 1); }}
                        title={`Novo ${isPresentationProject ? 'slide' : 'card'} ${side === 'before' ? 'antes' : 'depois'} deste`}
                        aria-label={`Novo ${isPresentationProject ? 'slide' : 'card'} ${side === 'before' ? 'antes' : 'depois'} do ${isPresentationProject ? 'slide' : 'card'} ${i + 1}`}
                      ><Plus size={13}/></button>
                    ))}
                    <div
                      onClick={()=>setActiveIdx(i)}
                      style={{
                        position:'relative',
                        // Celular deitado: Stories fica mais estreito que a
                        // fila de ações; o contorno acompanha o card.
                        ...(shortLandscape ? { width:'fit-content' } : {}),
                        cursor:'pointer', borderRadius:10, overflow:'hidden',
                        transition:'all 0.15s var(--ease-smooth)',
                        boxShadow: i===activeIdx
                          ? '0 0 0 2px var(--accent-focus)'
                          : 'none',
                      }}
                    >
                      <SlideCard
                        slide={s}
                        fmt={fmt}
                        brand={displayBrand}
                        num={i+1}
                        total={slides.length}
                        scale={previewScale}
                        creativePreset={creativePreset}
                        slideIndex={i}
                        showCanvasChrome={
                          canvasEditMode && !!(s.canvas?.enabled && s.canvas?.zones) && i === activeIdx
                        }
                        onCanvasZonePatch={patchCanvasZonesAt}
                        onPhotoZoneRequest={openPhotoZoneImport}
                        onPhotoZoneNativeFile={handlePhotoZoneNativeFile}
                        generateImageBusy={!!slideImgGenBusy[s.id]}
                        enableZoneSwapDrag={canvasEditMode}
                        movableElements={!canvasEditMode}
                        onElementOffsetChange={patchElementOffsetAt}
                        onTextBlockWidthChange={patchTextBlockWidthAt}
                        showTextResize={i === activeIdx}
                        onInlineTextChange={(field, text) => patchInlineTextAt(i, field, text)}
                        onCreateText={(position) => createTextAreaAt(i, position)}
                        autoEditOverlayId={editingTextArea?.slideId === s.id ? editingTextArea.overlayId : null}
                        onOverlayEditEnd={finishTextAreaEdit}
                        onElementSelect={(key) => openCardElement(s.id, key, { navigate: !(isMobile && key === 'photo') })}
                        selectedElement={selectedCardElement?.slideId === s.id ? selectedCardElement.key : null}
                        onPhotoFrameChange={patchPhotoFrameAt}
                      />
                      {showPreviewAlignGrid ? (
                        <div
                          aria-hidden
                          style={{
                            position:'absolute',
                            inset:0,
                            zIndex:40,
                            pointerEvents:'none',
                            borderRadius:10,
                            backgroundImage: 'linear-gradient(rgba(99,102,241,0.14) 1px, transparent 1px), linear-gradient(90deg, rgba(99,102,241,0.14) 1px, transparent 1px)',
                            backgroundSize: '10% 10%',
                          }}
                        />
                      ) : null}
                    </div>
                    <div style={{ marginTop:8, display:'flex', alignItems:'center', justifyContent:'space-between', padding:'0 2px', gap:6 }}>
                      <span style={{ fontSize:10, color:'var(--text-muted)', fontFamily:'var(--font-mono)', letterSpacing:'0.06em', flexShrink:0 }}>
                        {String(i+1).padStart(2,'0')}
                      </span>
                      <div style={{ display:'flex', alignItems:'center', gap:2 }}>
                        <button
                          onClick={(e)=>{ e.stopPropagation(); setActiveIdx(i); setFullscreenOpen(true); }}
                          title="Visualizar em tela cheia"
                          aria-label={`Visualizar card ${i+1} em tela cheia`}
                          style={{
                            background:'none', border:'none', color:'var(--text-muted)',
                            cursor:'pointer', padding:6, borderRadius:6, transition:'color 0.12s, background 0.12s',
                            display:'inline-flex', alignItems:'center', justifyContent:'center',
                            minWidth:32, minHeight:32,
                          }}
                          onMouseEnter={e=>e.currentTarget.style.color='var(--text-primary)'}
                          onMouseLeave={e=>e.currentTarget.style.color='var(--text-muted)'}
                        ><Maximize2 size={11}/></button>
                        <button
                          onClick={(e)=>{ e.stopPropagation(); setActiveIdx(i); setCaptionEditorIdx(i); }}
                          title={isPresentationProject ? "Notas deste slide" : "Legenda da publicação"}
                          aria-label={isPresentationProject ? `Notas do slide ${i+1}` : `Legenda do card ${i+1}`}
                          style={{
                            background: String(isPresentationProject ? s.caption || '' : caption).trim() ? 'var(--accent-surface)' : 'none',
                            border:'none',
                            color: String(isPresentationProject ? s.caption || '' : caption).trim() ? 'var(--accent)' : 'var(--text-muted)',
                            cursor:'pointer', padding:6, borderRadius:6, transition:'color 0.12s, background 0.12s',
                            display:'inline-flex', alignItems:'center', justifyContent:'center',
                            minWidth:32, minHeight:32,
                          }}
                          onMouseEnter={e=>e.currentTarget.style.color='var(--text-primary)'}
                          onMouseLeave={e=>{
                            const has = String(isPresentationProject ? s.caption || '' : caption).trim();
                            e.currentTarget.style.color = has ? 'var(--accent)' : 'var(--text-muted)';
                          }}
                        ><AlignLeft size={11}/></button>
                        <button
                          onClick={(e)=>{ e.stopPropagation(); setActiveIdx(i); deleteCardTarget(i); }}
                          disabled={slides.length <= 1 && selectedCardElement?.slideId !== s.id}
                          title={selectedCardElement?.slideId === s.id ? 'Excluir elemento selecionado' : (slides.length <= 1 ? 'O projeto precisa manter pelo menos um card' : `Excluir card ${i+1}`)}
                          aria-label={selectedCardElement?.slideId === s.id ? 'Excluir elemento selecionado' : `Excluir card ${i+1}`}
                          style={{
                            background:'none', border:'none', color:'#f87171',
                            cursor: slides.length <= 1 && selectedCardElement?.slideId !== s.id ? 'not-allowed' : 'pointer', padding:6, borderRadius:6,
                            display:'inline-flex', alignItems:'center', justifyContent:'center',
                            minWidth:32, minHeight:32, opacity: slides.length <= 1 && selectedCardElement?.slideId !== s.id ? 0.35 : 1,
                          }}
                        ><Trash2 size={11}/></button>
                        <button
                          onClick={(e)=>{ e.stopPropagation(); setShowPreviewAlignGrid(g => !g); }}
                          title={showPreviewAlignGrid ? 'Esconder grade de alinhamento' : 'Mostrar grade de alinhamento em todos os cards'}
                          aria-label={showPreviewAlignGrid ? 'Esconder grade' : 'Mostrar grade'}
                          aria-pressed={showPreviewAlignGrid}
                          style={{
                            background: showPreviewAlignGrid ? 'var(--success-surface)' : 'none',
                            border: showPreviewAlignGrid ? '1px solid var(--accent)' : '1px solid transparent',
                            color: showPreviewAlignGrid ? 'var(--accent)' : 'var(--text-muted)',
                            cursor:'pointer', padding:4, borderRadius:4, transition:'all 0.12s',
                            display:'inline-flex', alignItems:'center', justifyContent:'center',
                            minWidth:24, minHeight:24,
                          }}
                          onMouseEnter={e=>{ if(!showPreviewAlignGrid) e.currentTarget.style.color='var(--text-primary)'; }}
                          onMouseLeave={e=>{ if(!showPreviewAlignGrid) e.currentTarget.style.color='var(--text-muted)'; }}
                        ><LayoutGrid size={11}/></button>
                        {s.bgImage ? (
                          <button
                            onClick={(e)=>{ e.stopPropagation(); setActiveIdx(i); setPhotoPositionOpen(true); }}
                            title="Editar / reposicionar foto"
                            aria-label={`Editar foto do card ${i+1}`}
                            style={{
                              background:'none', border:'none', color:'var(--text-muted)',
                              cursor:'pointer', padding:4, borderRadius:4, transition:'color 0.12s',
                              display:'inline-flex', alignItems:'center', justifyContent:'center',
                              minWidth:24, minHeight:24,
                            }}
                            onMouseEnter={e=>e.currentTarget.style.color='var(--text-primary)'}
                            onMouseLeave={e=>e.currentTarget.style.color='var(--text-muted)'}
                          ><Crop size={11}/></button>
                        ) : null}
                        <button
                          onClick={(e)=>{ e.stopPropagation(); exportSlide(i); }}
                          disabled={exporting}
                          title="Baixar card em PNG"
                          aria-label={`Baixar card ${i+1}`}
                          style={{
                            background:'none', border:'none', color:'var(--text-muted)',
                            cursor:'pointer', padding:6, borderRadius:6, transition:'color 0.12s, background 0.12s',
                            display:'inline-flex', alignItems:'center', justifyContent:'center',
                            minWidth:32, minHeight:32,
                          }}
                          onMouseEnter={e=>e.currentTarget.style.color='var(--text-primary)'}
                          onMouseLeave={e=>e.currentTarget.style.color='var(--text-muted)'}
                        ><Download size={11}/></button>
                      </div>
                    </div>
                    <PerSlideImageRefBlock
                      collapsible
                      key={`img-ref-${s.id}`}
                      slide={s}
                      width={desktopThumbWidth}
                      onChangeExtra={(v) => updateSlideAt(i, { imgExtraPrompt: v })}
                      onRemoveRef={(key) => removeSlideReference(i, key)}
                      onRenameRef={(key, value) => renameSlideReference(i, key, value)}
                      onPickRef={() => openRefImagePicker(i)}
                      onReuploadRef={(key) => openRefImagePicker(i, key)}
                      onGenerateImage={() => generateSlideImageAt(i)}
                      generateImageBusy={!!slideImgGenBusy[s.id]}
                      itemLabel={isPresentationProject ? 'slide' : 'card'}
                      generationState={slideImageGenerationState(s, imageGenerationAvailability, styleKit)}
                    />
                  </div>
                ))}
                {/* Respiro no fim da fila: o padding-right do contentor flex não
                    entra no scrollWidth, e sem isto o último card fica colado
                    à borda quando se rola até ao fim. */}
                <div
                  aria-hidden
                  style={{
                    flexShrink:0,
                    width:Math.max(48, Math.floor((vw - 272 - desktopThumbWidth) / 2)),
                  }}
                />
              </div>
            )}
          </div>

          {isMobile && !empty && !drawerOpen && <MobileScrollRail scrollRef={boardScrollRef} watchKey={`${activeDocId}:${activeIdx}:${canvasZoom}:${fmt}`} />}
          </div>

          {/* Mobile bottom bar — tabs sempre visíveis (também no empty) + Exportar
              compacto. Chrome claro alinhado ao DS Figma (sem glow saturado).
              Controle profissional e Studio (10/12/2026, pedido do João): duas
              linhas. Em cima, Início · Marca · Visual · Layout (os que o modo
              mostra); embaixo, Narrativa · Texto · Imagem e Exportar. Cada
              atalho abre o mesmo painel que a aba abria dentro de "Mais",
              que saiu. Criar rápido continua com Início · Ajustes. */}
          {isMobile && !drawerOpen && (() => {
            const modeTabs = visibleEditorTabs(appMode);
            const ordered = (ids) => modeTabs.filter(item => ids.includes(item.id)).sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
            const proNav = appMode !== 'criador';
            const mainTabs = proNav ? ordered(MOBILE_NAV_MAIN_TABS) : modeTabs;
            const shortcutTabs = proNav ? ordered(MOBILE_NAV_SHORTCUT_TABS) : [];
            const renderTab = ({ id, label, icon:Icon }, compactRow = false) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  className="vc-pressable"
                  onClick={() => { setTab(id); setDrawerOpen(true); }}
                  style={{
                    flex:'1 1 0',
                    minWidth:44,
                    minHeight: compactRow ? 48 : 56,
                    padding: compactRow ? '4px 1px' : '6px 1px',
                    borderRadius:12,
                    border: active
                      ? '1px solid var(--accent)'
                      : '1px solid transparent',
                    background: active
                      ? 'var(--accent-surface)'
                      : 'transparent',
                    color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                    fontSize:11, fontWeight:600, fontFamily:'var(--font-ui)', cursor:'pointer',
                    display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap: compactRow ? 2 : 3,
                    letterSpacing:'-0.011em',
                    transition:'background 0.15s var(--ease-smooth), border-color 0.15s, color 0.15s',
                  }}
                  aria-label={`Abrir aba ${label}`}
                  aria-pressed={active}
                >
                  <Icon size={compactRow ? 17 : 18} strokeWidth={active ? 2.35 : 2}/>
                  <span style={{ lineHeight:1.1, whiteSpace:'nowrap' }}>{label}</span>
                </button>
              );
            };
            return (
            <nav
              data-vc-tour="mobile-bar"
              aria-label="Abas do editor"
              ref={(el) => {
                // Os avisos (toasts) sobem acima da barra, que mudou de altura.
                const root = document.documentElement;
                if (el) root.style.setProperty('--vc-mobile-bar-h', `${el.offsetHeight + 4}px`);
                else root.style.removeProperty('--vc-mobile-bar-h');
              }}
              style={{
              position:'fixed', bottom:0, left:0, right:0, zIndex:20,
              background:'var(--bg-sidebar)',
              borderTop:'1px solid var(--hairline)',
              padding:'8px 8px calc(8px + env(safe-area-inset-bottom, 0))',
              display:'flex', flexDirection:'column', gap:6,
              boxShadow:'0 -4px 16px rgba(0,0,0,0.06)',
            }}
            >
              {shortcutTabs.length > 0 && (
                <div
                  data-vc-mobile-shortcuts
                  style={{
                    display:'flex', gap:4,
                    paddingBottom:6,
                    borderBottom:'1px solid var(--hairline)',
                  }}
                >
                  {shortcutTabs.map(item => renderTab(item, true))}
                </div>
              )}
              <div style={{ display:'flex', gap:8, alignItems:'stretch' }}>
              <div style={{
                flex:1, display:'flex',
                gap:4,
                overflowX:'auto',
                WebkitOverflowScrolling:'touch',
                scrollbarWidth:'none',
              }}>
              {mainTabs.map(item => renderTab(item))}
              </div>
              {!empty && (
              <ExportMoreFormats slides={slides} isPresentation={isPresentationProject} exporting={exporting} exportProgress={exportProgress} activeIdx={activeIdx} onExportSlide={exportSlide} onExportAll={exportAll} onExportPDF={exportPDF} onExportPhotosOnly={exportPhotosOnly} align="right" caption={caption} genCaption={genCaption} onGenerateCaption={generateCaption} onCopyCaption={handleCopyCaption} onExportPackage={handleExportPackage} onExportBackup={() => exportDoc(activeDocId)} />
              )}
              </div>
            </nav>
            );
          })()}
        </main>
      </div>
      </>
      )}

        {/* ── EXPORT REFS (offscreen, scale=1) ──
            Mantemos UMA árvore oculta com cada slide em escala real (1080×1350).
            html2canvas captura SEMPRE estes elementos — nunca os preview escalados,
            que distorcem o resultado por causa do `transform: scale()` aplicado. */}
        <div data-vc-export-tree style={{ position:'fixed', left:'-99999px', top:0, pointerEvents:'none', opacity:0, zIndex:-1 }} aria-hidden>
          {displaySlides.map((s,i)=>(
            <SlideCard
              key={`exp-${s.id}`}
              ref={el=>slideRefs.current[s.id]=el}
              slide={s} fmt={fmt} brand={displayBrand} num={i+1} total={slides.length} scale={1}
              creativePreset={creativePreset}
              showCanvasChrome={false}
              forExport
            />
          ))}
        </div>


      {/* File inputs: evitar hidden (Safari iOS bloqueia .click() via JS). */}
      <input ref={fileInputRef} type="file" accept="image/*" style={VC_TRIGGERABLE_FILE_INPUT_STYLE} aria-hidden="true" tabIndex={-1} onChange={handleImageUpload}/>
      <input ref={cardPhotoInputRef} type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" multiple style={VC_TRIGGERABLE_FILE_INPUT_STYLE} aria-hidden="true" tabIndex={-1} onChange={(e) => { const files = Array.from(e.target.files || []); e.target.value = ''; void addCardPhotos(cardPhotoTargetRef.current, files); }}/>
      <input ref={batchPhotoInputRef} type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" multiple style={VC_TRIGGERABLE_FILE_INPUT_STYLE} aria-hidden="true" tabIndex={-1} onChange={handleBatchPhotos}/>
      <input id={VC_PHOTO_ZONE_FILE_INPUT_ID} ref={photoZoneInputRef} type="file" accept="image/*" style={VC_PHOTO_ZONE_FILE_INPUT_STYLE} aria-hidden="true" tabIndex={-1} onChange={handlePhotoZoneBgFile}/>
      <input ref={refImageInputRef} type="file" accept="image/*" multiple style={VC_TRIGGERABLE_FILE_INPUT_STYLE} aria-hidden="true" tabIndex={-1} onChange={handleRefImageFile}/>
      <input ref={videoFileInputRef} type="file" accept="video/*" style={VC_TRIGGERABLE_FILE_INPUT_STYLE} aria-hidden="true" tabIndex={-1} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importVideoToActiveSlide(f); }}/>

      {/* Toast notifications */}
      <ToastStack toasts={toasts} onDismiss={dismissToast}/>
      {cardMenu ? (
        <CardContextMenu
          x={cardMenu.x}
          y={cardMenu.y}
          title={cardMenu.key
            ? (cardMenu.key.startsWith('ov_') ? 'Elemento inserido' : ROTULOS_ELEMENTO[cardMenu.key] || 'Elemento')
            : `Card ${cardMenu.idx + 1}`}
          items={cardMenuItems}
          onPick={pickCardMenu}
          onClose={closeCardMenu}
        />
      ) : null}

      {/* Lazy modals — fora do chunk inicial do studio */}
      <Suspense fallback={null}>
      {/* Onboarding dos 3 modos — primeira visita ou reabrível via ? */}
      <ModesIntroModal
        open={modesIntroOpen && !creationSession && shellView === 'project'}
        currentMode={appMode}
        onSelect={(m) => { setAppMode(m); closeModesIntro(); toast(`${appModeLabel(m)} ativo. Pode mudar a qualquer momento.`, 'success', 4000); }}
        onClose={closeModesIntro}
      />

      {!creationSession && <GenerationStatus
        progress={analyzingBrandTone
          ? { phase: 'tone', label: 'Analisando publicações e tom da marca…' }
          : genProgress}
        onCancel={cancelGeneration}
        bottom={importProgress ? 190 : 16}
      />}
      {!creationSession && importProgress && <GenerationStatus
        progress={importProgress}
        onCancel={cancelImport}
      />}

      {/* Modals */}
      <KeysModal
        open={keysOpen}
        onClose={()=>setKeysOpen(false)}
        aiSettings={aiSettings}
        onSaveSettings={setAISettings}
      />
      <GenerateModal
        open={setupOpen}
        productKind={setupProductKind}
        presentationPath={presentationPath}
        onClose={()=>{setSetupOpen(false);setPrefilledTopic('');}}
        onGenerate={handleGenerate}
        onCancelGeneration={cancelGeneration}
        generationProgress={genProgress}
        previewSlides={generationPreviewContext?.projectId === activeDocId ? creationPreviewSlides : []}
        previewPhase={creationPreviewPhase}
        generationPlan={generationPreviewContext?.projectId === activeDocId ? creationPreviewPlan : null}
        previewCompletedCount={creationPreviewCompletedCount}
        previewTotalCount={creationPreviewTotalCount}
        generationStartedAt={generationPreviewContext?.startedAt}
        defaultNiche={niche}
        defaultTopic={prefilledTopic || regenerationSetup.topic}
        currentProject={regenerationSetup}
        defaultTone={brand.defaultTone || ''}
        defaultAudience={brand.defaultAudience || ''}
        hasOpenAI={hasOpenAI}
        hasAnthropic={hasAnthropic}
        defaultWithImages={false}
        imageProviderLabel={
          aiSettings.imageModels?.openai === 'gpt-image-1.5' ? 'GPT Image 1.5' : 'GPT Image 2'
        }
        onOpenKeys={openKeys}
        onGoToMaterial={() => {
          setShellView('project');
          // «Fontes & referências» vive na tab narrativa — 'material' não é uma
          // tab real e deixava a sidebar vazia.
          if (appMode === 'criador') setAppMode('diretor');
          setTab('narrativa');
          if (isMobile) setDrawerOpen(true);
        }}
        brandSummary={[
          brand.bio?.trim() && 'bio',
          brand.positioning?.trim() && 'posicionamento',
          brand.signature?.trim() && 'assinatura',
        ].filter(Boolean)}
        materialSummary={(() => {
          const { c, s, x } = normalizedMaterialPieces(material);
          return [
            c && `conteúdo (${c.length.toLocaleString('pt-BR')} chars)`,
            s && 'fontes',
            x && 'contexto',
            REFERENCE_PROFILE_BY_ID[material.refProfileId]?.label &&
              `voz ref.: ${REFERENCE_PROFILE_BY_ID[material.refProfileId].label}`,
          ].filter(Boolean);
        })()}
        imgParams={imgParams}
        onImgParamsChange={setImgParams}
        mode={mode}
        onModeChange={setMode}
        creativePreset={creativePreset}
        contentObjective={contentObjective}
        resultsLibrary={library}
        performanceSettings={performanceSettings}
        onCreativePresetChange={setCreativePreset}
        slideTextDensity={slideTextDensity}
        onSlideTextDensityChange={setSlideTextDensity}
        cardVisualStyle={cardVisualStyle}
        onCardVisualStyleChange={setCardVisualStyle}
        visualPreset={visualPreset}
        onVisualPresetChange={applyVisualStylePreset}
        visualPresets={visualPresets}
        material={material}
        setMaterial={setMaterial}
        hookLibrary={hookLibrary}
      />
      {resultsOpen && <PublicationResultsModal
        key={activeEntry.id}
        doc={doc}
        library={library}
        projectId={activeEntry.id}
        settings={performanceSettings}
        onSettingsChange={patch => setLibrary(prev => prev.map(entry => entry.id === activeEntry.id
          ? { ...entry, performanceSettings: { ...performanceSettings, ...patch } } : entry))}
        onSave={(projectId, record) => {
          const next = savePublicationResult(library, projectId, record);
          setLibrary(next.map(entry => entry.id === activeEntry.id && !performanceSettings.account
            ? { ...entry, performanceSettings: { ...performanceSettings, account: record.account } } : entry));
        }}
        onRemove={id => setLibrary(prev => removePublicationResult(prev, id))}
        onClose={() => setResultsOpen(false)}
      />}
      <ResearchPanel
        open={researchOpen}
        onClose={()=>setResearchOpen(false)}
        onSetNiche={setNiche}
        onUseIdea={(text, researchMaterial) => {
          if (researchMaterial) setMaterial(m => ({
            ...m,
            content: [m.content, researchMaterial.content].filter(Boolean).join('\n\n'),
            sources: [m.sources, researchMaterial.sources].filter(Boolean).join('\n'),
          }));
          setResearchOpen(false); setPrefilledTopic(text); openGenerationSetup(activeProductKind);
        }}
        contentObjective={contentObjective}
        narrativeMode={mode}
        creativePreset={creativePreset}
        productKind={activeProductKind}
        presentationPath={presentationPath}
        openaiKey={openaiKey}
      />
      <SeriesPanel
        open={seriesOpen}
        onClose={() => setSeriesOpen(false)}
        projectId={activeEntry?.id}
        brand={brand}
        styleKit={styleKit}
        folderId={activeEntry?.folderId || ''}
        folders={libraryFolders}
        onCreateFolder={createFolder}
        openaiKey={openaiKey}
        toast={toast}
        onCreateDrafts={async (drafts) => {
          createSeriesDrafts(drafts);
          if (drafts[0]?.quickPrompt) setQuickPrompt(drafts[0].quickPrompt);
        }}
      />
      <TemplatesModal
        open={templatesOpen}
        onClose={()=>setTemplatesOpen(false)}
        onApply={applyTemplate}
        hasContent={projectHasCarouselContent(slides)}
      />
      {templateGalleryTab && <TemplateGalleryModal
        open={!!templateGalleryTab}
        initialTab={templateGalleryTab}
        onClose={() => setTemplateGalleryTab('')}
        doc={doc}
        projectName={activeEntry?.name || ''}
        onApply={applyPublishedTemplate}
        toast={toast}
        itemsLabel={isPresentationProject ? 'slides' : 'cards'}
      />}
      {!isApresentacaoPreset(creativePreset) && <HookVariationsModal
        open={hookVarsOpen}
        onClose={()=>setHookVarsOpen(false)}
        slide={slide}
        slides={slides}
        contentObjective={contentObjective}
        niche={niche}
        brand={brand}
        material={material}
        styleKit={styleKit}
        openaiKey={openaiKey}
        narrativeMode={mode}
        creativePreset={creativePreset}
        onPick={(h)=>{
          updateSlide({ title: h.title, subtitle: h.subtitle || slide.subtitle });
          toast('Gancho atualizado', 'success');
        }}
      />}
      <ConfirmDialog
        open={!!planDiscardPrompt}
        title={planDiscardPrompt?.toCarousel || planDiscardPrompt?.toPresentation ? 'Descartar o roteiro?' : 'Fazer outro roteiro?'}
        body={planDiscardPrompt?.toCarousel
          ? 'Trocar para carrossel descarta este roteiro.'
          : planDiscardPrompt?.toPresentation
          ? 'Trocar para apresentação descarta este roteiro.'
          : planDiscardPrompt?.carousel
          ? 'Mudar o tema, a quantidade, o material ou a narrativa descarta este roteiro. O Moont fará outro.'
          : 'Mudar o tema, a quantidade, o material ou o estilo descarta este roteiro. O Moont fará outro.'}
        confirmLabel={planDiscardPrompt?.toCarousel || planDiscardPrompt?.toPresentation ? 'Descartar e continuar' : 'Fazer outro roteiro'}
        cancelLabel="Manter este roteiro"
        onCancel={() => {
          planDiscardPrompt?.resolve(false);
          setPlanDiscardPrompt(null);
        }}
        onConfirm={() => {
          planDiscardPrompt?.resolve(true);
          setPlanDiscardPrompt(null);
        }}
      />
      <ConfirmDialog
        open={!!replaceCardsPrompt}
        title="Substituir os cards?"
        body={['Este projeto já tem cards. Gerar substitui os cards atuais.',
          replaceCardsPrompt && importedPhotosWarning(regenerationDefaults({ slides }).importedPhotos),
          'Desfazer recupera esta versão.'].filter(Boolean).join(' ')}
        confirmLabel="Substituir"
        onCancel={() => {
          replaceCardsPrompt?.resolve(false);
          setReplaceCardsPrompt(null);
        }}
        onConfirm={() => {
          replaceCardsPrompt?.resolve(true);
          setReplaceCardsPrompt(null);
        }}
      />
      <PromptDialog
        open={imgPrompt.open}
        title={imgPrompt.title || 'Editar'}
        label={imgPrompt.label}
        brands={imgPrompt.brands}
        initialBrandId={imgPrompt.initialBrandId}
        defaultValue={imgPrompt.defaultValue || ''}
        placeholder={imgPrompt.placeholder || ''}
        cta={imgPrompt.cta || 'Aplicar'}
        onClose={closeImgPrompt}
        onConfirm={confirmImgPrompt}
      />
      <ImageCropModal
        open={imageCropOpen && !!slide.bgImage}
        imageSrc={slide.bgImage || ''}
        fmt={fmt}
        onClose={() => setImageCropOpen(false)}
        onApply={(dataUrl) => { void guardarImagemDoSlide(dataUrl).then((patch) => updateSlide(automaticPhotoFramingPatch({
          ...patch,
          bgImageSource: 'edited',
          bgImageFailed: false,
          bgImageError: null,
        }, panelSlide))); }}
      />
      <PhotoPositionModal
        open={photoPositionOpen}
        slide={{ ...panelSlide,
          bgX: Math.max(0, Math.min(100, (panelSlide.bgX ?? 50) - (panelSlide.elementOffsets?.photo?.x || 0))),
          bgY: Math.max(0, Math.min(100, (panelSlide.bgY ?? 50) - (panelSlide.elementOffsets?.photo?.y || 0))),
        }}
        fmt={fmt}
        onClose={() => setPhotoPositionOpen(false)}
        onChange={(patch) => updateSlide({
          bgX: Math.max(0, Math.min(100, (panelSlide.bgX ?? 50) - (panelSlide.elementOffsets?.photo?.x || 0))),
          bgY: Math.max(0, Math.min(100, (panelSlide.bgY ?? 50) - (panelSlide.elementOffsets?.photo?.y || 0))),
          ...patch,
          elementOffsets: { photo: { x: 0, y: 0 } },
        })}
      />
      <OnboardingTour
        open={tourOpen && !creationSession && shellView === 'project'}
        onDismiss={() => {
          try {
            localStorage.setItem(SK.onboarding, '1');
            localStorage.setItem(SK.modesIntro, '1');
          } catch { /* */ }
          tourScheduledRef.current = true;
          setTourOpen(false);
        }}
        isMobile={isMobile}
        empty={empty}
        setTab={setTab}
        setDrawerOpen={setDrawerOpen}
        onEnterEditor={tourEnterEditor}
        onPrepareRefsTourStep={tourPrepareRefsStep}
      />
      <HelpModal
        open={helpOpen}
        onClose={()=>setHelpOpen(false)}
        onShowLanding={() => { setHelpOpen(false); reopenLanding(); }}
        onStartTour={() => { setHelpOpen(false); setTourOpen(true); }}
      />
      <FullscreenViewer
        open={fullscreenOpen} onClose={()=>setFullscreenOpen(false)}
        slides={slides} fmt={fmt} brand={displayBrand}
        displaySlides={displaySlides}
        formatViews={doc.formatViews}
        activeIdx={activeIdx} setActiveIdx={setActiveIdx}
        onSavePresentationAdjust={persistFullscreenPresentationAdjustDraft}
        creativePreset={creativePreset}
        caption={isPresentationProject ? (slides[activeIdx]?.caption || '') : caption}
        setCaption={(value) => {
          const next = typeof value === 'function'
            ? value(isPresentationProject ? (slides[activeIdx]?.caption || '') : caption)
            : value;
          if (isPresentationProject) updateSlideAt(activeIdx, { caption: String(next ?? '') });
          else setCaption(String(next ?? ''));
        }}
        captionLabel={isPresentationProject ? "Notas deste slide" : "Legenda da publicação"}
      />
      <CaptionEditorDialog
        open={captionEditorIdx != null && !!slides[captionEditorIdx]}
        onClose={() => setCaptionEditorIdx(null)}
        isPresentation={isPresentationProject}
        slideNumber={(captionEditorIdx ?? 0) + 1}
        value={isPresentationProject ? (slides[captionEditorIdx]?.caption || '') : caption}
        onChange={(text) => isPresentationProject ? updateSlideAt(captionEditorIdx, { caption: text }) : setCaption(text)}
        onBringBack={isPresentationProject && captionEditorIdx != null && notesBackToSlidePatch(slides[captionEditorIdx]) ? () => {
          const patch = notesBackToSlidePatch(slides[captionEditorIdx]);
          if (!patch) return;
          updateSlideAt(captionEditorIdx, patch);
          toast('O texto voltou para o slide. Use Desfazer para devolver às notas.', 'success', 4500);
        } : null}
        onCopy={async () => {
          const text = String(isPresentationProject ? slides[captionEditorIdx]?.caption || '' : caption).trim();
          if (!text) { toast('Texto vazio.', 'info', 2500); return; }
          try {
            await copyTextToClipboard(text);
            toast(isPresentationProject ? 'Notas copiadas.' : 'Legenda da publicação copiada.', 'success', 2500);
          } catch {
            toast('Não foi possível copiar. Selecione o texto e copie novamente.', 'error', 4000);
          }
        }}
      />
      <LibraryModal
        open={libraryOpen}
        onClose={()=>setLibraryOpen(false)}
        library={library}
        folders={libraryFolders}
        activeDocId={activeDocId}
        onOpen={openDoc}
        onNew={createProjectByKind}
        onDuplicate={duplicateDoc}
        onNewFromContext={newFromContext}
        onDelete={deleteDoc}
        onRename={renameDoc}
        onSetStatus={setDocStatus}
        onSetFolder={setDocFolder}
        onSetPublicationDate={setDocPublicationDate}
        onCreateFolder={createFolder}
        onRenameFolder={renameFolder}
        onDeleteFolder={deleteFolder}
        onExportDoc={exportDoc}
        onExportAll={exportAllDocs}
        onImportTrigger={() => importDocRef.current?.click()}
        appMode={appMode}
      />
      {/* Input oculto para importar JSON */}
      <input
        ref={importDocRef}
        type="file"
        accept=".json,application/json"
        style={{ display:'none' }}
        onChange={handleImportFile}
      />
      {deletedEditReviewOpen && deletedEditReviews.length > 0 && (
        <Suspense fallback={null}>
          <DeletedProjectEditReview
            open
            reviews={deletedEditReviews}
            busyId={deletedEditBusyId}
            onKeep={(projectId) => resolveDeletedEditReview(projectId, 'copy')}
            onDiscard={(projectId) => resolveDeletedEditReview(projectId, 'discard')}
            onResolveConflict={resolveConflictEditReview}
            onClose={() => setDeletedEditReviewOpen(false)}
          />
        </Suspense>
      )}
      <BrandsModal
        open={brandsOpen}
        onClose={()=>setBrandsOpen(false)}
        brands={brandRoster}
        activeBrandId={activeBrandId}
        currentBrand={brand}
        onApply={applyBrand}
        onSave={saveCurrentBrandAsProfile}
        onDelete={deleteBrand}
      />
      </Suspense>

      {/* Export progress FAB */}
      {exporting && exportProgress.total > 1 && (
        <div className="export-fab">
          <div style={{ width:28, height:28, borderRadius:'50%', border:'2px solid var(--border)', borderTopColor:'var(--accent)', animation:'spin 0.7s linear infinite', flexShrink:0 }}/>
          <div>
            <div style={{ fontSize:13, fontWeight:600, color:'var(--text-primary)', fontFamily:'var(--font-ui)', letterSpacing:'-0.011em' }}>
              Exportando {isPresentationProject ? 'slides' : 'cards'}
            </div>
            <div style={{ fontSize:10, color:'var(--text-muted)', fontFamily:'var(--font-mono)', marginTop:2, letterSpacing:'0.04em' }}>
              {exportProgress.current} / {exportProgress.total}
            </div>
          </div>
          <button
            type="button"
            onClick={cancelExport}
            style={{ marginLeft:8, minHeight:36, padding:'0 12px', borderRadius:9, border:'1px solid var(--border)', background:'var(--bg-card)', color:'var(--text-primary)', cursor:'pointer', fontWeight:600 }}
          >
            Cancelar
          </button>
        </div>
      )}
    </div>
    </ContentLabelLanguageContext.Provider>
  );
}

// ─── HELP / KEYBOARD SHORTCUTS MODAL ──────────────────────────────────────────

// ─── FULLSCREEN VIEWER ────────────────────────────────────────────────────────
// Apresentação tela cheia com setas e swipe; ESC fecha.



// ─── LIBRARY MODAL ────────────────────────────────────────────────────────────
// Lista os carrosséis salvos com mini-thumbnail, nome editável, status e ações.
