import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent
} from "react";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { resolveApiAssetUrl } from "../lib/api";
import {
  buildHeroOverlayBackground,
  captureFirstFramePoster,
  cleanupHeroUpload,
  DEFAULT_HERO_DESKTOP_IMAGE_PATH,
  DEFAULT_HERO_VIDEO_PATH,
  DEFAULT_SITE_SETTINGS,
  formatFileSize,
  getAdminSiteSettings,
  getOrientationWarning,
  isValidHeroButtonLink,
  isValidHeroImageUrl,
  isValidHeroVideoUrl,
  readMediaDimensionsFromFile,
  resetSiteSettings,
  resolveHeroObjectPosition,
  updateSiteSettings,
  uploadHeroMediaFile,
  validateHeroImageFile,
  validateHeroPosterFile,
  validateHeroVideoFile
} from "../lib/db/siteSettings";
import { formatDateTimeIN } from "../lib/format";
import { MEDIA_URLS } from "../lib/media";
import type {
  AdminSiteSettings,
  HeroFocus,
  HeroMediaType,
  HeroResetScope
} from "../types";
import { FormField } from "./components/FormField";
import { useToast } from "./components/Toast";

const button =
  "inline-flex min-h-[40px] items-center justify-center rounded px-4 py-2 text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer";
const primary = `${button} bg-rust text-newsprint hover:bg-rustHover`;
const secondary = `${button} border border-ruleLine bg-newsprint text-ink hover:border-ink`;
const dangerBtn = `${button} border border-ruleLine bg-newsprint text-ink hover:border-rust hover:text-rust`;
const inputCls =
  "w-full rounded border border-ruleLine bg-newsprintWarm/60 px-3 py-2 text-xs text-ink focus:border-ink focus:outline-none disabled:opacity-60";
const cardCls = "rounded border border-ruleLine bg-newsprint";

type DeviceTarget = "desktop" | "mobile";

interface DeviceDraft {
  mediaType: HeroMediaType;
  focus: HeroFocus;
  videoUrl: string;
  videoFile: File | null;
  videoPreviewUrl: string | null;
  videoError: string | null;
  videoOrientationWarning: string | null;
  imageUrl: string;
  imageFile: File | null;
  imagePreviewUrl: string | null;
  imageError: string | null;
  imageOrientationWarning: string | null;
  posterFile: File | null;
  posterPreviewUrl: string | null;
  posterSource: "saved" | "custom" | "auto" | "none";
  posterRemoved: boolean;
  posterError: string | null;
  posterAutoHint: string | null;
  generatingPoster: boolean;
}

function emptyDraft(
  mediaType: HeroMediaType,
  focus: HeroFocus,
  videoUrl: string,
  imageUrl: string,
  hasSavedPoster: boolean
): DeviceDraft {
  return {
    mediaType,
    focus,
    videoUrl,
    videoFile: null,
    videoPreviewUrl: null,
    videoError: null,
    videoOrientationWarning: null,
    imageUrl,
    imageFile: null,
    imagePreviewUrl: null,
    imageError: null,
    imageOrientationWarning: null,
    posterFile: null,
    posterPreviewUrl: null,
    posterSource: hasSavedPoster ? "saved" : "none",
    posterRemoved: false,
    posterError: null,
    posterAutoHint: null,
    generatingPoster: false
  };
}

function revokeBlob(url: string | null | undefined) {
  if (url && url.startsWith("blob:")) {
    URL.revokeObjectURL(url);
  }
}

function resolvePreviewAsset(raw: string | null | undefined, kind: "video" | "image"): string | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("blob:")) return trimmed;
  if (kind === "video" && trimmed === DEFAULT_HERO_VIDEO_PATH) {
    return MEDIA_URLS.heroVideo;
  }
  if (trimmed.startsWith("/assets/")) return trimmed;
  return resolveApiAssetUrl(trimmed);
}

interface DeviceMediaCardProps {
  target: DeviceTarget;
  title: string;
  subtitle: string;
  draft: DeviceDraft;
  savedPosterUrl: string | null;
  disabled: boolean;
  busy: boolean;
  headerExtra?: React.ReactNode;
  onChange: (updater: (prev: DeviceDraft) => DeviceDraft) => void;
  onVideoPicked: (file: File | null) => void;
  onClearVideoFile: () => void;
  onImagePicked: (file: File | null) => void;
  onClearImageFile: () => void;
  onPosterPicked: (file: File | null) => void;
  onRemovePoster: () => void;
  previewMediaUrl: string | null;
  previewPosterUrl: string | null;
  previewObjectPosition: string;
  videoUrlError: string | null;
  imageUrlError: string | null;
  onPreviewOrientationDetected: (kind: "video" | "image", warning: string | null) => void;
}

