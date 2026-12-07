"use client";

import Link from "next/link";
import { Pencil, Sparkles, X } from "lucide-react";
import { useState, type FormEvent } from "react";

import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  saveCurrentsFeaturedWip,
  setWipProjectFeaturedInCurrents,
} from "@/lib/supabase/queries/wip-bench";
import type { WipProject } from "@/lib/supabase/types/wip-bench";

const fieldClass =
  "mt-1.5 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-stone-400";

export function CurrentCraftWip({
  project,
  onSaved,
  onNotice,
}: {
  project: WipProject | null;
  onSaved: (project: WipProject | null) => void;
  onNotice: (message: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(project?.title ?? "");
  const [category, setCategory] = useState(project?.category ?? "");
  const [imageUrl, setImageUrl] = useState(project?.image_url ?? "");
  const [notes, setNotes] = useState(project?.notes ?? "");
  const [nextStep, setNextStep] = useState(project?.next_step ?? "");
  const [busy, setBusy] = useState(false);

  function startEditing() {
    setTitle(project?.title ?? "");
    setCategory(project?.category ?? "");
    setImageUrl(project?.image_url ?? "");
    setNotes(project?.notes ?? "");
    setNextStep(project?.next_step ?? "");
    setEditing(true);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || !category.trim() || busy) return;
    setBusy(true);
    const result = await saveCurrentsFeaturedWip(createBrowserClientInstance(), {
      id: project?.id,
      title,
      category,
      image_url: imageUrl || null,
      notes: notes || null,
      next_step: nextStep || null,
    });
    if (result.error || !result.data) {
      onNotice(`Could not sync Currents project: ${formatSupabaseError(result.error)}`);
    } else {
      onSaved(result.data);
      setEditing(false);
      onNotice("Craft WIP saved and synced with WIP Bench.");
    }
    setBusy(false);
  }

  async function removeFromCurrents() {
    if (!project || busy) return;
    setBusy(true);
    const result = await setWipProjectFeaturedInCurrents(
      createBrowserClientInstance(),
      project.id,
      false,
    );
    if (result.error || !result.data) {
      onNotice(`Could not remove Currents feature: ${formatSupabaseError(result.error)}`);
    } else {
      onSaved(null);
      onNotice("Craft WIP remains in WIP Bench but is no longer featured in Currents.");
    }
    setBusy(false);
  }

  return (
    <section className="rounded-2xl border border-stone-200/90 bg-[#FCFBF9] p-4 shadow-sm sm:p-5" aria-labelledby="current-craft-wip-heading">
      <header className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-[#F4EEE7] text-amber-900">
            <Sparkles className="size-4" aria-hidden />
          </span>
          <div>
            <p className="font-mono text-[8px] tracking-[0.17em] text-stone-500 uppercase">Sewing &amp; making</p>
            <h2 id="current-craft-wip-heading" className="mt-0.5 font-serif text-lg leading-tight text-zinc-900">Current Craft WIP</h2>
          </div>
        </div>
        {project && !editing ? (
          <div className="flex items-center gap-2">
            <button type="button" onClick={startEditing} className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[10px] font-medium text-stone-700 hover:bg-stone-50">
              <Pencil className="size-3" aria-hidden /> Edit
            </button>
            <button type="button" onClick={() => void removeFromCurrents()} disabled={busy} className="rounded-lg p-1.5 text-stone-400 hover:bg-white hover:text-rose-600 disabled:opacity-50" aria-label="Remove current WIP from Currents">
              <X className="size-3.5" aria-hidden />
            </button>
          </div>
        ) : null}
      </header>

      {editing ? (
        <form onSubmit={(event) => void save(event)} className="space-y-3">
          <label className="block text-xs font-medium text-stone-700">
            Project title
            <input required maxLength={180} value={title} onChange={(event) => setTitle(event.target.value)} className={fieldClass} placeholder="e.g. Linen summer tote" />
          </label>
          <label className="block text-xs font-medium text-stone-700">
            Craft category
            <input required value={category} onChange={(event) => setCategory(event.target.value)} className={fieldClass} placeholder="Sewing, Knitting & Crochet…" />
          </label>
          <label className="block text-xs font-medium text-stone-700">
            Project image URL <span className="font-normal text-stone-400">(optional)</span>
            <input type="url" value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} className={fieldClass} placeholder="https://" />
          </label>
          <label className="block text-xs font-medium text-stone-700">
            Notes
            <textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} className={fieldClass} />
          </label>
          <label className="block text-xs font-medium text-stone-700">
            Next step
            <input value={nextStep} onChange={(event) => setNextStep(event.target.value)} className={fieldClass} placeholder="A small next action…" />
          </label>
          <div className="flex justify-end gap-2 border-t border-stone-200/70 pt-3">
            <button type="button" onClick={() => setEditing(false)} disabled={busy} className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50">Cancel</button>
            <button type="submit" disabled={busy || !title.trim() || !category.trim()} className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50">{busy ? "Saving…" : "Save & sync"}</button>
          </div>
        </form>
      ) : project ? (
        <div className="flex gap-3 rounded-xl bg-white/80 p-3">
          {project.image_url ? (
            <img src={project.image_url} alt="" className="size-16 shrink-0 rounded-lg border border-stone-200 object-cover" />
          ) : null}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="font-serif text-sm text-zinc-900">{project.title}</h3>
              <span className="rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 text-[9px] text-stone-600">{project.category}</span>
            </div>
            {project.next_step ? <p className="mt-1 text-[10px] leading-relaxed text-stone-600"><span className="font-medium">Next:</span> {project.next_step}</p> : null}
            {project.notes ? <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-stone-500">{project.notes}</p> : null}
            <Link href="/wip-bench" className="mt-2 inline-flex items-center gap-1 text-[10px] font-medium text-amber-800 hover:text-amber-950">Open in WIP Bench →</Link>
          </div>
        </div>
      ) : (
        <div className="rounded-xl bg-white/80 px-3 py-4 text-center">
          <p className="text-xs text-stone-600">Feature one active sewing or craft project in Currents.</p>
          <button type="button" onClick={startEditing} className="mt-2 rounded-full bg-zinc-900 px-3.5 py-2 text-[10px] font-medium text-white hover:bg-zinc-800">Add current craft WIP</button>
        </div>
      )}
    </section>
  );
}
