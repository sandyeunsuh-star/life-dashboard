"use client";

import imageCompression from "browser-image-compression";
import { ArrowLeft, ArrowRight, ImagePlus, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { SEOUL_LINES } from "@/lib/adventures/lines";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import { upsertAdventure } from "@/lib/supabase/queries/adventures";
import { adventureImageObjectPath, getAdventureImagePublicUrl, uploadAdventureImage } from "@/lib/supabase/storage/adventure-images";
import type { AdventureRow, AdventureStatus } from "@/lib/supabase/types/adventures";
import { todayLocalDateIso } from "@/lib/tidy/backdate-dates";
import { invokeFormSubmitHandler, useSaveKeyboardShortcut } from "@/lib/ui/use-save-keyboard-shortcut";

const labelClass = "text-xs font-medium text-zinc-700";
const inputClass = "h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none";

export function AdventureModal({
  open,
  entry,
  onClose,
  onSaved,
  onDeleted,
}: {
  open: boolean;
  entry: AdventureRow | null;
  onClose: () => void;
  onSaved: (entry: AdventureRow) => void;
  onDeleted?: (entry: AdventureRow) => void;
}) {
  const formId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [stationName, setStationName] = useState("");
  const [status, setStatus] = useState<AdventureStatus>("visited");
  const [hangul, setHangul] = useState("");
  const [visitDate, setVisitDate] = useState(todayLocalDateIso());
  const [favoriteFind, setFavoriteFind] = useState("");
  const [fieldNotes, setFieldNotes] = useState("");
  const [driveUrl, setDriveUrl] = useState("");
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [photoCaptions, setPhotoCaptions] = useState<string[]>([]);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [pendingPreviews, setPendingPreviews] = useState<string[]>([]);
  const [pendingCaptions, setPendingCaptions] = useState<string[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedLines, setSelectedLines] = useState<string[]>(["Line 2"]);

  useEffect(() => {
    if (!open) return;
    setStationName(entry?.station_name ?? "");
    setStatus(entry?.status ?? "visited");
    setHangul(entry?.hangul ?? "");
    setVisitDate(
      entry?.visit_date ?? (entry?.status === "upcoming" ? "" : todayLocalDateIso()),
    );
    setFavoriteFind(entry?.favorite_find ?? "");
    setFieldNotes(entry?.field_notes ?? "");
    setDriveUrl(entry?.drive_url ?? "");
    setPhotoUrls(entry?.photo_urls ?? []);
    setPhotoCaptions(entry?.photo_captions ?? []);
    setPendingFiles([]);
    setPendingCaptions([]);
    setError(null);

    setSelectedLines(
      entry?.subway_lines?.length
        ? entry.subway_lines
        : entry?.subway_line
          ? [entry.subway_line]
          : ["Line 2"],
    );
  }, [open, entry]);

  useEffect(() => {
    const urls = pendingFiles.map((file) => URL.createObjectURL(file));
    setPendingPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [pendingFiles]);

  const applyFiles = useCallback(async (files: FileList | File[]) => {
    const count = photoUrls.length + pendingFiles.length;
    const candidates: File[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith("image/") && !/\.(heic|heif|jpg|jpeg|png|webp|gif)$/i.test(file.name)) continue;
      if (count + candidates.length >= 6) break;
      candidates.push(file);
    }
    if (!candidates.length) return;
    setError(null);
    const processed: File[] = [];
    for (const file of candidates) {
      let sourceFile = file;
      const isHeic = /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
      if (isHeic) {
        try {
          const { heicTo } = await import("heic-to");
          const jpegBlob = await heicTo({ blob: file, type: "image/jpeg", quality: 0.9 });
          sourceFile = new File([jpegBlob], file.name.replace(/\.(heic|heif)$/i, ".jpg"), { type: "image/jpeg" });
        } catch (err) {
          const msg = err instanceof Error ? err.message : (typeof err === "object" && err && "message" in err ? String((err as { message: unknown }).message) : JSON.stringify(err));
          setError("Could not convert HEIC photo: " + msg);
          continue;
        }
      }
      try {
        const blob = await imageCompression(sourceFile, {
          maxWidthOrHeight: 1600,
          maxSizeMB: 0.45,
          useWebWorker: false,
          fileType: "image/webp",
        });
        processed.push(new File([blob], "photo.webp", { type: "image/webp" }));
      } catch {
        processed.push(sourceFile);
      }
    }
    if (processed.length) {
      setPendingFiles((current) => [...current, ...processed]);
      setPendingCaptions((current) => [...current, ...processed.map(() => "")]);
    }
  }, [photoUrls.length, pendingFiles.length]);

  useEffect(() => {
    if (!open) return;
    function onPaste(event: ClipboardEvent) {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            event.preventDefault();
            applyFiles([file]);
            return;
          }
        }
      }
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [open, applyFiles]);

  const reorderExisting = (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= photoUrls.length) return;
    setPhotoUrls((current) => {
      const next = [...current];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
    setPhotoCaptions((current) => {
      const next = [...current];
      while (next.length < photoUrls.length) next.push("");
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
  };

  const reorderPending = (index: number, direction: -1 | 1) => {
    const base = photoUrls.length;
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= pendingFiles.length) return;
    setPendingFiles((current) => {
      const next = [...current];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
    setPendingCaptions((current) => {
      const next = [...current];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
  };

  const handleSave = useCallback(async () => {
    if (!stationName.trim()) {
      setError("Station name is required.");
      return;
    }
    if (status === "visited" && !visitDate) {
      setError("Add a visit date for a visited station.");
      return;
    }
    setLoading(true);
    setError(null);
    const supabase = createBrowserClientInstance();
    const auth = await supabase.auth.getUser();
    if (!auth.data.user) {
      setLoading(false);
      setError("Not signed in.");
      return;
    }

    const uploadedUrls: string[] = [];
    try {
      for (const file of pendingFiles) {
        const compressed = file.type === "image/webp"
          ? file
          : new File([await imageCompression(file, {
              maxWidthOrHeight: 1600,
              maxSizeMB: 0.45,
              useWebWorker: false,
              fileType: "image/webp",
            })], "photo.webp", { type: "image/webp" });
        const fileId = crypto.randomUUID();
        const objectPath = adventureImageObjectPath(auth.data.user.id, fileId);
        const upload = await uploadAdventureImage(supabase, objectPath, compressed);
        if (upload.error) throw upload.error;
        uploadedUrls.push(getAdventureImagePublicUrl(supabase, objectPath));
      }
    } catch (uploadError) {
      setLoading(false);
      setError(formatSupabaseError(uploadError));
      return;
    }

    const allUrls = [...photoUrls, ...uploadedUrls];
    const allCaptions = [...photoCaptions.map((caption) => caption.trim()), ...pendingCaptions.map((caption) => caption.trim())];
    while (allCaptions.length < allUrls.length) allCaptions.push("");

    const { data, error: saveError } = await upsertAdventure(supabase, {
      id: entry?.id,
      status,
      station_name: stationName,
      hangul,
      subway_line: selectedLines[0] ?? "Line 2",
      subway_lines: selectedLines,
      line_color:
        SEOUL_LINES.find((line) => line.name === selectedLines[0])?.color ?? "#00A84D",
      visit_date: visitDate || null,
      favorite_find: favoriteFind,
      field_notes: fieldNotes,
      drive_url: driveUrl,
      photo_urls: allUrls,
      photo_captions: allCaptions,
    });
    setLoading(false);
    if (saveError || !data) {
      setError(formatSupabaseError(saveError));
      return;
    }
    onSaved(data);
    onClose();
  }, [stationName, status, hangul, visitDate, favoriteFind, fieldNotes, driveUrl, photoUrls, photoCaptions, pendingFiles, pendingCaptions, entry, onSaved, onClose, selectedLines]);

  useSaveKeyboardShortcut(open, loading, () => invokeFormSubmitHandler(handleSave));

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-zinc-950/20 p-3 backdrop-blur-sm" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-zinc-100 px-6 py-4">
          <h2 className="font-serif text-lg font-medium text-zinc-900">{entry ? "Edit Station Log" : "New Station Log"}</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100" aria-label="Close"><X className="size-4" /></button>
        </div>

        <form
          id={formId}
          onSubmit={(event) => { event.preventDefault(); void handleSave(); }}
          className="space-y-5 overflow-y-auto px-6 py-5"
        >
          <div className="flex items-center gap-1 rounded-xl border border-stone-200/90 bg-[#F7F5F2] p-1">
            {(["visited", "upcoming"] as const).map((nextStatus) => (
              <button
                key={nextStatus}
                type="button"
                onClick={() => {
                  setStatus(nextStatus);
                  if (nextStatus === "upcoming" && !entry) {
                    setVisitDate("");
                  }
                  if (nextStatus === "visited" && !visitDate) {
                    setVisitDate(todayLocalDateIso());
                  }
                }}
                aria-pressed={status === nextStatus}
                className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  status === nextStatus
                    ? "bg-white text-zinc-900 shadow-sm"
                    : "text-stone-500 hover:text-stone-800"
                }`}
              >
                {nextStatus === "visited" ? "Visited" : "Upcoming"}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_160px]">
            <label className="flex flex-col gap-1.5"><span className={labelClass}>Station Name *</span><input className={inputClass} value={stationName} onChange={(event) => setStationName(event.target.value)} placeholder="Mangwon" required /></label>
            <label className="flex flex-col gap-1.5"><span className={labelClass}>Hangul</span><input className={inputClass} value={hangul} onChange={(event) => setHangul(event.target.value)} placeholder="망원" /></label>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className={labelClass}>Subway Line</span>
            <div className="flex flex-wrap gap-2">
              {SEOUL_LINES.map((line) => (
                <button
                  key={line.name}
                  type="button"
                  onClick={() => setSelectedLines((current) =>
                    current.includes(line.name)
                      ? (current.length > 1 ? current.filter((name) => name !== line.name) : current)
                      : [...current, line.name]
                  )}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium ${selectedLines.includes(line.name) ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"}`}
                >
                  <span className="size-3 rounded-full border border-white/70" style={{ backgroundColor: line.color }} /> {line.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5"><span className={labelClass}>{status === "upcoming" ? "Target Date (optional)" : "Visit Date"}</span><input type="date" max={status === "visited" ? todayLocalDateIso() : undefined} required={status === "visited"} className={inputClass} value={visitDate} onChange={(event) => setVisitDate(event.target.value)} /></label>
            <label className="flex flex-col gap-1.5"><span className={labelClass}>Favorite Find</span><input className={inputClass} value={favoriteFind} onChange={(event) => setFavoriteFind(event.target.value)} placeholder="Salt bread bakery outside Exit 2" /></label>
          </div>

          <label className="flex flex-col gap-1.5"><span className={labelClass}>Field Notes / Story</span><textarea rows={5} className="w-full resize-y rounded-lg border border-zinc-200 p-3 text-sm text-zinc-900" value={fieldNotes} onChange={(event) => setFieldNotes(event.target.value)} placeholder={status === "upcoming" ? "Ideas, exits to check out, cafes or spots pinned for this stop..." : undefined} /></label>
          <label className="flex flex-col gap-1.5"><span className={labelClass}>Google Drive Album Link</span><input type="url" className={inputClass} value={driveUrl} onChange={(event) => setDriveUrl(event.target.value)} placeholder="https://drive.google.com/..." /></label>

          <div className="flex flex-col gap-1.5">
            <span className={labelClass}>Photobook Photo Strip · up to 6</span>
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileRef.current?.click()}
              onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") fileRef.current?.click(); }}
              onDragOver={(event) => { event.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(event) => { event.preventDefault(); setDragOver(false); if (event.dataTransfer.files.length) applyFiles(event.dataTransfer.files); }}
              className={`cursor-pointer rounded-xl border border-dashed px-4 py-5 text-center text-xs transition ${dragOver ? "border-stone-400 bg-stone-100/70 text-stone-700" : "border-stone-300 bg-[#FCFBF9] text-stone-500 hover:bg-stone-50"}`}
            >
              <span className="inline-flex items-center gap-2"><ImagePlus className="size-4" /> Drop, paste, or click to add photos</span>
            </div>
            <input ref={fileRef} type="file" accept="image/*" multiple className="sr-only" onChange={(event) => { if (event.target.files) applyFiles(event.target.files); event.target.value = ""; }} />

            <div className="mt-2 flex flex-wrap gap-3">
              {photoUrls.map((url, index) => (
                <figure key={`existing-${url}`} className="w-32 border border-stone-200 bg-white p-2 pb-3 shadow-sm">
                  <img src={url} alt="" className="aspect-[4/5] w-full bg-stone-100 object-cover" onError={(e) => { e.currentTarget.style.opacity = "0.25"; setError(url.startsWith("blob:") ? "Browser could not render this image format." : "Saved image failed to load — verify the adventure-images bucket in Supabase is public."); }} />
                  <input value={photoCaptions[index] ?? ""} onChange={(event) => setPhotoCaptions((current) => current.map((caption, i) => i === index ? event.target.value : caption))} placeholder="Caption" className="mt-2 h-8 w-full border-b border-stone-200 text-xs text-zinc-700 outline-none" />
                  <div className="mt-2 flex justify-between"><button type="button" disabled={index === 0} onClick={() => reorderExisting(index, -1)} className="text-stone-500 disabled:opacity-30"><ArrowLeft className="size-3.5" /></button><button type="button" onClick={() => { setPhotoUrls((current) => current.filter((_, i) => i !== index)); setPhotoCaptions((current) => current.filter((_, i) => i !== index)); }} className="text-red-600"><Trash2 className="size-3.5" /></button><button type="button" disabled={index === photoUrls.length - 1} onClick={() => reorderExisting(index, 1)} className="text-stone-500 disabled:opacity-30"><ArrowRight className="size-3.5" /></button></div>
                </figure>
              ))}
              {pendingPreviews.map((url, index) => (
                <figure key={`pending-${url}`} className="w-32 border border-stone-200 bg-white p-2 pb-3 shadow-sm">
                  <img src={url} alt="" className="aspect-[4/5] w-full bg-stone-100 object-cover" onError={(e) => { e.currentTarget.style.opacity = "0.25"; setError(url.startsWith("blob:") ? "Browser could not render this image format." : "Saved image failed to load — verify the adventure-images bucket in Supabase is public."); }} />
                  <input value={pendingCaptions[index] ?? ""} onChange={(event) => setPendingCaptions((current) => current.map((caption, i) => i === index ? event.target.value : caption))} placeholder="Caption" className="mt-2 h-8 w-full border-b border-stone-200 text-xs text-zinc-700 outline-none" />
                  <div className="mt-2 flex justify-between"><button type="button" disabled={index === 0} onClick={() => reorderPending(index, -1)} className="text-stone-500 disabled:opacity-30"><ArrowLeft className="size-3.5" /></button><button type="button" onClick={() => { setPendingFiles((current) => current.filter((_, i) => i !== index)); setPendingCaptions((current) => current.filter((_, i) => i !== index)); }} className="text-red-600"><Trash2 className="size-3.5" /></button><button type="button" disabled={index === pendingFiles.length - 1} onClick={() => reorderPending(index, 1)} className="text-stone-500 disabled:opacity-30"><ArrowRight className="size-3.5" /></button></div>
                </figure>
              ))}
            </div>
          </div>

          {error ? <p className="text-sm text-red-700">{error}</p> : null}
        </form>

        <div className="flex items-center justify-end gap-2.5 border-t border-zinc-100 bg-zinc-50/70 px-6 py-3.5">
          {entry && onDeleted ? <button type="button" onClick={() => onDeleted(entry)} className="mr-auto h-9 rounded-lg px-2 text-sm font-medium text-red-700 hover:bg-red-50">Delete</button> : null}
          <button type="button" onClick={onClose} className="h-9 rounded-lg border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700">Cancel</button>
          <button type="button" disabled={loading} onClick={() => void handleSave()} className="h-9 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white disabled:opacity-50">{loading ? "Saving…" : "Save"}</button>
        </div>
      </div>
    </div>
  );
}