function DeviceMediaCard({
  target,
  title,
  subtitle,
  draft,
  savedPosterUrl,
  disabled,
  busy,
  headerExtra,
  onChange,
  onVideoPicked,
  onClearVideoFile,
  onImagePicked,
  onClearImageFile,
  onPosterPicked,
  onRemovePoster,
  previewMediaUrl,
  previewPosterUrl,
  previewObjectPosition,
  videoUrlError,
  imageUrlError,
  onPreviewOrientationDetected
}: DeviceMediaCardProps) {
  const videoInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const posterInputRef = useRef<HTMLInputElement>(null);
  const [draggingVideo, setDraggingVideo] = useState(false);
  const [draggingImage, setDraggingImage] = useState(false);
  const [previewBroken, setPreviewBroken] = useState(false);

  useEffect(() => {
    setPreviewBroken(false);
  }, [previewMediaUrl, draft.mediaType]);

  const isMobile = target === "mobile";
  const videoSpecNote = isMobile
    ? "Portrait 9:16, 1080 × 1920, MP4 or WebM, max 15 MB"
    : "Landscape 16:9, 1920 × 1080, MP4 or WebM, max 25 MB";
  const imageSpecNote = isMobile
    ? "Portrait 9:16, 1080 × 1920 px (or 4:5, 1080 × 1350), WebP/JPG, max 3 MB"
    : "Recommended 2172 × 724 px (3:1) or 1920 × 1080 px (16:9), WebP/JPG/PNG, max 5 MB";
  const posterSpecNote = isMobile
    ? "Optional portrait poster while video loads (JPG, PNG, or WebP, max 3 MB)"
    : "Optional landscape poster while video loads (JPG, PNG, or WebP, max 5 MB)";

  const orientationWarning =
    draft.mediaType === "image"
      ? draft.imageOrientationWarning
      : draft.videoOrientationWarning;

  const activePosterPreview =
    draft.posterPreviewUrl || (!draft.posterRemoved ? savedPosterUrl : null);

  return (
    <section className={`${cardCls} p-5 space-y-4`}>
      <div className="space-y-2 border-b border-ruleLine pb-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-serif text-xl text-ink">{title}</h2>
            <p className="mt-0.5 text-[11px] text-inkMuted">{subtitle}</p>
          </div>
        </div>
        {headerExtra}
      </div>

      <fieldset
        disabled={disabled || busy}
        className={`space-y-5 transition-opacity ${disabled ? "opacity-50" : ""}`}
      >
        {/* Media type toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-medium text-ink">Media type</span>
          <div className="inline-flex rounded border border-ruleLine bg-newsprintWarm p-1 text-[11px]">
            {(["video", "image"] as HeroMediaType[]).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => onChange((prev) => ({ ...prev, mediaType: type }))}
                className={`rounded px-3 py-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed ${
                  draft.mediaType === type
                    ? "bg-ink text-newsprint font-medium"
                    : "text-inkMuted hover:text-ink"
                }`}
              >
                {type === "video" ? "Video" : "Image only"}
              </button>
            ))}
          </div>
        </div>

        {/* Video Controls */}
        {draft.mediaType === "video" ? (
          <div className="space-y-4">
            <div>
              <label
                htmlFor={`${target}-hero-video-file`}
                className="mb-1.5 block text-xs font-medium text-ink"
              >
                Upload {isMobile ? "mobile" : "desktop"} video
              </label>
              <div
                onDragOver={(e: DragEvent<HTMLDivElement>) => {
                  e.preventDefault();
                  if (!disabled && !busy) setDraggingVideo(true);
                }}
                onDragLeave={() => setDraggingVideo(false)}
                onDrop={(e: DragEvent<HTMLDivElement>) => {
                  e.preventDefault();
                  setDraggingVideo(false);
                  if (disabled || busy) return;
                  onVideoPicked(e.dataTransfer.files?.[0] || null);
                }}
                className={`rounded border-2 border-dashed p-4 text-center transition-colors ${
                  draggingVideo
                    ? "border-rust bg-rust/5"
                    : "border-ruleLine bg-newsprintWarm/50 hover:border-ink/60"
                }`}
              >
                <input
                  ref={videoInputRef}
                  id={`${target}-hero-video-file`}
                  type="file"
                  accept="video/mp4,video/webm,.mp4,.webm"
                  className="sr-only"
                  onChange={(e) => {
                    onVideoPicked(e.currentTarget.files?.[0] || null);
                    e.currentTarget.value = "";
                  }}
                />
                <p className="text-xs font-medium text-ink">
                  Drag and drop an MP4 or WebM file here
                </p>
                <p className="mt-1 text-[11px] text-inkMuted">{videoSpecNote}</p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    className={secondary}
                  >
                    Choose video file
                  </button>
                  {draft.videoFile && (
                    <button
                      type="button"
                      onClick={onClearVideoFile}
                      className="text-xs text-inkMuted underline hover:text-ink cursor-pointer"
                    >
                      Remove selected file
                    </button>
                  )}
                </div>
                {draft.videoFile && (
                  <div className="mt-3 rounded border border-ruleLine bg-newsprint px-3 py-2 text-left text-[11px]">
                    <p className="truncate font-medium text-ink">{draft.videoFile.name}</p>
                    <p className="text-inkMuted">
                      {formatFileSize(draft.videoFile.size)} · Ready to upload on Save
                    </p>
                  </div>
                )}
              </div>
              {draft.videoError && (
                <p role="alert" className="mt-1.5 text-xs text-[#8A3912]">
                  {draft.videoError}
                </p>
              )}
            </div>

            <FormField
              label="Or paste direct https video URL"
              htmlFor={`${target}-hero-video-url`}
              hint={
                draft.videoFile
                  ? "Clear the selected video file above to use a direct URL instead."
                  : isMobile
                    ? "https:// link ending in .mp4 or .webm."
                    : "https:// link ending in .mp4 or .webm (or /assets/hero-loop.mp4)."
              }
              error={!draft.videoFile ? videoUrlError : null}
            >
              <input
                id={`${target}-hero-video-url`}
                type="text"
                inputMode="url"
                disabled={disabled || busy || Boolean(draft.videoFile)}
                placeholder={
                  isMobile
                    ? "https://cdn.example.com/hero-mobile.mp4"
                    : "https://cdn.example.com/hero-desktop.mp4"
                }
                className={inputCls}
                value={draft.videoUrl}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    videoUrl: e.target.value,
                    videoError: null,
                    videoOrientationWarning: null
                  }))
                }
              />
            </FormField>

            {/* Optional poster image */}
            <div className="space-y-2 border-t border-ruleLine pt-4">
              <label
                htmlFor={`${target}-hero-poster-file`}
                className="block text-xs font-medium text-ink"
              >
                Poster image (optional)
              </label>
              <p className="text-[11px] text-inkMuted">{posterSpecNote}</p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={posterInputRef}
                  id={`${target}-hero-poster-file`}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    onPosterPicked(e.currentTarget.files?.[0] || null);
                    e.currentTarget.value = "";
                  }}
                />
                <button
                  type="button"
                  onClick={() => posterInputRef.current?.click()}
                  className={secondary}
                >
                  Upload poster image
                </button>
                {activePosterPreview && (
                  <button
                    type="button"
                    onClick={onRemovePoster}
                    className="text-xs text-inkMuted underline hover:text-rust cursor-pointer"
                  >
                    Remove poster
                  </button>
                )}
                {draft.generatingPoster && (
                  <span className="text-[11px] text-inkMuted">
                    Generating poster from first frame…
                  </span>
                )}
              </div>

              {activePosterPreview && (
                <div className="flex items-center gap-3 rounded border border-ruleLine bg-newsprintWarm/50 p-2.5">
                  <img
                    src={activePosterPreview}
                    alt={`${title} poster thumbnail`}
                    className="h-12 w-20 shrink-0 rounded border border-ruleLine object-cover"
                  />
                  <div className="text-[11px]">
                    <p className="font-medium text-ink">
                      {draft.posterSource === "auto"
                        ? "Auto-generated from first frame"
                        : draft.posterSource === "custom"
                          ? draft.posterFile?.name || "Custom poster selected"
                          : "Saved poster image"}
                    </p>
                    <p className="text-inkMuted">
                      {draft.posterSource === "saved"
                        ? "Active on the live home page"
                        : "Uploads when you click Save changes"}
                    </p>
                  </div>
                </div>
              )}

              {draft.posterAutoHint && (
                <p className="text-[11px] text-inkMuted">{draft.posterAutoHint}</p>
              )}
              {draft.posterError && (
                <p role="alert" className="text-xs text-[#8A3912]">
                  {draft.posterError}
                </p>
              )}
            </div>
          </div>
        ) : (
          /* Image Controls */
          <div className="space-y-4">
            <div>
              <label
                htmlFor={`${target}-hero-image-file`}
                className="mb-1.5 block text-xs font-medium text-ink"
              >
                Upload {isMobile ? "mobile" : "desktop"} image
              </label>
              <div
                onDragOver={(e: DragEvent<HTMLDivElement>) => {
                  e.preventDefault();
                  if (!disabled && !busy) setDraggingImage(true);
                }}
                onDragLeave={() => setDraggingImage(false)}
                onDrop={(e: DragEvent<HTMLDivElement>) => {
                  e.preventDefault();
                  setDraggingImage(false);
                  if (disabled || busy) return;
                  onImagePicked(e.dataTransfer.files?.[0] || null);
                }}
                className={`rounded border-2 border-dashed p-4 text-center transition-colors ${
                  draggingImage
                    ? "border-rust bg-rust/5"
                    : "border-ruleLine bg-newsprintWarm/50 hover:border-ink/60"
                }`}
              >
                <input
                  ref={imageInputRef}
                  id={`${target}-hero-image-file`}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  className="sr-only"
                  onChange={(e) => {
                    onImagePicked(e.currentTarget.files?.[0] || null);
                    e.currentTarget.value = "";
                  }}
                />
                <p className="text-xs font-medium text-ink">
                  Drag and drop a WebP, JPG, or PNG image here
                </p>
                <p className="mt-1 text-[11px] text-inkMuted">{imageSpecNote}</p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className={secondary}
                  >
                    Choose image file
                  </button>
                  {draft.imageFile && (
                    <button
                      type="button"
                      onClick={onClearImageFile}
                      className="text-xs text-inkMuted underline hover:text-ink cursor-pointer"
                    >
                      Remove selected file
                    </button>
                  )}
                </div>
                {draft.imageFile && (
                  <div className="mt-3 rounded border border-ruleLine bg-newsprint px-3 py-2 text-left text-[11px]">
                    <p className="truncate font-medium text-ink">{draft.imageFile.name}</p>
                    <p className="text-inkMuted">
                      {formatFileSize(draft.imageFile.size)} · Ready to upload on Save
                    </p>
                  </div>
                )}
              </div>
              {draft.imageError && (
                <p role="alert" className="mt-1.5 text-xs text-[#8A3912]">
                  {draft.imageError}
                </p>
              )}
            </div>

            <FormField
              label="Or paste image URL"
              htmlFor={`${target}-hero-image-url`}
              hint={
                draft.imageFile
                  ? "Clear the selected image file above to use a direct URL instead."
                  : isMobile
                    ? "https:// image link."
                    : `https:// image link or built-in ${DEFAULT_HERO_DESKTOP_IMAGE_PATH}.`
              }
              error={!draft.imageFile ? imageUrlError : null}
            >
              <input
                id={`${target}-hero-image-url`}
                type="text"
                inputMode="url"
                disabled={disabled || busy || Boolean(draft.imageFile)}
                placeholder={
                  isMobile
                    ? "https://cdn.example.com/hero-mobile.webp"
                    : DEFAULT_HERO_DESKTOP_IMAGE_PATH
                }
                className={inputCls}
                value={draft.imageUrl}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    imageUrl: e.target.value,
                    imageError: null,
                    imageOrientationWarning: null
                  }))
                }
              />
            </FormField>
          </div>
        )}

        {/* Non-blocking orientation warning */}
        {orientationWarning && (
          <div
            role="status"
            className="rounded border border-[#DFC09C] bg-[#F7EAD9] px-3 py-2 text-[11px] text-[#8A3912]"
          >
            {orientationWarning}
          </div>
        )}

        {/* Focus / object-position control */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="block text-xs font-medium text-ink">Image focus</span>
            <span className="text-[11px] text-inkMuted">
              Controls which side stays visible when cropped.
            </span>
          </div>
          <div className="inline-flex rounded border border-ruleLine bg-newsprintWarm p-1 text-[11px]">
            {(["left", "center", "right"] as HeroFocus[]).map((focus) => (
              <button
                key={focus}
                type="button"
                onClick={() => onChange((prev) => ({ ...prev, focus }))}
                className={`rounded px-3 py-1.5 capitalize transition-colors cursor-pointer disabled:cursor-not-allowed ${
                  draft.focus === focus
                    ? "bg-ink text-newsprint font-medium"
                    : "text-inkMuted hover:text-ink"
                }`}
              >
                {focus}
              </button>
            ))}
          </div>
        </div>

        {/* Embedded per-card preview */}
        <div className="space-y-2 border-t border-ruleLine pt-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium uppercase tracking-wider text-inkMuted">
              {isMobile ? "Mobile preview" : "Desktop preview"}
            </p>
            <p className="text-[10px] text-inkMuted">
              object-position: {previewObjectPosition}
            </p>
          </div>

          <div className="flex justify-center rounded border border-ruleLine bg-newsprintWarm p-3">
            <div
              className={`relative overflow-hidden rounded border border-ruleLine bg-[#1c1c1c] ${
                isMobile ? "aspect-[9/16] w-full max-w-[190px]" : "aspect-[16/7] w-full"
              }`}
            >
              {previewMediaUrl && !previewBroken ? (
                draft.mediaType === "image" ? (
                  <img
                    src={previewMediaUrl}
                    alt={`${title} preview`}
                    style={{ objectPosition: previewObjectPosition }}
                    className="absolute inset-0 h-full w-full object-cover"
                    onError={() => setPreviewBroken(true)}
                    onLoad={(e) => {
                      const el = e.currentTarget;
                      onPreviewOrientationDetected(
                        "image",
                        getOrientationWarning(el.naturalWidth, el.naturalHeight, target, "image")
                      );
                    }}
                  />
                ) : (
                  <video
                    key={previewMediaUrl}
                    src={previewMediaUrl}
                    poster={previewPosterUrl || undefined}
                    style={{ objectPosition: previewObjectPosition }}
                    autoPlay
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    className="absolute inset-0 h-full w-full object-cover"
                    onError={() => setPreviewBroken(true)}
                    onLoadedMetadata={(e) => {
                      const el = e.currentTarget;
                      onPreviewOrientationDetected(
                        "video",
                        getOrientationWarning(el.videoWidth, el.videoHeight, target, "video")
                      );
                    }}
                  />
                )
              ) : (
                <div className="absolute inset-0 flex items-center justify-center px-4 text-center text-[11px] text-white/75">
                  {previewBroken
                    ? previewMediaUrl === DEFAULT_HERO_DESKTOP_IMAGE_PATH
                      ? `Copy hero-desktop.webp into frontend/public/assets/ or upload an image above.`
                      : "Could not load this media preview. Check the URL or upload a file."
                    : disabled
                      ? "Using desktop media on mobile."
                      : `No ${draft.mediaType} selected yet.`}
                </div>
              )}
            </div>
          </div>
        </div>
      </fieldset>
    </section>
  );
}

