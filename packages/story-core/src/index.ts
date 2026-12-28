export {
  SCHEMA_VERSION,
  DEMO_FRAME,
  VERTICAL_FRAME,
  NAME_SIZES,
  LINE_HEIGHT_KEYWORDS,
  TEXT_FITS,
  TONE_ROLES,
} from './types';
export type {
  Beat,
  CustomIcon,
  Element,
  ElementFit,
  ElementLook,
  LetterLook,
  TextLook,
  ElementFrameState,
  ElementState,
  Frame,
  FrameLayout,
  FrameState,
  CardVariant,
  ColorScale,
  ConnectorRoute,
  ListMarker,
  MarkerSide,
  NameSize,
  MapRegionFlag,
  GroupLayout,
  TextStyle,
  TextAlign,
  IconShape,
  LayoutAlign,
  LayoutChild,
  LayoutTrack,
  HoldSegment,
  Project,
  ProjectVoice,
  ProjectAssets,
  RestingTransform,
  Scene,
  ShapeKind,
  Snapshot,
  SnapshotKind,
  SlotContent,
  Speech,
  SpeechSegment,
  MenuChoice,
  Story,
  StoryMenu,
  Theme,
  ToneRole,
  Timeline,
  TimelineSegment,
  Transition,
  TransitionEase,
  TransitionPath,
  TransitionSegment,
  TransitionVia,
  TimingWindow,
  VoiceBeat,
  VoiceCue,
  VoicePart,
  VoiceWord,
  Camera,
  ViewBox,
  LineHeightKeyword,
  TemplateLink,
  TextFit,
  ElementVariant,
  VariantLook,
  StateLook,
  LookMove,
} from './types';
export { VARIANT_LOOK_FIELDS, VARIANT_NAME, sameLook, stateLookOf } from './look';

export { STORY_PRESETS, presetById } from './catalog';
export { compileSequence } from './sequence';
export type { SequenceBox, SequenceRecipe, SequenceSlot } from './sequence';
export { cssTransform, easeProgress, interpolateElementState, placeElement, restInShapeOf, transformFromRestingBox, windowProgress } from './interpolate';
export type { PlacedBox } from './interpolate';
export { measureLayout } from './layout';
export type { MotionSample } from './interpolate';
export {
  applyLine,
  contentIcon,
  contentTitle,
  elementsInSlotOrder,
  requireFills,
} from './preset';
export type { PresetLine, PresetSlot, StoryPreset } from './preset';
export { loadProject, migrateProject, parseProject, ProjectValidationError } from './load';
export { projectSchema, validateProject } from './validate';
export type { ValidationResult } from './validate';
export { DEFAULT_WORDS_PER_MINUTE, MIN_SPEECH_SECONDS, estimateSpeechSeconds, joinLines, lineSegments, segmentIdsOf, segmentSeconds, speechReader } from './speech';
export type { SpeechEstimateOptions, SpokenSegments } from './speech';
export { keySnapshotGroups, nextStop, previousStop, stillTime, stopTime, storylineOutline } from './outline';
export type { KeySnapshotGroup, OutlineBeat, OutlinePass, OutlineScene, StorylineOutline } from './outline';
export { assertFrameParents, subframesOf } from './frames';
export { fromView, toView, type MoveCameras, type ViewSize } from './anchor';
export { blendSnapshots, directedMove, frameAt, heldSnapshotId, holdStart, momentAt, projectDuration, resolveTimeline, snapshotsAt, speechAt, stateAt } from './timeline';
export { blendedMenuOpacity, choiceForTrigger, choiceSnapshot, menuForSnapshot, menuOpacity, menuSwapMotion, sceneMenu } from './menu';
export type { FrameAt, Moment } from './timeline';

