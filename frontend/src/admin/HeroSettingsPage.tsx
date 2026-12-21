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
  captureFirstFramePoster,
  cleanupHeroUpload,
  DEFAULT_SITE_SETTINGS,
  formatFileSize,
  getAdminSiteSettings,
  isValidHeroButtonLink,
  isValidHeroVideoUrl,
  resetSiteSettings,
  updateSiteSettings,
  uploadHeroMediaFile,
  validateHeroPosterFile,
  validateHeroVideoFile
} from "../lib/db/siteSettings";
import { formatDateTimeIN } from "../lib/format";
import { MEDIA_URLS } from "../lib/media";
import type { AdminSiteSettings } from "../types";
import { FormField } from "./components/FormField";
import { useToast } from "./components/Toast";

const button =
  "inline-flex min-h-[40px] items-center justify-center rounded px-4 py-2 text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer";
const primary = `${button} bg-rust text-newsprint hover:bg-rustHover`;
const secondary = `${button} border border-ruleLine bg-newsprint text-ink hover:border-ink`;
const dangerBtn = `${button} border border-ruleLine bg-newsprint text-ink hover:border-rust hover:text-rust`;
const inputCls =
  "w-full rounded border border-ruleLine bg-newsprintWarm/60 px-3 py-2 text-xs text-ink focus:border-ink focus:outline-none";
const cardCls = "rounded border border-ruleLine bg-newsprint";