export function HeroSettingsPage() {
  const { showToast } = useToast();

  const [saved, setSaved] = useState<AdminSiteSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [desktop, setDesktop] = useState<DeviceDraft>(() =>
    emptyDraft("video", "right", DEFAULT_HERO_VIDEO_PATH, DEFAULT_HERO_DESKTOP_IMAGE_PATH, false)
  );
  const [mobile, setMobile] = useState<DeviceDraft>(() =>
    emptyDraft("video", "center", "", "", false)
  );
  const [mobileUseDesktop, setMobileUseDesktop] = useState(true);
  const [overlayStrength, setOverlayStrength] = useState(55);
  const [headline, setHeadline] = useState(DEFAULT_SITE_SETTINGS.hero_headline);
  const [buttonText, setButtonText] = useState(DEFAULT_SITE_SETTINGS.hero_button_text);
  const [buttonLink, setButtonLink] = useState(DEFAULT_SITE_SETTINGS.hero_button_link);

  const [previewMode, setPreviewMode] = useState<DeviceTarget>("desktop");
  const [topPreviewBroken, setTopPreviewBroken] = useState(false);

  const [saving, setSaving] = useState(false);
  const [uploadStage, setUploadStage] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [resetScope, setResetScope] = useState<HeroResetScope | null>(null);
  const [resetting, setResetting] = useState(false);

  const selectionSeqRef = useRef({ desktop: 0, mobile: 0 });
  const blobTrackerRef = useRef<Set<string>>(new Set());

  const trackBlob = (url: string) => {
    blobTrackerRef.current.add(url);
    return url;
  };
  const releaseBlob = (url: string | null | undefined) => {
    if (url && url.startsWith("blob:")) {
      revokeBlob(url);
      blobTrackerRef.current.delete(url);
    }
  };

  useEffect(() => {
    const tracker = blobTrackerRef.current;
    return () => {
      tracker.forEach((url) => URL.revokeObjectURL(url));
      tracker.clear();
    };
  }, []);

  const applySavedToDraft = useCallback((settings: AdminSiteSettings) => {
    blobTrackerRef.current.forEach((url) => URL.revokeObjectURL(url));
    blobTrackerRef.current.clear();

    setSaved(settings);
    setDesktop(
      emptyDraft(
        settings.hero_desktop_media_type,
        settings.hero_desktop_focus,
        settings.hero_desktop_video_url || settings.hero_video_url || settings.default_video_url,
        settings.hero_desktop_image_url || settings.default_desktop_image_url,
        Boolean(settings.hero_desktop_poster_url || settings.hero_video_poster_url)
      )
    );
    setMobile(
      emptyDraft(
        settings.hero_mobile_media_type,
        settings.hero_mobile_focus,
        settings.hero_mobile_video_url || "",
        settings.hero_mobile_image_url || "",
        Boolean(settings.hero_mobile_poster_url)
      )
    );
    setMobileUseDesktop(settings.hero_mobile_use_desktop);
    setOverlayStrength(settings.hero_overlay_strength);
    setHeadline(settings.hero_headline);
    setButtonText(settings.hero_button_text);
    setButtonLink(settings.hero_button_link);
    setTopPreviewBroken(false);
  }, []);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await getAdminSiteSettings();
      applySavedToDraft(data);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Could not load home page hero settings."
      );
    } finally {
      setLoading(false);
    }
  }, [applySavedToDraft]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const setDraftFor = (
    target: DeviceTarget,
    updater: (prev: DeviceDraft) => DeviceDraft
  ) => {
    if (target === "desktop") setDesktop(updater);
    else setMobile(updater);
  };

  const handleVideoPicked = async (target: DeviceTarget, file: File | null) => {
    if (!file) return;
    const err = validateHeroVideoFile(file, target);
    if (err) {
      setDraftFor(target, (prev) => ({ ...prev, videoError: err }));
      showToast(err, "error");
      return;
    }

    const seq = ++selectionSeqRef.current[target];
    const currentDraft = target === "desktop" ? desktop : mobile;
    releaseBlob(currentDraft.videoPreviewUrl);
    const objectUrl = trackBlob(URL.createObjectURL(file));

    setDraftFor(target, (prev) => ({
      ...prev,
      videoFile: file,
      videoPreviewUrl: objectUrl,
      videoError: null,
      videoOrientationWarning: null,
      posterAutoHint: null,
      posterError: null
    }));

    // Check orientation (warn only — never block)
    const dims = await readMediaDimensionsFromFile(file, "video");
    if (seq !== selectionSeqRef.current[target]) return;
    if (dims) {
      setDraftFor(target, (prev) => ({
        ...prev,
        videoOrientationWarning: getOrientationWarning(dims.width, dims.height, target, "video")
      }));
    }

    // Auto-generate poster from first frame unless admin picked a custom poster
    const latest = target === "desktop" ? desktop : mobile;
    if (latest.posterSource !== "custom") {
      setDraftFor(target, (prev) => ({ ...prev, generatingPoster: true }));
      const generated = await captureFirstFramePoster(file);
      if (seq !== selectionSeqRef.current[target]) return;
      if (generated) {
        const posterUrl = trackBlob(URL.createObjectURL(generated));
        setDraftFor(target, (prev) => {
          if (prev.posterSource === "custom") return { ...prev, generatingPoster: false };
          releaseBlob(prev.posterPreviewUrl);
          return {
            ...prev,
            generatingPoster: false,
            posterFile: generated,
            posterPreviewUrl: posterUrl,
            posterSource: "auto",
            posterRemoved: false
          };
        });
      } else {
        setDraftFor(target, (prev) => ({
          ...prev,
          generatingPoster: false,
          posterAutoHint:
            "Could not auto-generate a poster from this video — you can upload one below."
        }));
      }
    }
  };

  const handleClearVideoFile = (target: DeviceTarget) => {
    selectionSeqRef.current[target] += 1;
    const hasSavedPoster =
      target === "desktop"
        ? Boolean(saved?.hero_desktop_poster_url || saved?.hero_video_poster_url)
        : Boolean(saved?.hero_mobile_poster_url);

    setDraftFor(target, (prev) => {
      releaseBlob(prev.videoPreviewUrl);
      if (prev.posterSource === "auto") {
        releaseBlob(prev.posterPreviewUrl);
      }
      return {
        ...prev,
        videoFile: null,
        videoPreviewUrl: null,
        videoError: null,
        videoOrientationWarning: null,
        posterAutoHint: null,
        generatingPoster: false,
        ...(prev.posterSource === "auto"
          ? {
              posterFile: null,
              posterPreviewUrl: null,
              posterSource: hasSavedPoster && !prev.posterRemoved ? "saved" : "none"
            }
          : {})
      };
    });
  };

  const handleImagePicked = async (target: DeviceTarget, file: File | null) => {
    if (!file) return;
    const err = validateHeroImageFile(file, target);
    if (err) {
      setDraftFor(target, (prev) => ({ ...prev, imageError: err }));
      showToast(err, "error");
      return;
    }

    const seq = ++selectionSeqRef.current[target];
    const currentDraft = target === "desktop" ? desktop : mobile;
    releaseBlob(currentDraft.imagePreviewUrl);
    const objectUrl = trackBlob(URL.createObjectURL(file));

    setDraftFor(target, (prev) => ({
      ...prev,
      imageFile: file,
      imagePreviewUrl: objectUrl,
      imageError: null,
      imageOrientationWarning: null
    }));

    const dims = await readMediaDimensionsFromFile(file, "image");
    if (seq !== selectionSeqRef.current[target]) return;
    if (dims) {
      setDraftFor(target, (prev) => ({
        ...prev,
        imageOrientationWarning: getOrientationWarning(dims.width, dims.height, target, "image")
      }));
    }
  };

  const handleClearImageFile = (target: DeviceTarget) => {
    selectionSeqRef.current[target] += 1;
    setDraftFor(target, (prev) => {
      releaseBlob(prev.imagePreviewUrl);
      return {
        ...prev,
        imageFile: null,
        imagePreviewUrl: null,
        imageError: null,
        imageOrientationWarning: null
      };
    });
  };

  const handlePosterPicked = (target: DeviceTarget, file: File | null) => {
    if (!file) return;
    const err = validateHeroPosterFile(file, target);
    if (err) {
      setDraftFor(target, (prev) => ({ ...prev, posterError: err }));
      showToast(err, "error");
      return;
    }
    const objectUrl = trackBlob(URL.createObjectURL(file));
    setDraftFor(target, (prev) => {
      releaseBlob(prev.posterPreviewUrl);
      return {
        ...prev,
        posterFile: file,
        posterPreviewUrl: objectUrl,
        posterSource: "custom",
        posterRemoved: false,
        posterError: null,
        posterAutoHint: null
      };
    });
  };

  const handleRemovePoster = (target: DeviceTarget) => {
    setDraftFor(target, (prev) => {
      releaseBlob(prev.posterPreviewUrl);
      return {
        ...prev,
        posterFile: null,
        posterPreviewUrl: null,
        posterSource: "none",
        posterRemoved: true,
        posterError: null,
        posterAutoHint: null
      };
    });
  };

  // URL validations
  const desktopVideoUrlError = useMemo(() => {
    if (desktop.videoFile) return null;
    const trimmed = desktop.videoUrl.trim();
    if (!trimmed) return "Choose a video file or enter an https .mp4/.webm URL.";
    return isValidHeroVideoUrl(trimmed)
      ? null
      : "Enter a valid https:// link ending in .mp4 or .webm.";
  }, [desktop.videoFile, desktop.videoUrl]);

  const desktopImageUrlError = useMemo(() => {
    if (desktop.imageFile) return null;
    const trimmed = desktop.imageUrl.trim();
    if (!trimmed) return "Choose an image file or enter an https image URL.";
    return isValidHeroImageUrl(trimmed)
      ? null
      : "Enter a valid https:// image link (or /assets/hero-desktop.webp).";
  }, [desktop.imageFile, desktop.imageUrl]);

  const mobileVideoUrlError = useMemo(() => {
    if (mobileUseDesktop || mobile.videoFile) return null;
    const trimmed = mobile.videoUrl.trim();
    if (!trimmed) return "Choose a mobile video or turn on 'Use desktop media on mobile too'.";
    return isValidHeroVideoUrl(trimmed)
      ? null
      : "Enter a valid https:// link ending in .mp4 or .webm.";
  }, [mobileUseDesktop, mobile.videoFile, mobile.videoUrl]);

  const mobileImageUrlError = useMemo(() => {
    if (mobileUseDesktop || mobile.imageFile) return null;
    const trimmed = mobile.imageUrl.trim();
    if (!trimmed) return "Choose a mobile image or turn on 'Use desktop media on mobile too'.";
    return isValidHeroImageUrl(trimmed) ? null : "Enter a valid https:// image link.";
  }, [mobileUseDesktop, mobile.imageFile, mobile.imageUrl]);

  const headlineClean = headline.replace(/\r\n?/g, "\n").trim();
  const headlineError = !headlineClean
    ? "Headline text is required."
    : headlineClean.length > 120
      ? "Headline must be 120 characters or fewer."
      : null;

  const buttonTextClean = buttonText.trim();
  const buttonTextError = !buttonTextClean
    ? "Button text is required."
    : buttonTextClean.length > 40
      ? "Button text must be 40 characters or fewer."
      : null;

  const buttonLinkClean = buttonLink.trim();
  const buttonLinkError = !buttonLinkClean
    ? "Button link is required."
    : !isValidHeroButtonLink(buttonLinkClean)
      ? "Button link must start with / (internal path) or https://."
      : null;

  const desktopValid =
    desktop.mediaType === "video"
      ? Boolean(desktop.videoFile ? !desktop.videoError : !desktopVideoUrlError)
      : Boolean(desktop.imageFile ? !desktop.imageError : !desktopImageUrlError);

  const mobileValid = mobileUseDesktop
    ? true
    : mobile.mediaType === "video"
      ? Boolean(mobile.videoFile ? !mobile.videoError : !mobileVideoUrlError)
      : Boolean(mobile.imageFile ? !mobile.imageError : !mobileImageUrlError);

  const isDirty = useMemo(() => {
    if (!saved) return false;
    return (
      desktop.mediaType !== saved.hero_desktop_media_type ||
      desktop.focus !== saved.hero_desktop_focus ||
      Boolean(desktop.videoFile) ||
      Boolean(desktop.imageFile) ||
      Boolean(desktop.posterFile) ||
      desktop.posterRemoved ||
      desktop.videoUrl.trim() !==
        (saved.hero_desktop_video_url || saved.hero_video_url || saved.default_video_url).trim() ||
      desktop.imageUrl.trim() !== (saved.hero_desktop_image_url || "").trim() ||
      mobileUseDesktop !== saved.hero_mobile_use_desktop ||
      mobile.mediaType !== saved.hero_mobile_media_type ||
      mobile.focus !== saved.hero_mobile_focus ||
      Boolean(mobile.videoFile) ||
      Boolean(mobile.imageFile) ||
      Boolean(mobile.posterFile) ||
      mobile.posterRemoved ||
      mobile.videoUrl.trim() !== (saved.hero_mobile_video_url || "").trim() ||
      mobile.imageUrl.trim() !== (saved.hero_mobile_image_url || "").trim() ||
      overlayStrength !== saved.hero_overlay_strength ||
      headlineClean !== saved.hero_headline.trim() ||
      buttonTextClean !== saved.hero_button_text.trim() ||
      buttonLinkClean !== saved.hero_button_link.trim()
    );
  }, [
    saved,
    desktop,
    mobile,
    mobileUseDesktop,
    overlayStrength,
    headlineClean,
    buttonTextClean,
    buttonLinkClean
  ]);

  const canSave =
    Boolean(saved) &&
    !loading &&
    !saving &&
    !resetting &&
    isDirty &&
    desktopValid &&
    mobileValid &&
    !desktop.posterError &&
    !mobile.posterError &&
    !headlineError &&
    !buttonTextError &&
    !buttonLinkError;

  // Resolved previews
  const savedDesktopPoster =
    saved?.hero_desktop_poster_url || saved?.hero_video_poster_url || null;
  const savedMobilePoster = saved?.hero_mobile_poster_url || null;

  const desktopPreviewMedia =
    desktop.mediaType === "image"
      ? desktop.imagePreviewUrl || resolvePreviewAsset(desktop.imageUrl, "image")
      : desktop.videoPreviewUrl || resolvePreviewAsset(desktop.videoUrl, "video");
  const desktopPreviewPoster =
    desktop.posterPreviewUrl ||
    (!desktop.posterRemoved ? resolvePreviewAsset(savedDesktopPoster, "image") : null);
  const desktopObjectPos = resolveHeroObjectPosition(desktop.focus, {
    isMobile: false,
    reusingDesktopImage: false
  });

  const mobilePreviewMedia =
    mobile.mediaType === "image"
      ? mobile.imagePreviewUrl || resolvePreviewAsset(mobile.imageUrl, "image")
      : mobile.videoPreviewUrl || resolvePreviewAsset(mobile.videoUrl, "video");
  const mobilePreviewPoster =
    mobile.posterPreviewUrl ||
    (!mobile.posterRemoved ? resolvePreviewAsset(savedMobilePoster, "image") : null);
  const mobileOwnObjectPos = resolveHeroObjectPosition(mobile.focus, {
    isMobile: true,
    reusingDesktopImage: false
  });

  // Top bar "Preview as: Desktop | Mobile" state
  const topShowsMobile = previewMode === "mobile";
  const topUsesDesktopFallback = !topShowsMobile || mobileUseDesktop;
  const topMediaType = topUsesDesktopFallback ? desktop.mediaType : mobile.mediaType;
  const topMediaUrl = topUsesDesktopFallback ? desktopPreviewMedia : mobilePreviewMedia;
  const topPosterUrl = topUsesDesktopFallback ? desktopPreviewPoster : mobilePreviewPoster;
  const topObjectPosition = topUsesDesktopFallback
    ? resolveHeroObjectPosition(desktop.focus, {
        isMobile: topShowsMobile,
        reusingDesktopImage: topShowsMobile && desktop.mediaType === "image"
      })
    : mobileOwnObjectPos;
  const topOverlayBg = buildHeroOverlayBackground(overlayStrength, topShowsMobile);

  useEffect(() => {
    setTopPreviewBroken(false);
  }, [topMediaUrl, topMediaType, previewMode]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSave || !saved) return;

    setSaving(true);
    setUploadProgress(0);
    setUploadStage(null);

    const uploadedPublicIds: string[] = [];

    try {
      // Desktop media uploads
      let nextDesktopVideoUrl = desktop.videoUrl.trim() || saved.default_video_url;
      let nextDesktopVideoPid: string | null | undefined = undefined;
      if (desktop.videoFile) {
        setUploadStage("Uploading desktop video…");
        setUploadProgress(0);
        const res = await uploadHeroMediaFile(
          desktop.videoFile,
          "video",
          (pct) => setUploadProgress(pct),
          { target: "desktop", slot: "video" }
        );
        uploadedPublicIds.push(res.publicId);
        nextDesktopVideoUrl = res.url;
        nextDesktopVideoPid = res.publicId;
      } else if (nextDesktopVideoUrl !== (saved.hero_desktop_video_url || saved.hero_video_url)) {
        nextDesktopVideoPid = null;
      }

      let nextDesktopImageUrl: string | null = desktop.imageUrl.trim() || null;
      let nextDesktopImagePid: string | null | undefined = undefined;
      if (desktop.imageFile) {
        setUploadStage("Uploading desktop image…");
        setUploadProgress(0);
        const res = await uploadHeroMediaFile(
          desktop.imageFile,
          "image",
          (pct) => setUploadProgress(pct),
          { target: "desktop", slot: "image" }
        );
        uploadedPublicIds.push(res.publicId);
        nextDesktopImageUrl = res.url;
        nextDesktopImagePid = res.publicId;
      } else if ((nextDesktopImageUrl || "") !== (saved.hero_desktop_image_url || "")) {
        nextDesktopImagePid = null;
      }

      let nextDesktopPosterUrl: string | null | undefined = undefined;
      let nextDesktopPosterPid: string | null | undefined = undefined;
      if (desktop.posterFile) {
        setUploadStage(
          desktop.posterSource === "auto"
            ? "Uploading desktop auto-poster…"
            : "Uploading desktop poster…"
        );
        setUploadProgress(0);
        const res = await uploadHeroMediaFile(
          desktop.posterFile,
          "image",
          (pct) => setUploadProgress(pct),
          { target: "desktop", slot: "poster" }
        );
        uploadedPublicIds.push(res.publicId);
        nextDesktopPosterUrl = res.url;
        nextDesktopPosterPid = res.publicId;
      } else if (desktop.posterRemoved) {
        nextDesktopPosterUrl = null;
        nextDesktopPosterPid = null;
      }

      // Mobile media uploads (only if not reusing desktop OR user picked files)
      let nextMobileVideoUrl: string | null = mobile.videoUrl.trim() || null;
      let nextMobileVideoPid: string | null | undefined = undefined;
      if (!mobileUseDesktop && mobile.videoFile) {
        setUploadStage("Uploading mobile video…");
        setUploadProgress(0);
        const res = await uploadHeroMediaFile(
          mobile.videoFile,
          "video",
          (pct) => setUploadProgress(pct),
          { target: "mobile", slot: "video" }
        );
        uploadedPublicIds.push(res.publicId);
        nextMobileVideoUrl = res.url;
        nextMobileVideoPid = res.publicId;
      } else if ((nextMobileVideoUrl || "") !== (saved.hero_mobile_video_url || "")) {
        nextMobileVideoPid = null;
      }

      let nextMobileImageUrl: string | null = mobile.imageUrl.trim() || null;
      let nextMobileImagePid: string | null | undefined = undefined;
      if (!mobileUseDesktop && mobile.imageFile) {
        setUploadStage("Uploading mobile image…");
        setUploadProgress(0);
        const res = await uploadHeroMediaFile(
          mobile.imageFile,
          "image",
          (pct) => setUploadProgress(pct),
          { target: "mobile", slot: "image" }
        );
        uploadedPublicIds.push(res.publicId);
        nextMobileImageUrl = res.url;
        nextMobileImagePid = res.publicId;
      } else if ((nextMobileImageUrl || "") !== (saved.hero_mobile_image_url || "")) {
        nextMobileImagePid = null;
      }

      let nextMobilePosterUrl: string | null | undefined = undefined;
      let nextMobilePosterPid: string | null | undefined = undefined;
      if (!mobileUseDesktop && mobile.posterFile) {
        setUploadStage(
          mobile.posterSource === "auto"
            ? "Uploading mobile auto-poster…"
            : "Uploading mobile poster…"
        );
        setUploadProgress(0);
        const res = await uploadHeroMediaFile(
          mobile.posterFile,
          "image",
          (pct) => setUploadProgress(pct),
          { target: "mobile", slot: "poster" }
        );
        uploadedPublicIds.push(res.publicId);
        nextMobilePosterUrl = res.url;
        nextMobilePosterPid = res.publicId;
      } else if (mobile.posterRemoved) {
        nextMobilePosterUrl = null;
        nextMobilePosterPid = null;
      }

      setUploadStage("Saving settings…");
      setUploadProgress(100);

      const updated = await updateSiteSettings({
        hero_desktop_media_type: desktop.mediaType,
        hero_desktop_video_url: nextDesktopVideoUrl,
        ...(nextDesktopVideoPid !== undefined
          ? { hero_desktop_video_public_id: nextDesktopVideoPid }
          : {}),
        hero_desktop_image_url: nextDesktopImageUrl,
        ...(nextDesktopImagePid !== undefined
          ? { hero_desktop_image_public_id: nextDesktopImagePid }
          : {}),
        ...(nextDesktopPosterUrl !== undefined
          ? { hero_desktop_poster_url: nextDesktopPosterUrl }
          : {}),
        ...(nextDesktopPosterPid !== undefined
          ? { hero_desktop_poster_public_id: nextDesktopPosterPid }
          : {}),
        hero_desktop_focus: desktop.focus,
        hero_mobile_use_desktop: mobileUseDesktop,
        hero_mobile_media_type: mobile.mediaType,
        hero_mobile_video_url: nextMobileVideoUrl,
        ...(nextMobileVideoPid !== undefined
          ? { hero_mobile_video_public_id: nextMobileVideoPid }
          : {}),
        hero_mobile_image_url: nextMobileImageUrl,
        ...(nextMobileImagePid !== undefined
          ? { hero_mobile_image_public_id: nextMobileImagePid }
          : {}),
        ...(nextMobilePosterUrl !== undefined
          ? { hero_mobile_poster_url: nextMobilePosterUrl }
          : {}),
        ...(nextMobilePosterPid !== undefined
          ? { hero_mobile_poster_public_id: nextMobilePosterPid }
          : {}),
        hero_mobile_focus: mobile.focus,
        hero_overlay_strength: overlayStrength,
        hero_headline: headlineClean,
        hero_button_text: buttonTextClean,
        hero_button_link: buttonLinkClean
      });

      applySavedToDraft(updated);
      showToast("Home page hero updated. Refresh morrisandmiller.com to see your changes.");
    } catch (err) {
      await Promise.all(
        uploadedPublicIds.map((pid) => cleanupHeroUpload(pid).catch(() => undefined))
      );
      showToast(
        err instanceof Error ? err.message : "Could not save home page hero settings.",
        "error"
      );
    } finally {
      setSaving(false);
      setUploadStage(null);
      setUploadProgress(0);
    }
  };

  const handleConfirmReset = async () => {
    if (!resetScope) return;
    setResetting(true);
    try {
      const updated = await resetSiteSettings(resetScope);
      applySavedToDraft(updated);
      showToast(
        resetScope === "desktop"
          ? "Desktop hero reset to default."
          : resetScope === "mobile"
            ? "Mobile hero reset to reuse desktop media."
            : "Home page hero reset to defaults."
      );
      setResetScope(null);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not reset home page hero.",
        "error"
      );
    } finally {
      setResetting(false);
    }
  };

  const handleCancel = () => {
    if (saved) {
      applySavedToDraft(saved);
      showToast("Unsaved changes discarded.", "info");
    }
  };

  if (loading) {
    return (
      <div className={`${cardCls} p-10 text-center text-xs text-inkMuted`}>
        Loading home page hero manager…
      </div>
    );
  }

  if (loadError || !saved) {
    return (
      <div className={`${cardCls} space-y-3 p-8 text-center`}>
        <h1 className="font-serif text-3xl text-ink">Home Page Hero</h1>
        <p className="text-xs text-[#8A3912]">{loadError || "Unable to load hero settings."}</p>
        <button type="button" className={secondary} onClick={() => void loadSettings()}>
          Try again
        </button>
      </div>
    );
  }

  const headlineLines = (headline || DEFAULT_SITE_SETTINGS.hero_headline).split("\n");

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
      {/* Header & Top Actions */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl text-ink sm:text-4xl">Home Page Hero</h1>
          <p className="mt-1 text-xs text-inkMuted">
            Configure separate hero video or image media for Desktop (PC) and Mobile (phone), focus framing, overlay gradient, headline, and CTA.
          </p>
          <p className="mt-2 text-[11px] text-inkMuted">
            {saved.updated_by
              ? `Last updated by ${saved.updated_by} at ${formatDateTimeIN(saved.updated_at)}`
              : "Using built-in default media (not yet updated by an admin)"}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={saving || resetting}
            onClick={() => setResetScope("desktop")}
            className={dangerBtn}
          >
            Reset desktop to default
          </button>
          <button
            type="button"
            disabled={saving || resetting}
            onClick={() => setResetScope("mobile")}
            className={dangerBtn}
          >
            Reset mobile to default
          </button>
        </div>
      </div>

      {saved.storage_mode === "local" && (
        <div className="rounded border border-[#DFC09C] bg-[#F7EAD9] px-4 py-3 text-xs text-[#8A3912]">
          Uploads are currently stored on local disk (<code>/uploads</code>). On Render free tier local files are ephemeral — set <code>R2_ACCOUNT_ID</code>, <code>R2_ACCESS_KEY_ID</code>, <code>R2_SECRET_ACCESS_KEY</code>, <code>R2_BUCKET_NAME</code>, and <code>R2_PUBLIC_BASE_URL</code> in your backend environment variables for persistent storage.
        </div>
      )}

      {/* Top Bar: Real Hero Live Preview Switch */}
      <section className={`${cardCls} overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ruleLine px-5 py-3">
          <div>
            <h2 className="font-serif text-xl text-ink">Live storefront preview</h2>
            <p className="text-[11px] text-inkMuted">
              Overlay strength: {overlayStrength}% ·{" "}
              {topUsesDesktopFallback && topShowsMobile
                ? "Mobile is currently reusing Desktop media"
                : `${topShowsMobile ? "Mobile" : "Desktop"} ${topMediaType}`}
              {" · "}object-position: {topObjectPosition}
            </p>
          </div>
          <div className="inline-flex items-center gap-1 rounded border border-ruleLine bg-newsprintWarm p-1 text-[11px]">
            <span className="px-2 text-inkMuted">Preview as:</span>
            {(["desktop", "mobile"] as DeviceTarget[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPreviewMode(mode)}
                className={`rounded px-3 py-1.5 capitalize transition-colors cursor-pointer ${
                  previewMode === mode
                    ? "bg-ink text-newsprint font-medium"
                    : "text-inkMuted hover:text-ink"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <div className="flex justify-center bg-newsprintWarm p-4 sm:p-6">
          <div
            className={`relative overflow-hidden rounded border border-ruleLine bg-[#1c1c1c] ${
              topShowsMobile
                ? "aspect-[9/16] w-full max-w-[300px]"
                : "aspect-[16/7] w-full max-w-[1040px]"
            }`}
          >
            {topMediaUrl && !topPreviewBroken ? (
              topMediaType === "image" ? (
                <img
                  src={topMediaUrl}
                  alt="Live hero preview"
                  style={{ objectPosition: topObjectPosition }}
                  className="absolute inset-0 h-full w-full object-cover"
                  onError={() => setTopPreviewBroken(true)}
                />
              ) : (
                <video
                  key={topMediaUrl}
                  src={topMediaUrl}
                  poster={topPosterUrl || undefined}
                  style={{ objectPosition: topObjectPosition }}
                  autoPlay
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  className="absolute inset-0 h-full w-full object-cover"
                  onError={() => setTopPreviewBroken(true)}
                />
              )
            ) : (
              <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-xs text-white/80">
                {topMediaUrl === DEFAULT_HERO_DESKTOP_IMAGE_PATH
                  ? "Waiting for /assets/hero-desktop.webp — copy the file into frontend/public/assets/ or upload an image in Card A."
                  : "No playable preview available for this slot yet."}
              </div>
            )}

            <div className="hero-newsprint-wash" style={{ background: topOverlayBg }} />

            <div
              className={`relative z-[2] flex h-full w-full flex-col ${
                topShowsMobile ? "justify-end p-5" : "justify-center px-8 sm:px-14"
              }`}
            >
              <div className="max-w-[400px]">
                <p
                  className={`hero-text-halo font-crest font-medium leading-[1.05] text-white ${
                    topShowsMobile ? "text-3xl mb-3" : "text-4xl sm:text-5xl mb-4"
                  }`}
                >
                  {headlineLines.map((line, i) => (
                    <span key={i}>
                      {line}
                      {i < headlineLines.length - 1 && <br />}
                    </span>
                  ))}
                </p>
                <span className="inline-flex items-center justify-center rounded-[2px] bg-[#B84A1A] px-5 py-2.5 text-xs font-medium tracking-[0.02em] text-white shadow-[0_6px_20px_rgba(0,0,0,0.25)]">
                  {buttonTextClean || "Shop Now"}
                </span>
              </div>
            </div>

            {isDirty && (
              <span className="absolute right-3 top-3 z-[3] rounded bg-ink/85 px-2.5 py-1 text-[10px] font-medium text-newsprint">
                Unsaved preview
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Card A & Card B */}
      <div className="grid gap-5 xl:grid-cols-2">
        <DeviceMediaCard
          target="desktop"
          title="Desktop / PC Hero"
          subtitle="Shown on screens 768px and wider."
          draft={desktop}
          savedPosterUrl={resolvePreviewAsset(savedDesktopPoster, "image")}
          disabled={false}
          busy={saving || resetting}
          onChange={(u) => setDesktop(u)}
          onVideoPicked={(f) => void handleVideoPicked("desktop", f)}
          onClearVideoFile={() => handleClearVideoFile("desktop")}
          onImagePicked={(f) => void handleImagePicked("desktop", f)}
          onClearImageFile={() => handleClearImageFile("desktop")}
          onPosterPicked={(f) => handlePosterPicked("desktop", f)}
          onRemovePoster={() => handleRemovePoster("desktop")}
          previewMediaUrl={desktopPreviewMedia}
          previewPosterUrl={desktopPreviewPoster}
          previewObjectPosition={desktopObjectPos}
          videoUrlError={desktopVideoUrlError}
          imageUrlError={desktopImageUrlError}
          onPreviewOrientationDetected={(kind, warning) =>
            setDesktop((prev) =>
              kind === "image"
                ? prev.imageOrientationWarning === warning
                  ? prev
                  : { ...prev, imageOrientationWarning: warning }
                : prev.videoOrientationWarning === warning
                  ? prev
                  : { ...prev, videoOrientationWarning: warning }
            )
          }
        />

        <DeviceMediaCard
          target="mobile"
          title="Mobile / Phone Hero"
          subtitle="Shown on screens under 768px."
          draft={mobile}
          savedPosterUrl={resolvePreviewAsset(savedMobilePoster, "image")}
          disabled={mobileUseDesktop}
          busy={saving || resetting}
          headerExtra={
            <label className="flex items-center gap-2.5 rounded border border-ruleLine bg-newsprintWarm/60 px-3 py-2 text-xs text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={mobileUseDesktop}
                disabled={saving || resetting}
                onChange={(e) => setMobileUseDesktop(e.target.checked)}
                className="h-4 w-4 accent-[#B54A1C] cursor-pointer"
              />
              <span>Use the desktop media on mobile too</span>
            </label>
          }
          onChange={(u) => setMobile(u)}
          onVideoPicked={(f) => void handleVideoPicked("mobile", f)}
          onClearVideoFile={() => handleClearVideoFile("mobile")}
          onImagePicked={(f) => void handleImagePicked("mobile", f)}
          onClearImageFile={() => handleClearImageFile("mobile")}
          onPosterPicked={(f) => handlePosterPicked("mobile", f)}
          onRemovePoster={() => handleRemovePoster("mobile")}
          previewMediaUrl={mobileUseDesktop ? null : mobilePreviewMedia}
          previewPosterUrl={mobileUseDesktop ? null : mobilePreviewPoster}
          previewObjectPosition={mobileOwnObjectPos}
          videoUrlError={mobileVideoUrlError}
          imageUrlError={mobileImageUrlError}
          onPreviewOrientationDetected={(kind, warning) =>
            setMobile((prev) =>
              kind === "image"
                ? prev.imageOrientationWarning === warning
                  ? prev
                  : { ...prev, imageOrientationWarning: warning }
                : prev.videoOrientationWarning === warning
                  ? prev
                  : { ...prev, videoOrientationWarning: warning }
            )
          }
        />
      </div>

      {/* Card C: Headline, Button & Overlay Strength */}
      <section className={`${cardCls} p-5 space-y-5`}>
        <div>
          <h2 className="font-serif text-xl text-ink">Headline &amp; button</h2>
          <p className="mt-0.5 text-[11px] text-inkMuted">
            Typography, CTA button, and the dark gradient overlay behind the text.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <FormField
            label="Headline text"
            htmlFor="hero-headline"
            hint={`Press Enter for a line break. ${headlineClean.length}/120 characters.`}
            error={headlineError}
            className="md:row-span-2"
          >
            <textarea
              id="hero-headline"
              rows={4}
              maxLength={120}
              disabled={saving || resetting}
              className={inputCls}
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
            />
          </FormField>

          <FormField
            label="Button text"
            htmlFor="hero-button-text"
            hint={`${buttonTextClean.length}/40 characters.`}
            error={buttonTextError}
          >
            <input
              id="hero-button-text"
              type="text"
              maxLength={40}
              disabled={saving || resetting}
              className={inputCls}
              value={buttonText}
              onChange={(e) => setButtonText(e.target.value)}
            />
          </FormField>

          <FormField
            label="Button link"
            htmlFor="hero-button-link"
            hint="Internal path (e.g. /men) or https:// URL."
            error={buttonLinkError}
          >
            <input
              id="hero-button-link"
              type="text"
              disabled={saving || resetting}
              placeholder="/men"
              className={inputCls}
              value={buttonLink}
              onChange={(e) => setButtonLink(e.target.value)}
            />
          </FormField>
        </div>

        <div className="space-y-2 border-t border-ruleLine pt-4">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="hero-overlay-strength" className="text-xs font-medium text-ink">
              Text overlay strength
            </label>
            <span className="rounded bg-newsprintDeep px-2 py-0.5 text-[11px] font-medium text-ink">
              {overlayStrength}%
            </span>
          </div>
          <input
            id="hero-overlay-strength"
            type="range"
            min={0}
            max={80}
            step={1}
            disabled={saving || resetting}
            value={overlayStrength}
            onChange={(e) => setOverlayStrength(Number(e.target.value))}
            className="w-full accent-[#B54A1C] cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-inkMuted">
            <span>0% (No overlay)</span>
            <span>55% (Default)</span>
            <span>80% (Darkest)</span>
          </div>
        </div>

        {/* Upload progress bar */}
        {saving && (
          <div className="space-y-1.5 rounded border border-ruleLine bg-newsprintWarm/60 p-3">
            <div className="flex items-center justify-between text-[11px] font-medium text-ink">
              <span>{uploadStage || "Saving changes…"}</span>
              <span>{uploadProgress}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-newsprintDeep">
              <div
                className="h-full rounded-full bg-rust transition-all duration-150"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-ruleLine pt-4">
          <button
            type="button"
            disabled={!isDirty || saving || resetting}
            onClick={handleCancel}
            className={secondary}
          >
            Cancel
          </button>
          <button type="submit" disabled={!canSave} className={primary}>
            {saving
              ? uploadStage && uploadProgress < 100
                ? `Uploading… ${uploadProgress}%`
                : "Saving…"
              : "Save changes"}
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(resetScope)}
        title={
          resetScope === "desktop"
            ? "Reset desktop hero to default?"
            : "Reset mobile hero to default?"
        }
        description={
          resetScope === "desktop"
            ? "Restores the built-in desktop video (/assets/hero-loop.mp4), desktop image slot (/assets/hero-desktop.webp), and right focus. Any custom uploaded desktop video, image, or poster will be deleted from storage. Built-in default files are never deleted."
            : "Turns 'Use the desktop media on mobile too' back ON and clears custom mobile media. Any custom uploaded mobile video, image, or poster will be deleted from storage."
        }
        confirmLabel={
          resetScope === "desktop" ? "Reset desktop" : "Reset mobile"
        }
        danger
        busy={resetting}
        onCancel={() => {
          if (!resetting) setResetScope(null);
        }}
        onConfirm={() => void handleConfirmReset()}
      />
    </form>
  );
}