export { fourCardsPreset, fourCardsStory, FOUR_CARDS_DURATION_SECONDS, FOUR_CARDS_SNAPSHOTS } from './fixtures/four-cards';
export { twoScenePreset, twoSceneStory, TWO_SCENE_DURATION_SECONDS, TWO_SCENE_SNAPSHOTS, TWO_SCENE_SPEECH } from './fixtures/two-scenes';
export {
  gatherPreset,
  gatherStory,
  GATHER_SNAPSHOTS,
  shrinkRailPreset,
  shrinkRailDetailPreset,
  shrinkRailProject,
  shrinkRailStory,
  shrinkRailNextStory,
  shrinkRailSwapNextStory,
  shrinkRailSwapStory,
  SHRINK_RAIL_SNAPSHOTS,
  slideOnPreset,
  slideOnStory,
  SLIDE_ON_SNAPSHOTS,
} from './fixtures/travel';
export {
  CHAPTER_CONTENT,
  CHAPTER_SNAPSHOTS,
  CHAPTERS_DURATION_SECONDS,
  chapterPieceId,
  chaptersPreset,
  chaptersRailPreset,
  chaptersProject,
  chaptersRailStory,
  chaptersStory,
} from './fixtures/chapters';
export { POINT_SNAPSHOTS, pointsPreset, pointsStory } from './fixtures/points';
export { beyondSlidesStory } from './fixtures/beyond-slides';
export { goldWarehouseStory } from './fixtures/gold-warehouse';
export { columnZoomStory, rowGrowthStory } from './fixtures/sequence-demos';
export {
  branchStory,
  drawLinkStory,
  flowLinkStory,
  followRouteStory,
  lanesStory,
  panStripStory,
  zoomViewStory,
} from './fixtures/camera-path';
export { DEFAULT_SHARE, STAGING_KINDS, isSpeakerOnly, sameStaging, stagingOf } from './staging/types';
export type { Staging, StagingBoxes } from './staging/types';
export { isLandscape, stagingBoxes } from './staging/boxes';
export { stagingSchema } from './staging/schema';
export { withStagings, withoutStagings } from './staging/write';
export type { StagedRange } from './staging/write';
export { keepClearIn, outputLayers, speakerAt, speakerBetween, speakerOf } from './staging/speaker';
export type { OutputLayer, SpeakerView } from './staging/speaker';
export { frameOfViewport, viewFrame, viewOf, viewportOf, windowShift, zoomWidth } from './staging/viewport';
export type { StillView } from './staging/viewport';
export { cameraOrFrame, cameraView, fullFrameCamera, interpolateCamera } from './camera';
export { FLOW_PERIOD_SECONDS, boxCenter, boxEdgePoint, connectorPoints, connectorRoute, elbowPoints, flowPhase, pointsToPath, polylineLength, strokePaint } from './stroke';
export { OVERVIEW_SNAPSHOT_ID } from './fixtures/layout';

