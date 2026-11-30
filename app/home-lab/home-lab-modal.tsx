"use client";

import { ImagePlus, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { compressToWebpCover } from "@/lib/supabase/images/compress-cover";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { upsertHomeLabItem } from "@/lib/supabase/queries/home-lab";
import {
  getHomeLabImagePublicUrl,
  homeLabImageObjectPath,
  uploadHomeLabImage,
} from "@/lib/supabase/storage/home-lab-images";
import type {
  HomeLabCategory,
  HomeLabFriction,
  HomeLabItem,
  HomeLabStatus,
} from "@/lib/supabase/types/home-lab";
import {
  invokeFormSubmitHandler,
  useSaveKeyboardShortcut,
} from "@/lib/ui/use-save-keyboard-shortcut";

const CATEGORIES: HomeLabCategory[] = ["Home & Maintenance", "Organization", "Tech / Gear", "Pet Care", "Routines"];
const FRICTION: HomeLabFriction[] = ["Low", "Medium", "High"];

export function HomeLabModal({
  open,
  item,
  onClose,
  onSaved,
  onDeleted,
}: {
  open: boolean;
  item: HomeLabItem | null;
  onClose: () => void;
  onSaved: (item: HomeLabItem, awarded: number) => void;
  onDeleted?: (item: HomeLabItem) => void;
}) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<HomeLabCategory>("Home & Maintenance");
  const [friction, setFriction] = useState<HomeLabFriction>("Medium");
  const [status, setStatus] = useState<HomeLabStatus>("open");
  const [rewardPoints, setRewardPoints] = useState(25);
  const [painPoints, setPainPoints] = useState("");
  const [hypothesis, setHypothesis] = useState("");
  const [supplies, setSupplies] = useState("");
  const [solutionNotes, setSolutionNotes] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTitle(item?.title ?? "");
    setCategory(item?.category ?? "Home & Maintenance");
    setFriction(item?.friction_level ?? "Medium");
    setStatus(item?.status ?? "open");
    setRewardPoints(item?.reward_points ?? 25);
    setPainPoints(item?.pain_points ?? "");
    setHypothesis(item?.hypothesis ?? "");
    setSupplies(item?.supplies ?? "");
    setSolutionNotes(item?.solution_notes ?? "");
    setImageUrl(item?.image_url ?? null);
    setPendingFile(null);
    setError(null);
  }, [open, item]);

  useEffect(() => {
    if (!pendingFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(pendingFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingFile]);

  const applyFile = useCallback((file: File | undefined) => {
    if (!file || !file.type.startsWith("image/")) return;
    setPendingFile(file);
  }, []);

  useEffect(() => {
    if (!open) return;
    function onPaste(event: ClipboardEvent) {
      for (const entry of event.clipboardData?.items ?? []) {
        if (entry.type.startsWith("image/")) {
          const file = entry.getAsFile();
          if (file) {
            event.preventDefault();
            applyFile(file);
            return;
          }
        }
      }
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [open, applyFile]);

  const handleSave = useCallback(async () => {
    if (!title.trim()) {
      setError("Problem / project title is required.");
      return;
    }
    setLoading(true);
    setError(null);
    const supabase = createBrowserClientInstance();
    let resolvedImageUrl = imageUrl?.trim() || null;

    if (pendingFile) {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (!user) {
        setError("Not signed in.");
        setLoading(false);
        return;
      }
      try {
        const compressed = await compressToWebpCover(pendingFile);
        const fileId = crypto.randomUUID();
        const objectPath = homeLabImageObjectPath(user.id, fileId);
        const upload = await uploadHomeLabImage(supabase, objectPath, compressed);
        if (upload.error) throw upload.error;
        resolvedImageUrl = getHomeLabImagePublicUrl(supabase, objectPath);
      } catch (uploadError) {
        setError(formatSupabaseError(uploadError));
        setLoading(false);
        return;
      }
    }

    const { data, awarded, error: saveError } = await upsertHomeLabItem(supabase, {
      id: item?.id,
      title: title.trim(),
      category,
      friction_level: friction,
      status,
      reward_points: Math.max(0, Math.floor(rewardPoints)),
      pain_points: painPoints,
      hypothesis,
      supplies,
      solution_notes: solutionNotes,
      image_url: resolvedImageUrl,
    });
    setLoading(false);
    if (saveError || !data) {
      setError(formatSupabaseError(saveError));
      return;
    }
    onSaved(data, awarded);
    onClose();
  }, [title, category, friction, status, rewardPoints, painPoints, hypothesis, supplies, solutionNotes, imageUrl, pendingFile, item, onSaved, onClose]);

  useSaveKeyboardShortcut(open, loading, () => invokeFormSubmitHandler(handleSave));

  if (!open) return null;

  const preview = previewUrl ?? imageUrl;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-zinc-950/20 p-3 backdrop-blur-sm"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-zinc-100 px-6 py-4">
          <h2 className="text-base font-semibold text-zinc-900">
            {item ? "Edit Experiment" : "New Issue / Experiment"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>

        <form
          ref={formRef}
          id={formId}
          onSubmit={(e) => {
            e.preventDefault();
            void handleSave();
          }}
          className="space-y-5 overflow-y-auto px-6 py-5"
        >
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-zinc-700">Problem / Project Title *</span>
            <input
              className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What needs solving?"
              required
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-zinc-700">Category</span>
              <select
                className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900"
                value={category}
                onChange={(e) => setCategory(e.target.value as HomeLabCategory)}
              >
                {CATEGORIES.map((value) => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-zinc-700">Friction</span>
              <select
                className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900"
                value={friction}
                onChange={(e) => setFriction(e.target.value as HomeLabFriction)}
              >
                {FRICTION.map((value) => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-zinc-700">Stage</span>
              <select
                className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900"
                value={status}
                onChange={(e) => setStatus(e.target.value as HomeLabStatus)}
              >
                <option value="open">Open Issues</option>
                <option value="testing">Testing Fix</option>
                <option value="solved">Solved Playbook</option>
              </select>
            </label>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-zinc-700">Tidy Guild Reward Points</span>
            <div className="flex items-center gap-2">
              {[15, 25, 50, 100].map((points) => (
                <button
                  key={points}
                  type="button"
                  onClick={() => setRewardPoints(points)}
                  className={`h-9 rounded-lg border px-3 text-xs font-semibold tabular-nums ${rewardPoints === points ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"}`}
                >
                  +{points}
                </button>
              ))}
              <div className="relative">
                <input
                  type="number"
                  min={0}
                  value={rewardPoints}
                  onChange={(e) => setRewardPoints(Math.max(0, Number(e.target.value) || 0))}
                  className="h-9 w-24 rounded-lg border border-zinc-200 px-3 pr-8 text-right text-sm tabular-nums text-zinc-900"
                  aria-label="Custom reward points"
                />
                <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-400">pts</span>
              </div>
            </div>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-zinc-700">Pain Points / What's Bothering Me</span>
            <textarea
              rows={3}
              className="w-full min-h-[76px] resize-y rounded-lg border border-zinc-200 p-3 text-sm text-zinc-900 placeholder:text-zinc-400"
              placeholder="What specifically creates friction, clutter, or annoyance here?"
              value={painPoints}
              onChange={(e) => setPainPoints(e.target.value)}
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-zinc-700">Hypothesis / What We're Trying</span>
              <textarea
                rows={4}
                className="min-h-[84px] w-full resize-y rounded-lg border border-zinc-200 p-3 text-sm text-zinc-900"
                value={hypothesis}
                onChange={(e) => setHypothesis(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-zinc-700">Supplies / Parts Needed</span>
              <textarea
                rows={4}
                className="min-h-[84px] w-full resize-y rounded-lg border border-zinc-200 p-3 text-sm text-zinc-900"
                value={supplies}
                onChange={(e) => setSupplies(e.target.value)}
              />
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-zinc-700">Winning Solution Notes</span>
            <textarea
              rows={3}
              className="min-h-[76px] w-full resize-y rounded-lg border border-zinc-200 p-3 text-sm text-zinc-900"
              value={solutionNotes}
              onChange={(e) => setSolutionNotes(e.target.value)}
            />
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-zinc-700">Photo Attachment</span>
            {preview ? (
              <div className="flex items-end gap-3">
                <img
                  src={preview}
                  alt="Home Lab preview"
                  loading="lazy"
                  className="h-32 w-full rounded-xl border border-zinc-200 bg-zinc-50 object-cover"
                />
                <button
                  type="button"
                  onClick={() => { setPendingFile(null); setImageUrl(null); }}
                  className="mb-1 shrink-0 text-zinc-500 hover:text-red-700"
                  aria-label="Remove photo"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            ) : null}
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") fileRef.current?.click();
              }}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); applyFile(e.dataTransfer.files?.[0]); }}
              onDragEnter={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              className={`w-full cursor-pointer rounded-xl border border-dashed px-4 py-5 text-center text-xs transition ${dragOver ? "border-zinc-400 bg-zinc-50 text-zinc-700" : "border-zinc-300 bg-zinc-50/60 text-zinc-500 hover:bg-zinc-50"}`}
            >
              <span className="inline-flex items-center gap-2"><ImagePlus className="size-4" /> Drop, click, or paste an image</span>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => applyFile(e.target.files?.[0])}
            />
          </div>

          {error ? <p className="text-sm text-red-700">{error}</p> : null}
        </form>

        <div className="flex items-center justify-end gap-2.5 border-t border-zinc-100 bg-zinc-50/70 px-6 py-3.5">
          {item && onDeleted ? (
            <button
              type="button"
              onClick={() => onDeleted(item)}
              className="mr-auto h-9 rounded-lg px-2 text-sm font-medium text-red-700 hover:bg-red-50"
            >
              Delete
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleSave()}
            className="h-9 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            {loading ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