export function HeroSettingsPage() {
  const { showToast } = useToast();

  const [saved, setSaved] = useState<AdminSiteSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Editable draft fields
  const [videoUrlInput, setVideoUrlInput] = useState("");
  const [headline, setHeadline] = useState(DEFAULT_SITE_SETTINGS.hero_headline);
  const [buttonText, setButtonText] = useState(DEFAULT_SITE_SETTINGS.hero_button_text);
  const [buttonLink, setButtonLink] = useState(DEFAULT_SITE_SETTINGS.hero_button_link);

  // Pending local file selections
  const [selectedVideoFile, setSelectedVideoFile] = useState<File | null>(null);
  const [selectedVideoPreviewUrl, setSelectedVideoPreviewUrl] = useState<string | null>(null);
  const [videoFileError, setVideoFileError] = useState<string | null>(null);
  const [isDraggingVideo, setIsDraggingVideo] = useState(false);

  const [selectedPosterFile, setSelectedPosterFile] = useState<File | null>(null);
  const [selectedPosterPreviewUrl, setSelectedPosterPreviewUrl] = useState<string | null>(null);
  const [posterSource, setPosterSource] = useState<"saved" | "custom" | "auto" | "none">("none");
  const [posterRemoved, setPosterRemoved] = useState(false);
  const [posterError, setPosterError] = useState<string | null>(null);
  const [posterAutoHint, setPosterAutoHint] = useState<string | null>(null);
  const [generatingPoster, setGeneratingPoster] = useState(false);

  // Upload & mutation state
  const [saving, setSaving] = useState(false);
  const [uploadStage, setUploadStage] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">("desktop");

  const videoInputRef = useRef<HTMLInputElement>(null);
  const posterInputRef = useRef<HTMLInputElement>(null);
  const latestVideoSelectionRef = useRef(0);

  const revokeUrl = (url: string | null) => {
    if (url && url.startsWith("blob:")) {
      URL.revokeObjectURL(url);
    }
  };

  // Cleanup object URLs on unmount
  const videoPreviewRef = useRef<string | null>(null);
  const posterPreviewRef = useRef<string | null>(null);
  videoPreviewRef.current = selectedVideoPreviewUrl;
  posterPreviewRef.current = selectedPosterPreviewUrl;
  useEffect(() => {
    return () => {
      revokeUrl(videoPreviewRef.current);
      revokeUrl(posterPreviewRef.current);
    };
  }, []);

  const applySavedToDraft = useCallback((settings: AdminSiteSettings) => {
    setSaved(settings);
    setVideoUrlInput(settings.hero_video_url || settings.default_video_url);
    setHeadline(settings.hero_headline);
    setButtonText(settings.hero_button_text);
    setButtonLink(settings.hero_button_link);

    revokeUrl(videoPreviewRef.current);
    setSelectedVideoFile(null);
    setSelectedVideoPreviewUrl(null);
    setVideoFileError(null);

    revokeUrl(posterPreviewRef.current);
    setSelectedPosterFile(null);
    setSelectedPosterPreviewUrl(null);
    setPosterError(null);
    setPosterAutoHint(null);
    setPosterRemoved(false);
    setPosterSource(settings.hero_video_poster_url ? "saved" : "none");

    if (videoInputRef.current) videoInputRef.current.value = "";
    if (posterInputRef.current) posterInputRef.current.value = "";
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

  const handleVideoFileSelect = async (file: File | null) => {
    if (!file) return;
    const validationErr = validateHeroVideoFile(file);
    if (validationErr) {
      setVideoFileError(validationErr);
      showToast(validationErr, "error");
      return;
    }

    const selectionId = ++latestVideoSelectionRef.current;
    setVideoFileError(null);
    setPosterAutoHint(null);
    setPosterError(null);

    revokeUrl(selectedVideoPreviewUrl);
    const objectUrl = URL.createObjectURL(file);
    setSelectedVideoFile(file);
    setSelectedVideoPreviewUrl(objectUrl);

    // Auto-generate poster from first frame unless admin picked a custom poster file
    if (posterSource !== "custom") {
      setGeneratingPoster(true);
      const generated = await captureFirstFramePoster(file);
      if (selectionId !== latestVideoSelectionRef.current) return;
      setGeneratingPoster(false);

      if (generated) {
        revokeUrl(posterPreviewRef.current);
        setSelectedPosterFile(generated);
        setSelectedPosterPreviewUrl(URL.createObjectURL(generated));
        setPosterSource("auto");
        setPosterRemoved(false);
      } else {
        setPosterAutoHint(
          "Could not auto-generate a poster from this video — you can upload one below."
        );
      }
    }
  };

  const clearSelectedVideoFile = () => {
    latestVideoSelectionRef.current += 1;
    revokeUrl(selectedVideoPreviewUrl);
    setSelectedVideoFile(null);
    setSelectedVideoPreviewUrl(null);
    setVideoFileError(null);
    setPosterAutoHint(null);
    if (videoInputRef.current) videoInputRef.current.value = "";
    if (posterSource === "auto") {
      revokeUrl(selectedPosterPreviewUrl);
      setSelectedPosterFile(null);
      setSelectedPosterPreviewUrl(null);
      setPosterSource(saved?.hero_video_poster_url && !posterRemoved ? "saved" : "none");
    }
  };

  const handlePosterFileSelect = (file: File | null) => {
    if (!file) return;
    const validationErr = validateHeroPosterFile(file);
    if (validationErr) {
      setPosterError(validationErr);
      showToast(validationErr, "error");
      return;
    }
    setPosterError(null);
    setPosterAutoHint(null);
    revokeUrl(selectedPosterPreviewUrl);
    setSelectedPosterFile(file);
    setSelectedPosterPreviewUrl(URL.createObjectURL(file));
    setPosterSource("custom");
    setPosterRemoved(false);
  };

  const handleRemovePoster = () => {
    revokeUrl(selectedPosterPreviewUrl);
    setSelectedPosterFile(null);
    setSelectedPosterPreviewUrl(null);
    setPosterError(null);
    setPosterAutoHint(null);
    setPosterSource("none");
    setPosterRemoved(true);
    if (posterInputRef.current) posterInputRef.current.value = "";
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingVideo(false);
    const file = e.dataTransfer.files?.[0] || null;
    void handleVideoFileSelect(file);
  };

  // Validation
  const trimmedUrl = videoUrlInput.trim();
  const videoUrlError = useMemo(() => {
    if (selectedVideoFile) return null;
    if (!trimmedUrl) return "Choose a video file or enter an https .mp4/.webm URL.";
    if (!isValidHeroVideoUrl(trimmedUrl)) {
      return "Enter a valid https:// link ending in .mp4 or .webm.";
    }
    return null;
  }, [selectedVideoFile, trimmedUrl]);

  const headlineClean = headline.replace(/\r\n?/g, "\n").trim();
  const headlineError = useMemo(() => {
    if (!headlineClean) return "Headline text is required.";
    if (headlineClean.length > 120) return "Headline must be 120 characters or fewer.";
    return null;
  }, [headlineClean]);

  const buttonTextClean = buttonText.trim();
  const buttonTextError = useMemo(() => {
    if (!buttonTextClean) return "Button text is required.";
    if (buttonTextClean.length > 40) return "Button text must be 40 characters or fewer.";
    return null;
  }, [buttonTextClean]);

  const buttonLinkClean = buttonLink.trim();
  const buttonLinkError = useMemo(() => {
    if (!buttonLinkClean) return "Button link is required.";
    if (!isValidHeroButtonLink(buttonLinkClean)) {
      return "Button link must start with / (internal path) or https://.";
    }
    return null;
  }, [buttonLinkClean]);

  const hasValidVideo = Boolean(
    selectedVideoFile ? !videoFileError : !videoUrlError && trimmedUrl
  );

  const isDirty = useMemo(() => {
    if (!saved) return false;
    return (
      Boolean(selectedVideoFile) ||
      Boolean(selectedPosterFile) ||
      posterRemoved ||
      trimmedUrl !== (saved.hero_video_url || saved.default_video_url) ||
      headlineClean !== saved.hero_headline.trim() ||
      buttonTextClean !== saved.hero_button_text.trim() ||
      buttonLinkClean !== saved.hero_button_link.trim()
    );
  }, [
    saved,
    selectedVideoFile,
    selectedPosterFile,
    posterRemoved,
    trimmedUrl,
    headlineClean,
    buttonTextClean,
    buttonLinkClean
  ]);

  const canSave =
    Boolean(saved) &&
    !loading &&
    !saving &&
    !resetting &&
    hasValidVideo &&
    isDirty &&
    !headlineError &&
    !buttonTextError &&
    !buttonLinkError &&
    !posterError;

  // Live preview URL resolution
  const defaultPreviewVideo = MEDIA_URLS.heroVideo;
  const previewVideoUrl = useMemo(() => {
    if (selectedVideoPreviewUrl) return selectedVideoPreviewUrl;
    if (isValidHeroVideoUrl(trimmedUrl)) {
      return trimmedUrl === "/assets/hero-loop.mp4"
        ? defaultPreviewVideo
        : resolveApiAssetUrl(trimmedUrl);
    }
    return saved?.hero_video_url === "/assets/hero-loop.mp4"
      ? defaultPreviewVideo
      : resolveApiAssetUrl(saved?.hero_video_url || defaultPreviewVideo);
  }, [selectedVideoPreviewUrl, trimmedUrl, saved, defaultPreviewVideo]);

  const previewPosterUrl = useMemo(() => {
    if (selectedPosterPreviewUrl) return selectedPosterPreviewUrl;
    if (posterRemoved) return undefined;
    return saved?.hero_video_poster_url
      ? resolveApiAssetUrl(saved.hero_video_poster_url)
      : undefined;
  }, [selectedPosterPreviewUrl, posterRemoved, saved]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSave || !saved) return;

    setSaving(true);
    setUploadProgress(0);
    setUploadStage(null);

    const newlyUploadedPublicIds: string[] = [];

    try {
      let nextVideoUrl = trimmedUrl;
      let nextVideoPublicId: string | null | undefined = undefined;

      if (selectedVideoFile) {
        setUploadStage("Uploading video…");
        const uploadedVideo = await uploadHeroMediaFile(
          selectedVideoFile,
          "video",
          (pct) => setUploadProgress(pct)
        );
        newlyUploadedPublicIds.push(uploadedVideo.publicId);
        nextVideoUrl = uploadedVideo.url;
        nextVideoPublicId = uploadedVideo.publicId;
      } else if (trimmedUrl !== saved.hero_video_url) {
        // Switching to a direct https URL or built-in default clears the old public_id
        nextVideoPublicId = null;
      }

      let nextPosterUrl: string | null | undefined = undefined;
      let nextPosterPublicId: string | null | undefined = undefined;

      if (selectedPosterFile) {
        setUploadStage(
          posterSource === "auto"
            ? "Uploading auto-generated poster…"
            : "Uploading poster image…"
        );
        setUploadProgress(0);
        const uploadedPoster = await uploadHeroMediaFile(
          selectedPosterFile,
          "image",
          (pct) => setUploadProgress(pct)
        );
        newlyUploadedPublicIds.push(uploadedPoster.publicId);
        nextPosterUrl = uploadedPoster.url;
        nextPosterPublicId = uploadedPoster.publicId;
      } else if (posterRemoved) {
        nextPosterUrl = null;
        nextPosterPublicId = null;
      }

      setUploadStage("Saving settings…");
      setUploadProgress(100);

      const updated = await updateSiteSettings({
        hero_video_url: nextVideoUrl,
        ...(nextVideoPublicId !== undefined
          ? { hero_video_public_id: nextVideoPublicId }
          : {}),
        ...(nextPosterUrl !== undefined
          ? { hero_video_poster_url: nextPosterUrl }
          : {}),
        ...(nextPosterPublicId !== undefined
          ? { hero_video_poster_public_id: nextPosterPublicId }
          : {}),
        hero_headline: headlineClean,
        hero_button_text: buttonTextClean,
        hero_button_link: buttonLinkClean
      });

      applySavedToDraft(updated);
      showToast("Home page hero updated. Refresh the storefront to see your changes.");
    } catch (err) {
      // Best-effort cleanup of newly uploaded files if saving settings failed
      await Promise.all(
        newlyUploadedPublicIds.map((pid) => cleanupHeroUpload(pid).catch(() => undefined))
      );
      const message =
        err instanceof Error ? err.message : "Could not save home page hero settings.";
      showToast(message, "error");
    } finally {
      setSaving(false);
      setUploadStage(null);
      setUploadProgress(0);
    }
  };

  const handleConfirmReset = async () => {
    setResetting(true);
    try {
      const updated = await resetSiteSettings();
      applySavedToDraft(updated);
      setResetOpen(false);
      showToast("Home page hero reset to the built-in default video.");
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
      showToast("Changes discarded.", "info");
    }
  };

  if (loading) {
    return (
      <div className={`${cardCls} p-10 text-center text-xs text-inkMuted`}>
        Loading home page hero settings…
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
  const isUsingDefault =
    !selectedVideoFile &&
    (saved.hero_video_url === saved.default_video_url ||
      saved.hero_video_url === "/assets/hero-loop.mp4");

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl text-ink sm:text-4xl">Home Page Hero</h1>
          <p className="mt-1 text-xs text-inkMuted">
            Update the hero video, poster image, headline, and button on the home page without redeploying.
          </p>
          <p className="mt-2 text-[11px] text-inkMuted">
            {saved.updated_by
              ? `Last updated by ${saved.updated_by} at ${formatDateTimeIN(saved.updated_at)}`
              : "Using built-in default (not yet customized by an admin)"}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={saving || resetting}
            onClick={() => setResetOpen(true)}
            className={dangerBtn}
          >
            Reset to default video
          </button>
        </div>
      </div>

      {saved.storage_mode === "local" && (
        <div className="rounded border border-[#DFC09C] bg-[#F7EAD9] px-4 py-3 text-xs text-[#8A3912]">
          Uploads are currently saved to local disk (<code>/uploads</code>). On Render free tier local files reset on restart — configure Cloudflare R2 keys (<code>R2_ACCOUNT_ID</code>, <code>R2_ACCESS_KEY_ID</code>, <code>R2_SECRET_ACCESS_KEY</code>, <code>R2_BUCKET_NAME</code>, <code>R2_PUBLIC_BASE_URL</code>) in your backend environment variables for permanent cloud storage.
        </div>
      )}

      {/* Live Preview */}
      <section className={`${cardCls} overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ruleLine px-5 py-3">
          <div>
            <h2 className="font-serif text-xl text-ink">Live preview</h2>
            <p className="text-[11px] text-inkMuted">
              Muted, looping, controls hidden — with the dark readability overlay applied.
            </p>
          </div>
          <div className="flex items-center gap-1.5 rounded border border-ruleLine bg-newsprintWarm p-1 text-[11px]">
            <button
              type="button"
              onClick={() => setPreviewMode("desktop")}
              className={`rounded px-3 py-1 cursor-pointer transition-colors ${
                previewMode === "desktop"
                  ? "bg-ink text-newsprint font-medium"
                  : "text-inkMuted hover:text-ink"
              }`}
            >
              Desktop
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode("mobile")}
              className={`rounded px-3 py-1 cursor-pointer transition-colors ${
                previewMode === "mobile"
                  ? "bg-ink text-newsprint font-medium"
                  : "text-inkMuted hover:text-ink"
              }`}
            >
              Mobile poster
            </button>
          </div>
        </div>

        <div className="flex justify-center bg-newsprintWarm p-4 sm:p-6">
          <div
            className={`relative overflow-hidden rounded border border-ruleLine bg-[#1c1c1c] ${
              previewMode === "mobile"
                ? "aspect-[9/14] w-full max-w-[300px]"
                : "aspect-[16/9] w-full max-w-[960px] max-h-[420px]"
            }`}
          >
            {previewMode === "mobile" && previewPosterUrl ? (
              <img
                src={previewPosterUrl}
                alt="Mobile hero poster preview"
                className="absolute inset-0 h-full w-full object-cover"
              />
            ) : (
              <video
                key={previewVideoUrl}
                src={previewVideoUrl}
                poster={previewPosterUrl}
                autoPlay
                muted
                loop
                playsInline
                preload="metadata"
                className="absolute inset-0 h-full w-full object-cover"
              />
            )}

            <div className="hero-newsprint-wash" />

            <div
              className={`relative z-[2] flex h-full w-full flex-col ${
                previewMode === "mobile"
                  ? "justify-end p-5"
                  : "justify-center px-8 sm:px-12"
              }`}
            >
              <div className="max-w-[400px]">
                <p
                  className={`hero-text-halo font-crest font-medium leading-[1.05] text-white ${
                    previewMode === "mobile" ? "text-3xl mb-3" : "text-4xl sm:text-5xl mb-4"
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

            {selectedVideoFile && (
              <span className="absolute right-3 top-3 z-[3] rounded bg-ink/80 px-2.5 py-1 text-[10px] font-medium text-newsprint">
                Unsaved preview
              </span>
            )}
            {isUsingDefault && (
              <span className="absolute right-3 top-3 z-[3] rounded bg-ink/70 px-2.5 py-1 text-[10px] font-medium text-newsprint">
                Built-in default
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Edit Form */}
      <form onSubmit={(e) => void handleSave(e)} className="grid gap-5 lg:grid-cols-2">
        {/* Video source card */}
        <section className={`${cardCls} space-y-5 p-5`}>
          <div>
            <h2 className="font-serif text-xl text-ink">Hero video</h2>
            <p className="mt-0.5 text-[11px] text-inkMuted">
              Upload an MP4 or WebM video (max 25 MB), or paste a direct https video URL.
            </p>
          </div>

          {/* Drag & Drop upload zone */}
          <div>
            <label htmlFor="hero-video-file" className="mb-1.5 block text-xs font-medium text-ink">
              Upload new video
            </label>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!saving) setIsDraggingVideo(true);
              }}
              onDragLeave={() => setIsDraggingVideo(false)}
              onDrop={handleDrop}
              className={`rounded border-2 border-dashed p-5 text-center transition-colors ${
                isDraggingVideo
                  ? "border-rust bg-rust/5"
                  : "border-ruleLine bg-newsprintWarm/50 hover:border-ink/60"
              }`}
            >
              <input
                ref={videoInputRef}
                id="hero-video-file"
                type="file"
                accept="video/mp4,video/webm,.mp4,.webm"
                disabled={saving || resetting}
                className="sr-only"
                onChange={(e) => {
                  const file = e.currentTarget.files?.[0] || null;
                  void handleVideoFileSelect(file);
                }}
              />
              <p className="text-xs font-medium text-ink">
                Drag and drop an MP4 or WebM file here
              </p>
              <p className="mt-1 text-[11px] text-inkMuted">
                Maximum file size: 25 MB
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={saving || resetting}
                  onClick={() => videoInputRef.current?.click()}
                  className={secondary}
                >
                  Choose video file
                </button>
                {selectedVideoFile && (
                  <button
                    type="button"
                    disabled={saving || resetting}
                    onClick={clearSelectedVideoFile}
                    className="text-xs text-inkMuted underline hover:text-ink cursor-pointer"
                  >
                    Remove selected file
                  </button>
                )}
              </div>

              {selectedVideoFile && (
                <div className="mt-3 rounded border border-ruleLine bg-newsprint px-3 py-2 text-left text-[11px]">
                  <p className="truncate font-medium text-ink">{selectedVideoFile.name}</p>
                  <p className="text-inkMuted">
                    {formatFileSize(selectedVideoFile.size)} · Ready to upload when you save
                  </p>
                </div>
              )}
            </div>
            {videoFileError && (
              <p role="alert" className="mt-1.5 text-xs text-[#8A3912]">
                {videoFileError}
              </p>
            )}
          </div>

          <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-inkMuted">
            <span className="h-px flex-1 bg-ruleLine" />
            <span>or</span>
            <span className="h-px flex-1 bg-ruleLine" />
          </div>

          {/* Direct HTTPS URL alternative */}
          <FormField
            label="Use video URL (optional)"
            htmlFor="hero-video-url"
            hint={
              selectedVideoFile
                ? "Clear the selected file above to use a direct URL instead."
                : "Direct https:// link ending in .mp4 or .webm (or /assets/hero-loop.mp4)."
            }
            error={!selectedVideoFile ? videoUrlError : null}
          >
            <input
              id="hero-video-url"
              type="text"
              inputMode="url"
              disabled={saving || resetting || Boolean(selectedVideoFile)}
              placeholder="https://cdn.example.com/hero.mp4"
              className={`${inputCls} disabled:opacity-60`}
              value={videoUrlInput}
              onChange={(e) => {
                setVideoUrlInput(e.target.value);
                if (videoFileError) setVideoFileError(null);
              }}
            />
          </FormField>

          {/* Optional poster image */}
          <div className="space-y-2 border-t border-ruleLine pt-4">
            <label htmlFor="hero-poster-file" className="block text-xs font-medium text-ink">
              Poster image (optional)
            </label>
            <p className="text-[11px] text-inkMuted">
              Shown while the video loads, and instead of autoplaying on mobile, reduced-motion, or data-saver devices. JPG, PNG, or WebP · max 5 MB.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={posterInputRef}
                id="hero-poster-file"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={saving || resetting}
                className="sr-only"
                onChange={(e) => {
                  const file = e.currentTarget.files?.[0] || null;
                  handlePosterFileSelect(file);
                  e.currentTarget.value = "";
                }}
              />
              <button
                type="button"
                disabled={saving || resetting}
                onClick={() => posterInputRef.current?.click()}
                className={secondary}
              >
                Upload poster image
              </button>
              {previewPosterUrl && (
                <button
                  type="button"
                  disabled={saving || resetting}
                  onClick={handleRemovePoster}
                  className="text-xs text-rose-700 underline hover:opacity-80 cursor-pointer"
                >
                  Remove poster
                </button>
              )}
              {generatingPoster && (
                <span className="text-[11px] text-inkMuted">
                  Generating poster from first frame…
                </span>
              )}
            </div>

            {previewPosterUrl && (
              <div className="flex items-center gap-3 rounded border border-ruleLine bg-newsprintWarm/50 p-2.5">
                <img
                  src={previewPosterUrl}
                  alt="Hero poster thumbnail"
                  className="h-14 w-24 shrink-0 rounded object-cover border border-ruleLine"
                />
                <div className="text-[11px]">
                  <p className="font-medium text-ink">
                    {posterSource === "auto"
                      ? "Auto-generated from first frame"
                      : posterSource === "custom"
                        ? selectedPosterFile?.name || "Custom poster selected"
                        : "Saved poster image"}
                  </p>
                  <p className="text-inkMuted">
                    {posterSource === "saved"
                      ? "Active on the live home page"
                      : "Will be uploaded when you click Save changes"}
                  </p>
                </div>
              </div>
            )}

            {posterAutoHint && (
              <p className="text-[11px] text-inkMuted">{posterAutoHint}</p>
            )}
            {posterError && (
              <p role="alert" className="text-xs text-[#8A3912]">
                {posterError}
              </p>
            )}
          </div>
        </section>

        {/* Copy & CTA card */}
        <section className={`${cardCls} flex flex-col justify-between space-y-5 p-5`}>
          <div className="space-y-4">
            <div>
              <h2 className="font-serif text-xl text-ink">Headline &amp; button</h2>
              <p className="mt-0.5 text-[11px] text-inkMuted">
                Displayed over the left side of the hero video.
              </p>
            </div>

            <FormField
              label="Headline text"
              htmlFor="hero-headline"
              hint={`Press Enter for a line break. ${headlineClean.length}/120 characters.`}
              error={headlineError}
            >
              <textarea
                id="hero-headline"
                rows={3}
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
              hint="Use an internal path like /men or /women, or a full https:// URL."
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

          {/* Action buttons */}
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
      </form>

      <ConfirmDialog
        open={resetOpen}
        title="Reset to default video?"
        description="This restores the built-in hero video, headline (“Tailored with precision.”), and “Shop Now” button linking to /men. Any custom uploaded hero video and poster will be deleted from storage. The built-in default video is never deleted."
        confirmLabel="Reset to default"
        danger
        busy={resetting}
        onCancel={() => {
          if (!resetting) setResetOpen(false);
        }}
        onConfirm={() => void handleConfirmReset()}
      />
    </div>
  );
}