export { MAX_MAP_ZOOM, MAX_ZOOM_PER_MOVE, arrangeBoxes, arrangeInside, frameWindow } from './verbs/arrange';
export type { Arrangement, Box, Size } from './verbs/arrange';
export { DRAW_WINDOW, RETRACT_WINDOW, commitStill, currentCamera, finishStory, liftNested, openScene, returnTo, startStory } from './verbs/builder';
export { childLayout, compositeLayout, iconShapeOf, naturalSize, partId, textAlignOf, withChildren } from './verbs/children';
export type { CompositeLayout } from './verbs/children';
export { STOP_TEXT_MARGIN, towardsDot } from './verbs/stop-card';
export { FIRST_LINE_MARGIN, SECOND_LINE, drawnAlignOf, shareUnderIcon, underIcon } from './verbs/icon-top-text';
export type { UnderIcon } from './verbs/icon-top-text';
export { cardElements, expandCards } from './verbs/cards';
export { mapElements } from './verbs/map-elements';
export type { InlineMapContent, InlineMapElement, InlineMapMarker, InlineMapRegion, NameForm } from './verbs/map-elements';
export { CORNERS, LEGEND, cornerBox, legendLayout, legendSize, mapBoxIn, mapLayout, regionBox, regionLayout } from './verbs/map-layout';
export type { Corner, LegendLayout } from './verbs/map-layout';
export { listElements, STATUS_LOOK } from './verbs/cards';
export type { CardStatus, InlineCardContent, InlineCardElement, InlineListContent, InlineListElement, InlineListItem, ScriptElement } from './verbs/cards';
export { back } from './verbs/back';
export type { BackStep } from './verbs/back';
export type { CarryFields } from './verbs/carry';
export { place } from './verbs/place';
export { regionAreas } from './verbs/place-regions';
export type { GeometryLayout, GridCell, OthersRule, PlaceBody, PlaceDirection, PlaceForm, PlaceLayout, PlacePicture, PlaceReveal, PlaceSize, PlaceStep, PlaceTitle, TitleLayout } from './verbs/place-types';
export { count } from './verbs/count';
export type { CountStep } from './verbs/count';
export { connect } from './verbs/connect';
export { highlight } from './verbs/highlight';
export type { HighlightStep } from './verbs/highlight';
export type { RaiseChoice } from './verbs/raise-regions';
export { mark } from './verbs/mark';
export type { MarkStep } from './verbs/mark';
export { isCloseUp, mapZoom, withMapSizes } from './verbs/map-sizes';
export { carriedLooks, withLooks } from './verbs/map-look';
export type { MapLook } from './verbs/map-look';
export type { ConnectStep } from './verbs/connect';
export { decompose, recompose } from './verbs/decompose';
export { openMap, type OpenStep } from './verbs/open-map';
export { swap, type SwapStep } from './verbs/swap';
export { tiltMap, type TiltStep } from './verbs/tilt-map';
export { CORNER_REGION, boxWithLabels, isInCorner, regionInCorner } from './verbs/map-corner';
export type { DecomposeStep, DecomposeTarget, RecomposeStep } from './verbs/decompose';
export { regroup } from './verbs/regroup';
export type { RegroupStep } from './verbs/regroup';
export { boxes } from './verbs/boxes';
export type { BoxesStep } from './verbs/boxes';
export type { BoxRoom } from './verbs/children';
export type { CommitOptions, Move, StartStoryOptions, Still, StoryDraft, View } from './verbs/builder';
export { entryBox, exitBox, staggerWindows } from './verbs/common';
export type { Area, Enter, EnterStyle, Entrance, Exit, ExitStyle, MotionContext, Origin, RevealKeys } from './verbs/common';
export { countsUp } from './verbs/counting';
export { STATUS_WORDS } from './verbs/features/status';
export { STAT_CAPTION_FONT, STAT_GAP, STAT_HEIGHT, STAT_MOST, STAT_NUMBER_FONT, STAT_SIDE, measureStat, statFit, statHeight, statLines, statText } from './verbs/stat-size';
export type { StatContent, StatFit, StatLine, StatMeasure, StatShares } from './verbs/stat-size';
export { formatStat, parseStat } from './verbs/stat-value';
export type { ParsedStat, StatFormat } from './verbs/stat-value';
export { start } from './verbs/start';
export type { StartStep } from './verbs/start';
export { grow } from './verbs/grow';
export type { GrowStep } from './verbs/grow';
export { reshape } from './verbs/reshape';
export type { ReshapeStep } from './verbs/reshape';
export { drill, drillWindow, zoom, zoomWindow } from './verbs/zoom';
export type { DrillStep, ZoomStep } from './verbs/zoom';
export type { NumbersSide } from './verbs/region-numbers';
export { isRegionInPlace, zoomRegion } from './verbs/zoom-region';
export type { RegionZoomFields } from './verbs/zoom-region';
export { explain, linkId } from './verbs/explain';
export type { ExplainLayout, ExplainStep, MainPlace } from './verbs/explain';
export { focus, roleBox } from './verbs/focus';
export type { FocusRole, FocusStep } from './verbs/focus';
export { nextRegion, travel } from './verbs/travel';
export type { Direction, TravelStep } from './verbs/travel';
export { ScriptError, agentScriptJsonSchema, agentScriptSchema, applyVerb, compileScript, parseScript, storyScriptSchema } from './verbs/script';
export type { ScriptScene, StepTrace, StoryScript, VerbStep } from './verbs/script';
export { cameraMovesStory, quarterlyReviewStory, verbsDemoStory } from './fixtures/verb-demos';
export { USE_CASE_DEMO_IDS, useCaseSpec, useCaseStory } from './fixtures/use-case-demos';
export type { UseCaseDemoId } from './fixtures/use-case-demos';
export { BASELINE_INSTRUCTIONS, OUTLINE_INSTRUCTIONS, check as checkScriptReply, generateScript, outlineShapeIssues } from './verbs/generate';
export type { ChatFn, ChatMessage, GenerateInput, GenerateOptions, GenerateResult, GenerateSettings } from './verbs/generate';
export { MAX_BEATS_PER_SECTION, checkOutline, formatOutline, outlineBeatCounts, outlineToPrompt, parseItem as parseOutlineItem, parseLength as parseOutlineLength, parseOutline } from './authoring-outline';
export type { AuthoringOutline, OutlineHint, OutlineItem, OutlineParseResult, OutlineSection, ParseOutlineOptions } from './authoring-outline';
export { Q4_PLATFORM_OUTLINE } from './fixtures/outlines';
export { outlineToScript } from './verbs/from-outline';
export { APP_BOXES_SPEC, APP_CONTAINERS_SPEC, MEDIA_LIBRARY_SPEC, MEDIA_QUESTION_SPEC, PLATFORM_SPEC } from './fixtures/specs';
export { SPEC_STATUSES } from './spec-items';
export { SPEC_LAYOUT_NAMES } from './spec-fields';
export { SPEC_LOOKS, SPEC_SIZES, bodyItems, formatStoryboardSpec, layoutOf, parseStoryboardSpec, specLabel } from './storyboard-spec';
export type { SpecCell, SpecDirection, SpecItem, SpecKeySnapshot, SpecLayout, SpecLook, SpecOthers, SpecParseResult, SpecReveal, SpecScene, SpecSize, SpecStatus, SpecVia, StoryboardSpec } from './storyboard-spec';
export { SPEC_LAYOUTS, layoutEntry } from './layouts/catalogue';
export { SPEC_VIAS, VIA_KEYS, viaName } from './layouts/via';
export type { SpecViaEntry, ViaKey } from './layouts/via';
export { isPlainBack, shownSnapshot } from './layouts/via-picture';
export type { SpecFieldKey, SpecLayoutEntry } from './layouts/catalogue';
export { layoutCatalogueText, viaTableText } from './layouts/catalogue-text';
export { compactSnapshot, revisionDraftJsonSchema, specDraftJsonSchema, specDraftSchema, toDraft, toSpec } from './spec-draft';
export type { DraftBodyItem, DraftItem, DraftSnapshot, SpecDraft } from './spec-draft';
export { narrationDraftJsonSchema, narrationDraftSchema, narrationRevisionJsonSchema, segmentNumberIssues, toNarrationDraft } from './narration-draft';
export type { NarrationDraft, NarrationSnapshot } from './narration-draft';
export { compileStoryboardSpec } from './verbs/from-spec';
export type { CompileSpecOptions, SpecCompileResult } from './verbs/from-spec';
export { checkSpecDraft, generateStoryboardSpec } from './verbs/generate-spec';
export type { GenerateSpecOptions, GenerateSpecResult } from './verbs/generate-spec';
export { checkNarrationDraft } from './verbs/check-narration';
export type { NarrationCheck } from './verbs/check-narration';
export { generateSpecFromNarration, narrationRequest, spokenSeconds } from './verbs/generate-narration';
export type { GenerateFromNarrationOptions } from './verbs/generate-narration';
export { LONG_STILL_SECONDS, MIN_SECONDS_PER_ITEM, stepTimes, timeHints } from './verbs/narration-times';
export type { StepTime } from './verbs/narration-times';
export { varietyReport } from './verbs/variety-report';
export type { VarietyReport, VarietyChange, VarietyStill, ChangeKind, CameraMove, ScriptCounts, SpecCounts } from './verbs/variety-report';
export { narrationReport } from './verbs/narration-report';
export type { NarrationReport } from './verbs/narration-report';
export { spokenSegments } from './verbs/segment-marks';
export { bothIssues, keptIssues, reviseStoryboardSpec, revisionRequest, staleLineIssues, unchangedKeySnapshots } from './verbs/revise-spec';
export { movedText } from './verbs/moved-snapshots';
export type { MovedSnapshot } from './verbs/moved-snapshots';
export { removedText } from './verbs/lost-snapshots';
export type { RemovedSnapshot } from './verbs/lost-snapshots';
export type { KeySnapshotRef, NotApplied, ReviseSpecOptions, ReviseSpecResult, RevisionNote } from './verbs/revise-spec';
export { checkOutlineDraft, generateOutline, outlineDraftJsonSchema, outlineDraftSchema } from './verbs/generate-outline';
export type { GenerateOutlineOptions, GenerateOutlineResult } from './verbs/generate-outline';
export { KIND_REGISTRY, canHaveChildren, isCardContent, isStrokeContent, kindIcon, kindSpec, kindTitle } from './kinds';
export type { ContentKind, ContentOf, KindSpec } from './kinds';
export { blendNested, childrenOf, isAttached, nestingDepths, parentOrder, resolveWorldStates, toRelative, toWorld } from './nesting';
export type { NestedMove } from './nesting';
export { crowdedSnapshots, offFrameConnectors, pictureIssues } from './lint';
export type { PictureIssue } from './lint';
export { SILENCE_LIMIT_SECONDS, describeMotionIssue, motionIssues, silences } from './motion-lint';
export type { MotionIssue, Silence } from './motion-lint';
export { NAME_LIMITS, nameAdvice } from './name-advice';
export type { NameAdvice, NameSuggestion } from './name-advice';
export { DATA_COLUMN_TYPES, DATA_SETS, dataSetSchema, getDataSet } from './fixtures/data-sets';
export type { DataSet } from './fixtures/data-sets';
export type { MapIndex, MapPlace, MapProjection, MapRegion } from './maps/types';
export { levelsOver } from './maps/stack';
export { voiceTranscript } from './fixtures/data-sets/voice';
export { MAP_IDS, getMap, getRegion, mapIndexSchema, splitRegionRef } from './maps';
export { MARKER, MARKER_LABEL, chooseSides, markerLabelBoxes } from './maps/marker-labels';
export type { MarkerLabel } from './maps/marker-labels';
export { markerCountry } from './maps/marker-country';
export { isOnMap, projectLonLat } from './maps/projection';
export { pictureHalf, viewOfMap } from './maps/half';
export { TILT, pictureTilt, seenBoxes, seenFrame, tiltPlane } from './maps/tilt';
export type { TiltPlane } from './maps/tilt';
export { PHOTO, PHOTO_FILE, photoBox } from './maps/photo';
export { RAISE, raiseHeight } from './maps/raise';
export { MAP_SIDES, mapInHalf, shownPart, type MapSide } from './verbs/map-side';
export { getFlag } from './maps/flags';
export type { Flag } from './maps/flags';
export { projectMaps, projectOutlines, type OutlineDetail } from './maps/project-maps';
export type { MapCloseLevel } from './maps/colors';
export { mixColors, MAP_CLOSE, MAP_COLORS, MAP_FOCUS, RAISE_SHADOW, regionFill, relativeLuminance, retint, scaleColors, wallColor } from './maps/colors';
export { regionInk, regionLabelsFit } from './maps/label-ink';
export type { RegionInk } from './maps/label-ink';
export { NAME_CLOSE_FONT, NAME_FONTS, isLabelBelow, labelsFitLand, lettersBox, nameFit, nameFont, regionNameFit, regionNameFont } from './maps/label-size';
export type { NameFit } from './maps/label-size';
export { naturalBreaks, resolveScale, roundLimit, scaleStep } from './maps/scale';
export type { ScaleSteps, ScaleWish } from './maps/scale';
export { legendModel, mapColors, regionPaint } from './maps/paint';
export type { LegendModel, MapColors, RegionPaint } from './maps/paint';
export { DEFAULT_FONT_ID, FONT_CATALOGUE, FONT_IDS, STAGE_FONT_WEIGHTS, drawnWeight, fontIssues, fontOf, fontStack, isFontId, withFont } from './fonts';
export type { FontCategory, FontId, FontScript, FontWeights, ProjectFont } from './fonts';
export { BOX_LINE_HEIGHT, DESCENDERS, LINE_HEIGHTS, LOOK_WEIGHTS, STATEMENT_FONT, TEXT_KINDS, TEXT_STYLES, TWO_LINE_BOX, isLineHeightKeyword, lineHeightOf, readableHeight, textFont, textKindOf, textLineHeight, textWeight, twoLineBox } from './text-styles';
export type { LookWeight, StatTextKind, TextKind, TextStyleRow } from './text-styles';
export { ESTIMATE_MEASURING, estimateMeasurer, measureStyle, measuredSize, measuredWidth, measuringFor, textWidth, wrapText } from './measure';
export type { EstimateRule, MeasureStyle, Measuring, TextMeasurer, WrappedText } from './measure';
export { BODY_LINE, bodyHeight, bodyLine, bodyLines, hasContentHeights } from './text-lines';
export type { DrawingTone } from './theme';
export { DEFAULT_BACKGROUND, DEFAULT_PALETTE, drawingToneColour, stageBackground, stageLook } from './theme';
export { COLOUR_TONES, DEFAULT_THEME_PRESET, THEME_PRESET_IDS, THEME_PRESETS, contrastRatio, isThemePresetId, themeOfPreset, themePresetOf, withThemePreset } from './theme-presets';
export type { ColourTone, ThemePreset, ThemePresetId } from './theme-presets';
export { transcriptSchema } from './voice/transcript';
export type { SpokenWord, Transcript } from './voice/transcript';
export { cutBefore, JOIN_PAUSE_SECONDS, joinVoice, wordsOfPart } from './voice/parts';
export type { JoinedRun, JoinedVoice, JoinScene, RecordingPart } from './voice/parts';
export { storyLines } from './voice/lines';
export type { StoryLine } from './voice/lines';
export { hasSameWords, lineWords, wordUnits } from './voice/word-units';
export { alignWords } from './voice/align';
export type { AlignedLine, AlignedWord, Alignment, LineStatus } from './voice/align';
export { assignRecordings, assignmentSteps } from './voice/assign';
export type { RecordedWords, SceneLines, UnusedPart, VoiceAssignment } from './voice/assign';
export { wordDifferences } from './voice/word-differences';
export { compareWords, withRecordedWords } from './voice/compare-words';
export type { WordPiece } from './voice/compare-words';
export { spokenSentences } from './voice/scene-breaks';
export type { SpokenSentence } from './voice/scene-breaks';
export { projectVoiceSchema, withoutVoice } from './voice/project-voice';
export { motionOnly, MOTION_REST_SECONDS } from './motion-only';
export { matchVoice } from './voice/match';
export type { LineReport, VoiceMatch } from './voice/match';
export { captionAt, captionParts, MAX_CAPTION_WORDS } from './voice/captions';
export type { Caption } from './voice/captions';
export { splitSegments, segmentTimes } from './voice/narration';
export type { ScriptSegment, TimedSegment } from './voice/narration';
export { isSceneLine, maskSceneLines, sceneBlocks, scenePlan, sceneRequest, spokenScript } from './voice/scene-notes';
export type { SceneBlock, SceneNote, ScenePlan } from './voice/scene-notes';
export { wordsReachOut } from './drawing-paint';
export { DRAWING_CONTRAST, drawingContrast } from './drawing-contrast';
export type { DrawingContrast, DrawingContrastLine } from './drawing-contrast';
export { DRAWING_LIMITS, DRAWING_TAGS, drawingContentSchema, drawingIssues, drawingReveal, gradientLink, scopedGradientId, toneOfColour } from './drawing';
export type { DrawingAttrs, DrawingContent, DrawingGradient, DrawingGradientStop, DrawingNode, DrawingTag } from './drawing';
export { countBucket, frameLabels, type Arrangement as FrameArrangement, type ElementType, type FrameLabels, type FrameRole, type MoveIn } from './frame-labels';
// Free scenes: helpers of a free answer, its assembly into a project, its checks (free/)
export { assembleFreeProject, assembleFreeScene, freeSegments, parseAnswer } from './free/assemble';
export type { FreeAssembly, FreeSceneAssembly, FreeSceneOptions } from './free/assemble';
export { assembleFreeStory } from './free/story';
export type { FreeStoryOptions } from './free/story';
export { expandFreeScene } from './free/helpers';
export { templateCopyId } from './free/templates';
export { readRenamedField } from './free/aliases';
export type { FieldRead, RenamedField } from './free/aliases';
export type { ExpandedScene } from './free/helpers';
export { capFaults, freeFaults, newFaults, silenceBefore } from './free/faults';
export { ELEMENT_FIELDS, SNAPSHOT_FIELDS, TRANSITION_FIELDS } from './free/fields';
export { answerTextFields, withTextEdits } from './free/text-fields';
export type { AnswerTextField, TextEdits, TextFieldScope } from './free/text-fields';
export type { FaultScope, FreeSegment } from './free/faults';
export { DESIGN_LIMITS, designFaults, isSpaceAdvice } from './free/design-faults';
export { mendAnswer } from './free/mend';
export type { MendOptions } from './free/mend';
export { KEEP_CLEAR_LIMITS, keepClearFaults } from './free/keep-clear';
export { PANEL_TYPES, PANEL_TYPE_NAMES, readPanelType } from './free/panel-types';
export type { PanelType } from './free/panel-types';
export { SIZING_SHARE, readPanelSizing } from './free/panel-size';
export type { AxisSizing, PanelSizing } from './free/panel-size';
export { SHRINK_FLOOR, fitGroup, isTextFit, labelFit } from './areas/overflow';
export { COMPACT_HEIGHT } from './areas/compact';
export { AUTO_MOST } from './areas/tracks';

// Key frames first (ADR-010): the storyboard answer (key-frames/)
export { CAMERA_MOVES, FALLBACK_MOVES, HINT_MOVES, HINT_MOVE_FACTS, KEY_FRAME_LIMITS, KEY_VISUAL_ID, keyFrameHintSchema, keyVisualSchema, moveCombinationFaults, movePlay } from './key-frames/types';
export type { HintMove, KeyFrameHint, KeyVisual } from './key-frames/types';
export { hintTransitions, readKeyFramesAnswer } from './key-frames/read';
export type { KeyFramesRead } from './key-frames/read';
export { keyFrameFaults } from './key-frames/checks';
export { draftSheet, keyFramesSheet, SEEN_OPACITY } from './key-frames/sheet';
export type { KeyFrameRow, KeyFramesSheet, KeyVisualUse } from './key-frames/sheet';
export { BLOCK_GROUPS, buildingBlocks, elementBlockId, insideOf, templateBlockId } from './key-frames/blocks';
export type { BlockCopy, BlockGroup, BlockStill, BuildingBlock, ElementBlock, TemplateBlock } from './key-frames/blocks';
export { textVersionBase } from './areas/texts';
export { clickedPart, FRAME_PART_KINDS, frameParts, isSamePart, outerPart, partInAnswer, partPath, partsAt } from './key-frames/parts';
export type { FramePart, FramePartKind, FramePartRef, FramePartsSide, NoteOrigin } from './key-frames/parts';
export { partIsSame } from './key-frames/part-change';
export { assembleKeyFrames } from './key-frames/assemble';
export { NO_KEY_VISUAL } from './key-frames/read';
export type { KeyFramesAssembly } from './key-frames/assemble';
// `frameLabels` and `ChangeKind` are taken by frame-labels.ts and the variety report: the key-frame ones are exported under these names.
export { BOX_TOLERANCE, compareKeyFrames, FRACTION_TOLERANCE, fixedFrameDifferences, fixedFrameFaults, frameDifferences, frameLabels as keyFrameLabels, matchedElementId, STATE_TOLERANCE, writtenAlike } from './key-frames/compare';
export type { ChangeKind as KeyFrameChangeKind, CompareOptions as KeyFramesCompareOptions, FixedInput, FrameChange, FrameDifference, KeyFramesComparison, KeyFramesSide, KeyVisualChange } from './key-frames/compare';
export { fixedInputOf, keyFramesChanged, ignoredNotes, keyFramesUpdateRequest, notAppliedEntrySchema, noteOriginFaults, notesToCheck, splitUpdateAnswer, UPDATE_NOTE_SCOPES, updateNoteFaults, updateRequestFaults, withoutEngineMoves, inStoryWords } from './key-frames/update';
export type { EarlierNote, NotAppliedNote, UpdateNote, UpdateNoteScope, UpdateRequest } from './key-frames/update';
export { mergeUpdateAnswer } from './key-frames/merge';
export { withColourSlots } from './key-frames/colour-slots';
export { withKeptAnchors, writtenMoveInto } from './key-frames/moves';
export type { MergedUpdate } from './key-frames/merge';
// Runs of scenes (SS P5): scenes out of a storyboard, new ones in
export { keptSceneFits, newAnswerSceneId, sceneRunDrift, sceneRunOf } from './key-frames/scene-run';
export type { KeptSceneFit, RunJoint, RunScene, SceneRun } from './key-frames/scene-run';
export { tornScenes } from './key-frames/scene-run-draft';
export { mergeSceneRun, settleJoints } from './key-frames/scene-run-merge';
export { leftOutLine, sceneRunRequest, sceneRunRetryNote } from './key-frames/scene-run-request';
export type { LeftOutScene, SceneRunRequest } from './key-frames/scene-run-request';
export { withElementTones } from './key-frames/tones';
export { KEY_FRAMES_FIXTURES, KEY_FRAMES_UPDATE_FIXTURE } from './fixtures/key-frames';
export { DRAFT_UPDATE } from './fixtures/draft-update';
export { DRAFT_SCENES } from './fixtures/draft-scenes';
export type { KeyFramesFixture, KeyFramesUpdateFixture } from './fixtures/key-frames';
export { KEY_FRAMES_SCENES_FIXTURE } from './fixtures/key-frames-scenes';
export type { KeyFramesScenesFixture } from './fixtures/key-frames-scenes';
export { KEY_FRAMES_BLOCKS_FIXTURE } from './fixtures/key-frames-blocks';
export { KEY_FRAMES_VARIANTS_FIXTURE } from './fixtures/key-frames-variants';

// Frame areas (spec v3): a picture's areas, their roles and templates, checks (areas/)
export { AREA_LIMITS, AREA_NAME, AREA_ROLES, ARRANGEMENTS, DIAGRAMS, DIAGRAM_LINES } from './areas/types';
export type { AreaContents, AreaGridSpec, AreaRole, AreaShow, AreasSpec, AreaTrack, ArrangedContents, ArrangementName, FreeContents, ResolvedArea, ShareBox, SnapshotArea } from './areas/types';
export { ROLE_FACTS, areaRoleOf, readingOrder } from './areas/roles';
export type { RoleFacts } from './areas/roles';
export { AREA_TEMPLATES, AREA_TEMPLATE_NAMES } from './areas/templates';
export type { AreaTemplate, AreaTemplateName } from './areas/templates';
export { areaFaults } from './areas/checks';

// Texts changed by the author's hand (TE, ADR-024): steps laid over a stored project (text-edits/)
export { MAX_STEP_WORDS, TEXT_SIZE_RANGE, TEXT_TONES, WORD_FIELDS } from './text-edits/types';
export type { LetterPart, StatPart, TextBox, TextChange, TextChangeKind, TextStep, TextTone, WordField } from './text-edits/types';
export { bodySize, carriedTextSteps, isSizedStat, textFamily, withTextSteps, withTextStepsInAnswer } from './text-edits/apply';
export type { EditedStory } from './text-edits/apply';
export { MAX_TEXT_STEPS, partOf as statPartOf, withTextStep } from './text-edits/steps';
export { withTemplateLinks, wordsOf } from './text-edits/words';
export { textReach, wordsAreShared } from './text-edits/reach';
export { localBox, textPlace } from './text-edits/place';
export type { TextPlace } from './text-edits/place';
export type { TextReach } from './text-edits/reach';
export { bodyNeed, letterSize, textFits } from './text-edits/fit';
