"use client";

import {
  ArrowUpRight,
  Check,
  ExternalLink,
  Layers,
  Plus,
  Search,
  Scissors,
  Sparkles,
  Trash2,
  Video,
} from "lucide-react";
import {
  useMemo,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";

import { WipProjectModal } from "@/app/wip-bench/wip-project-modal";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import {
  deleteWipProject,
  saveWipProject,
  setWipProjectStatus,
  updateWipProjectSteps,
  setWipProjectFeaturedInCurrents,
} from "@/lib/supabase/queries/wip-bench";
import { saveInventoryItem } from "@/lib/supabase/queries/inventory";
import { uploadWipBenchImage } from "@/lib/supabase/storage/wip-bench";
import { ensureCurrentWeekPlan, upsertWeeklyPlanDays } from "@/lib/supabase/queries/weekly-plans";
import type {
  WipProject,
  WipProjectInput,
  WipProjectStatus,
} from "@/lib/supabase/types/wip-bench";
import type {
  InventoryCollection,
  InventoryItem,
  InventoryItemInput,
} from "@/lib/supabase/types/inventory";
import { craftSourceBadgeLabel } from "@/lib/wip/craft-room-sync";
import { WIP_STARTER_CATEGORIES } from "@/lib/supabase/types/wip-bench";
import {
  InventoryScrapsBadge,
} from "@/components/inventory/inventory-quantity-badges";
import { DAY_KEYS, type DayKey, type WeeklyTask } from "@/lib/weekly/constants";
import { formatSupabaseError } from "@/lib/supabase/errors";

const CUSTOM_CATEGORIES_KEY = "wip_bench_custom_categories";
type StageFilter = "active" | "paused" | "idea" | "all";

function subscribeToCustomCategories(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener("wip-bench-categories", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("wip-bench-categories", onChange);
  };
}

function getCustomCategoriesSnapshot() {
  try {
    return localStorage.getItem(CUSTOM_CATEGORIES_KEY);
  } catch (error) {
    console.error("[wip-bench] could not access saved categories:", error);
    return null;
  }
}

function uniqueCategories(values: string[]) {
  const seen = new Set<string>();
  return values
    .map((value) => value.trim())
    .filter((value) => {
      const key = value.toLocaleLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function sortedFinished(projects: WipProject[]) {
  return [...projects].sort((a, b) => {
    const finishedDate = (b.finished_at ?? "").localeCompare(a.finished_at ?? "");
    return finishedDate || b.updated_at.localeCompare(a.updated_at);
  });
}

function projectMatches(project: WipProject, query: string) {
  if (!query) return true;
  const searchable = [
    project.title,
    project.supplies_needed,
    project.notes,
    project.reflection_notes,
    ...project.tutorial_links.flatMap((link) => [link.label, link.url]),
  ]
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase();
  return searchable.includes(query);
}

function formatFinishedDate(value: string | null) {
  if (!value) return "Finished date not set";
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return "Finished date not set";
  return `Finished ${date.toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
  })}`;
}

function stageName(status: WipProjectStatus) {
  if (status === "active") return "On the Bench";
  if (status === "paused") return "Paused";
  if (status === "idea") return "Idea";
  return "Finished";
}

function stageBadgeClass(status: WipProjectStatus) {
  if (status === "finished") return "border-emerald-200 bg-emerald-50 text-emerald-800";
  if (status === "paused") return "border-amber-200 bg-amber-50 text-amber-800";
  if (status === "idea") return "border-violet-200 bg-violet-50 text-violet-800";
  return "border-zinc-200 bg-zinc-100 text-zinc-700";
}

function TutorialLinks({ project }: { project: WipProject }) {
  if (!project.tutorial_links.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {project.tutorial_links.map((link) => {
        const isYoutube = /(?:youtube\.com|youtu\.be)/i.test(link.url);
        const Icon = isYoutube ? Video : ExternalLink;
        return (
          <a
            key={link.id}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex max-w-full items-center gap-1 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[10px] font-medium text-zinc-600 transition hover:border-zinc-300 hover:text-zinc-900"
          >
            <Icon className="size-3 shrink-0" aria-hidden />
            <span className="truncate">{link.label || "Open link"}</span>
          </a>
        );
      })}
    </div>
  );
}

function CategoryPill({ children }: { children: string }) {
  return (
    <span className="inline-flex max-w-full items-center rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[10px] font-medium text-zinc-600">
      <span className="truncate">{children}</span>
    </span>
  );
}

function ProjectCard({
  project,
  busy,
  onEdit,
  onDelete,
  onSetStatus,
  onToggleNextStep,
  onAddToWeekly,
  linkedInventoryItems,
  onToggleCurrents,
}: {
  project: WipProject;
  busy: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onSetStatus: (status: WipProjectStatus) => void;
  onToggleNextStep: () => void;
  onAddToWeekly: () => void;
  linkedInventoryItems: {
    item: InventoryItem;
    collectionTitle: string;
    quantityUsed: number;
  }[];
  onToggleCurrents: () => void;
}) {
  const nextStepIndex = project.steps.findIndex((step) => !step.checked);
  const nextStep = nextStepIndex >= 0
    ? project.steps[nextStepIndex]
    : project.steps.length === 0 && project.next_step
      ? null
      : undefined;
  const stepText = nextStep?.text ?? (nextStep === null ? project.next_step : null);
  const completedSteps = project.steps.filter((step) => step.checked).length;
  const totalSteps = project.steps.length || (project.next_step ? 1 : 0);

  return (
    <article className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm transition hover:shadow-md">
      {project.image_url ? (
        <div className="aspect-[4/3] overflow-hidden bg-zinc-100">
          <img
            src={project.image_url}
            alt={`${project.title} progress`}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        </div>
      ) : null}
      {project.reference_images.length ? (
        <div className="flex gap-2 overflow-x-auto border-b border-zinc-100 px-4 py-3">
          {project.reference_images.map((image, index) => (
            <img
              key={`${image}-${index}`}
              src={image}
              alt={`${project.title} inspiration ${index + 1}`}
              loading="lazy"
              className="size-14 shrink-0 rounded-lg border border-zinc-200 bg-zinc-50 object-contain"
            />
          ))}
        </div>
      ) : null}
      <div className="space-y-3.5 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="break-words text-base font-semibold leading-snug text-zinc-900">{project.title}</h3>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <CategoryPill>{project.category}</CategoryPill>
              {project.craft_source ? (
                <span className="rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-[10px] font-medium text-violet-800">
                  {craftSourceBadgeLabel(project.craft_source)}
                </span>
              ) : null}
              <span className={`rounded-full border px-2.5 py-1 text-[10px] font-medium ${stageBadgeClass(project.status)}`}>
                {stageName(project.status)}
              </span>
            </div>
          </div>
          {totalSteps > 0 ? (
            <span className="shrink-0 rounded-lg bg-zinc-50 px-2 py-1 text-[10px] font-medium tabular-nums text-zinc-500">
              {completedSteps}/{totalSteps} steps
            </span>
          ) : null}
        </div>
        {project.status === "active" ? (
          <button
            type="button"
            onClick={onToggleCurrents}
            disabled={busy}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-medium transition disabled:opacity-50 ${
              project.is_featured_in_currents
                ? "border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100"
                : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
            }`}
          >
            <Sparkles className="size-3" aria-hidden />
            {project.is_featured_in_currents ? "Featured in Currents" : "Feature in Currents"}
          </button>
        ) : null}

        {stepText ? (
          <div className="flex items-start gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
            <button
              type="button"
              onClick={onToggleNextStep}
              disabled={busy}
              aria-label={`Mark ${stepText} complete`}
              className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-md border border-zinc-300 bg-white text-white transition hover:border-zinc-900 hover:bg-zinc-900 disabled:opacity-50"
            >
              <Check className="size-3" aria-hidden />
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-400">Next step</p>
              <p className="mt-0.5 text-xs leading-relaxed text-zinc-700">{stepText}</p>
            </div>
            <button
              type="button"
              onClick={onAddToWeekly}
              disabled={busy}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg px-1.5 py-1 text-[10px] font-medium text-zinc-500 transition hover:bg-white hover:text-zinc-900 disabled:opacity-50"
              title="Add this step to today's Weekly plan"
            >
              → Weekly
            </button>
          </div>
        ) : project.steps.length > 0 ? (
          <p className="rounded-xl bg-zinc-50 px-3 py-2.5 text-xs text-zinc-500">All steps checked off. Nice work.</p>
        ) : null}

        {project.tutorial_links.length ? <TutorialLinks project={project} /> : null}
        {project.supplies_needed ? (
          <p className="line-clamp-2 text-[11px] leading-relaxed text-zinc-500">
            <span className="font-medium text-zinc-600">Supplies:</span> {project.supplies_needed}
          </p>
        ) : null}
        {linkedInventoryItems.length ? (
          <div className="space-y-1.5">
            <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-400">Linked supplies</p>
            <div className="flex flex-wrap gap-1.5">
              {linkedInventoryItems.map(({ item, collectionTitle, quantityUsed }) => (
                <span key={item.id} title={`${collectionTitle} · ${quantityUsed} used · ${item.quantity} in stash`} className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 py-1 pl-1 pr-2 text-[10px] text-zinc-700">
                  {item.image_url ? (
                    <img src={item.image_url} alt="" className="size-5 shrink-0 rounded-full object-cover" />
                  ) : item.color_hex ? (
                    <span
                      className="size-5 shrink-0 rounded-full border border-zinc-200"
                      style={{ backgroundColor: item.color_hex }}
                    />
                  ) : null}
                  <span className="max-w-32 truncate">{item.name}</span>
                  <span className="tabular-nums text-zinc-500">{quantityUsed} used</span>
                  <InventoryScrapsBadge item={item} />
                </span>
              ))}
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-1.5 border-t border-zinc-100 pt-3">
          {project.status !== "finished" ? (
            <button
              type="button"
              onClick={() => onSetStatus("finished")}
              disabled={busy}
              className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-[10px] font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
            >
              Mark Finished ✓
            </button>
          ) : null}
          {project.status === "active" ? (
            <button type="button" onClick={() => onSetStatus("paused")} disabled={busy} className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[10px] font-medium text-zinc-600 hover:bg-zinc-50 disabled:opacity-50">Pause</button>
          ) : null}
          {project.status === "paused" ? (
            <button type="button" onClick={() => onSetStatus("active")} disabled={busy} className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[10px] font-medium text-zinc-600 hover:bg-zinc-50 disabled:opacity-50">Resume</button>
          ) : null}
          {project.status === "idea" ? (
            <button type="button" onClick={() => onSetStatus("active")} disabled={busy} className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[10px] font-medium text-zinc-600 hover:bg-zinc-50 disabled:opacity-50">Start Project</button>
          ) : null}
          <button type="button" onClick={onEdit} className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[10px] font-medium text-zinc-600 hover:bg-zinc-50">Edit</button>
          <button
            type="button"
            onClick={onDelete}
            disabled={busy}
            aria-label={`Delete ${project.title}`}
            className="ml-auto inline-flex size-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
          >
            <Trash2 className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>
    </article>
  );
}

function FinishedCard({
  project,
  onEdit,
  onDelete,
}: {
  project: WipProject;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <article className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
      <div className="relative aspect-[4/3] overflow-hidden bg-zinc-100">
        {project.image_url ? (
          <img
            src={project.image_url}
            alt={`${project.title} finished make`}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-zinc-100 via-white to-zinc-100 text-zinc-300">
            <Scissors className="size-8" aria-hidden />
            <span className="text-[10px] font-medium tracking-wide">MADE WITH CARE</span>
          </div>
        )}
        <span className="absolute left-3 top-3 rounded-full border border-white/80 bg-white/95 px-2.5 py-1 text-[10px] font-medium text-zinc-700 shadow-sm">
          {formatFinishedDate(project.finished_at)}
        </span>
      </div>
      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="break-words text-base font-semibold leading-snug text-zinc-900">{project.title}</h3>
            <div className="mt-2"><CategoryPill>{project.category}</CategoryPill></div>
          </div>
          <button type="button" onClick={onDelete} aria-label={`Delete ${project.title}`} className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-rose-50 hover:text-rose-600">
            <Trash2 className="size-3.5" aria-hidden />
          </button>
        </div>
        {project.reference_images.length ? (
          <div className="flex gap-2 overflow-x-auto">
            {project.reference_images.map((image, index) => (
              <img
                key={`${image}-${index}`}
                src={image}
                alt={`${project.title} inspiration ${index + 1}`}
                loading="lazy"
                className="size-14 shrink-0 rounded-lg border border-zinc-200 bg-zinc-50 object-contain"
              />
            ))}
          </div>
        ) : null}
        <TutorialLinks project={project} />
        <div className="rounded-xl border border-zinc-200 bg-zinc-50/80 p-3.5">
          <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-500">Reflection & Tips for Next Time</p>
          {project.reflection_notes ? (
            <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-zinc-700">{project.reflection_notes}</p>
          ) : (
            <button type="button" onClick={onEdit} className="mt-1.5 text-xs font-medium text-zinc-600 underline decoration-zinc-300 underline-offset-2 hover:text-zinc-900">
              Add reflection
            </button>
          )}
        </div>
        <button type="button" onClick={onEdit} className="text-[10px] font-medium text-zinc-500 hover:text-zinc-900">Edit project</button>
      </div>
    </article>
  );
}

export function WipBenchDashboard({
  initialProjects,
  initialInventoryCollections,
  initialInventoryItems,
}: {
  initialProjects: WipProject[];
  initialInventoryCollections: InventoryCollection[];
  initialInventoryItems: InventoryItem[];
}) {
  const supabase = useMemo(() => createBrowserClientInstance(), []);
  const [projects, setProjects] = useState(initialProjects);
  const [inventoryCollections] = useState(initialInventoryCollections);
  const [inventoryItems, setInventoryItems] = useState(initialInventoryItems);
  const savedCategories = useSyncExternalStore(
    subscribeToCustomCategories,
    getCustomCategoriesSnapshot,
    () => null,
  );
  const customCategories = useMemo(() => {
    if (!savedCategories) return [];
    try {
      const parsed: unknown = JSON.parse(savedCategories);
      return Array.isArray(parsed)
        ? uniqueCategories(parsed.filter((value): value is string => typeof value === "string"))
        : [];
    } catch (error) {
      console.error("[wip-bench] could not parse saved categories:", error);
      return [];
    }
  }, [savedCategories]);
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [stageFilter, setStageFilter] = useState<StageFilter>("active");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<WipProject | null | undefined>(undefined);
  const [initialStatus, setInitialStatus] = useState<WipProjectStatus>("active");
  const [addingCategory, setAddingCategory] = useState(false);
  const [categoryDraft, setCategoryDraft] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const categories = useMemo(
    () =>
      uniqueCategories([
        ...WIP_STARTER_CATEGORIES,
        ...projects.map((project) => project.category),
        ...customCategories,
      ]),
    [projects, customCategories],
  );
  const query = search.trim().toLocaleLowerCase();
  const finishedProjects = sortedFinished(
    projects.filter((project) => project.status === "finished"),
  ).filter(
    (project) =>
      projectMatches(project, query) &&
      (categoryFilter === "All" || project.category === categoryFilter),
  );
  const activeProjects = projects
    .filter((project) => project.status !== "finished")
    .filter((project) => {
      const stageMatches =
        stageFilter === "all" || project.status === stageFilter;
      const categoryMatches =
        categoryFilter === "All" || project.category === categoryFilter;
      return stageMatches && categoryMatches && projectMatches(project, query);
    })
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const finishedCount = projects.filter((project) => project.status === "finished").length;

  function showNotice(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3800);
  }

  function addCategory(value: string) {
    const category = value.trim();
    if (!category) return null;
    const existing = categories.find(
      (entry) => entry.toLocaleLowerCase() === category.toLocaleLowerCase(),
    );
    if (existing) return existing;
    try {
      const next = uniqueCategories([...customCategories, category]);
      localStorage.setItem(CUSTOM_CATEGORIES_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event("wip-bench-categories"));
    } catch (error) {
      console.error("[wip-bench] could not save custom category:", error);
      showNotice("Category added for now, but could not save it in this browser.");
    }
    return category;
  }

  function submitTopCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const category = addCategory(categoryDraft);
    if (!category) {
      showNotice("Enter a category name first.");
      return;
    }
    setCategoryDraft("");
    setAddingCategory(false);
    setCategoryFilter(category);
  }

  async function saveProject(input: WipProjectInput, imageFile: File | null, referenceFiles: File[]) {
    setBusyId("save");
    try {
      let imageUrl = input.image_url;
      if (imageFile) {
        const { data: authData, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!authData.user) throw new Error("Please sign in again to upload a project photo.");
        const uploaded = await uploadWipBenchImage(supabase, authData.user.id, imageFile);
        if (uploaded.error) throw uploaded.error;
        imageUrl = uploaded.data.imageUrl;
      }
      let referenceImages = input.reference_images;
      if (referenceFiles.length) {
        const { data: authData, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!authData.user) throw new Error("Please sign in again to upload project references.");
        const uploads = await Promise.all(
          referenceFiles.map((file) =>
            uploadWipBenchImage(supabase, authData.user.id, file),
          ),
        );
        const failed = uploads.find((upload) => upload.error);
        if (failed?.error) throw failed.error;
        referenceImages = [
          ...referenceImages,
          ...uploads.flatMap((upload) => upload.data ? [upload.data.imageUrl] : []),
        ];
      }
      const result = await saveWipProject(
        supabase,
        {
          ...input,
          image_url: imageUrl,
          reference_images: referenceImages,
          is_featured_in_currents:
            Boolean(editing?.is_featured_in_currents) &&
            input.is_featured_in_currents &&
            input.status === "active",
        },
        editing?.id,
      );
      if (result.error) throw result.error;
      if (!result.data) throw new Error("Project was not returned after saving.");
      const savedProjectBeforeFeature = result.data;
      setProjects((current) => [
        savedProjectBeforeFeature,
        ...current
          .filter((project) => project.id !== savedProjectBeforeFeature.id)
          .map((project) =>
            savedProjectBeforeFeature.is_featured_in_currents
              ? { ...project, is_featured_in_currents: false }
              : project,
          ),
      ]);
      let savedProject = savedProjectBeforeFeature;
      if (
        input.is_featured_in_currents &&
        input.status === "active" &&
        !savedProject.is_featured_in_currents
      ) {
        const featured = await setWipProjectFeaturedInCurrents(
          supabase,
          savedProject.id,
          true,
        );
        if (featured.error || !featured.data) {
          showNotice(`Project saved, but could not feature it in Currents: ${formatSupabaseError(featured.error)}`);
          setEditing(undefined);
          return;
        }
        const featuredProject = featured.data;
        savedProject = featuredProject;
        setProjects((current) => current.map((project) =>
          project.id === featuredProject.id
            ? featuredProject
            : { ...project, is_featured_in_currents: false },
        ));
      }
      setProjects((current) => {
        const next = current.filter((project) => project.id !== savedProject.id);
        return [savedProject, ...next];
      });
      setEditing(undefined);
      showNotice(editing ? "Project updated." : "Project saved.");
    } catch (error) {
      showNotice(`Could not save project: ${formatSupabaseError(error)}`);
    } finally {
      setBusyId(null);
    }
  }

  async function toggleCurrentsFeature(project: WipProject) {
    setBusyId(project.id);
    const result = await setWipProjectFeaturedInCurrents(
      supabase,
      project.id,
      !project.is_featured_in_currents,
    );
    if (result.error || !result.data) {
      showNotice(`Could not update Currents feature: ${formatSupabaseError(result.error)}`);
    } else {
      setProjects((current) => current.map((entry) => ({
        ...entry,
        is_featured_in_currents:
          entry.id === result.data!.id && result.data!.is_featured_in_currents,
      })));
      showNotice(result.data.is_featured_in_currents ? "Featured in Currents." : "Removed from Currents.");
    }
    setBusyId(null);
  }

  async function addInventoryItem(input: InventoryItemInput) {
    const result = await saveInventoryItem(supabase, input);
    if (result.error || !result.data) {
      throw new Error(formatSupabaseError(result.error ?? "Inventory item was not returned."));
    }
    setInventoryItems((current) => [...current, result.data!]);
    return result.data;
  }

  async function changeStatus(project: WipProject, status: WipProjectStatus) {
    setBusyId(project.id);
    const result = await setWipProjectStatus(supabase, project.id, status);
    if (result.error || !result.data) {
      showNotice(`Could not update project: ${formatSupabaseError(result.error)}`);
    } else {
      setProjects((current) =>
        current.map((entry) => entry.id === project.id ? result.data! : entry),
      );
      showNotice(status === "finished" ? "Make added to Finished Projects." : `Project moved to ${stageName(status)}.`);
    }
    setBusyId(null);
  }

  async function toggleNextStep(project: WipProject) {
    setBusyId(project.id);
    const stepIndex = project.steps.findIndex((step) => !step.checked);
    if (stepIndex >= 0) {
      const steps = project.steps.map((step, index) =>
        index === stepIndex ? { ...step, checked: true } : step,
      );
      const result = await updateWipProjectSteps(supabase, project.id, steps);
      if (result.error || !result.data) {
        showNotice(`Could not update step: ${formatSupabaseError(result.error)}`);
      } else {
        setProjects((current) => current.map((entry) => entry.id === project.id ? result.data! : entry));
      }
    } else if (project.next_step) {
      const result = await saveWipProject(
        supabase,
        {
          title: project.title,
          category: project.category,
          status: project.status,
          next_step: null,
          steps: [...project.steps, { id: crypto.randomUUID(), text: project.next_step, checked: true }],
          tutorial_links: project.tutorial_links,
          supplies_needed: project.supplies_needed,
          notes: project.notes,
          reflection_notes: project.reflection_notes,
          image_url: project.image_url,
          reference_images: project.reference_images,
          linked_inventory_ids: project.linked_inventory_ids,
          linked_supplies: project.linked_supplies,
          craft_source: project.craft_source,
          craft_source_id: project.craft_source_id,
          is_featured_in_currents: project.is_featured_in_currents,
          finished_at: project.finished_at,
        },
        project.id,
      );
      if (result.error || !result.data) {
        showNotice(`Could not update step: ${formatSupabaseError(result.error)}`);
      } else {
        setProjects((current) => current.map((entry) => entry.id === project.id ? result.data! : entry));
      }
    }
    setBusyId(null);
  }

  async function addProjectStepToWeekly(project: WipProject) {
    const step =
      project.steps.find((entry) => !entry.checked)?.text ?? project.next_step;
    if (!step) return;
    setBusyId(project.id);
    const planResult = await ensureCurrentWeekPlan(supabase);
    if (planResult.error || !planResult.data) {
      showNotice(`Could not load today's Weekly plan: ${formatSupabaseError(planResult.error)}`);
      setBusyId(null);
      return;
    }
    const today = new Date();
    const dayIndex = (today.getDay() + 6) % 7;
    const day = DAY_KEYS[dayIndex] as DayKey;
    const task: WeeklyTask = {
      id: crypto.randomUUID(),
      text: `WIP: ${project.title} — ${step}`,
      checked: false,
      points: 0,
    };
    const result = await upsertWeeklyPlanDays(supabase, planResult.data.id, {
      ...planResult.data.days,
      [day]: [...planResult.data.days[day], task],
    });
    if (result.error) {
      showNotice(`Could not add to Weekly: ${formatSupabaseError(result.error)}`);
    } else {
      showNotice("Added to today's Weekly plan.");
    }
    setBusyId(null);
  }

  async function removeProject(project: WipProject) {
    if (!window.confirm(`Delete “${project.title}”? This cannot be undone.`)) return;
    setBusyId(project.id);
    const result = await deleteWipProject(supabase, project.id);
    if (result.error) {
      showNotice(`Could not delete project: ${formatSupabaseError(result.error)}`);
    } else {
      setProjects((current) => current.filter((entry) => entry.id !== project.id));
      showNotice("Project deleted.");
    }
    setBusyId(null);
  }

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 bg-zinc-50 px-4 py-8 sm:px-6 lg:px-8">
      <header className="flex flex-col justify-between gap-5 border-b border-zinc-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <div className="mb-2 flex items-center gap-2 text-zinc-500">
            <Layers className="size-4" aria-hidden />
            <span className="text-[10px] font-semibold uppercase tracking-[0.16em]">Creative & Media</span>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 sm:text-4xl">WIP Bench</h1>
          <p className="mt-2 text-sm text-zinc-500">Ongoing craft projects, patterns & finished makes</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setInitialStatus("active");
              setEditing(null);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-4 py-2.5 text-xs font-medium text-white shadow-sm transition hover:bg-zinc-700"
          >
            <Plus className="size-4" aria-hidden /> New Project
          </button>
          <button
            type="button"
            onClick={() => {
              setInitialStatus("finished");
              setEditing(null);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100"
          >
            <Plus className="size-4" aria-hidden /> Log Finished Make
          </button>
        </div>
      </header>

      <section className="mt-5 space-y-4 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5" aria-label="Project filters">
        <div className="relative max-w-xl">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" aria-hidden />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search projects, supplies, notes, or links..."
            aria-label="Search projects"
            className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2.5 pl-9 pr-3 text-sm text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white"
          />
        </div>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Stage</span>
            {([
              ["active", "On the Bench"],
              ["paused", "Paused"],
              ["idea", "Ideas"],
              ["all", "All Active"],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setStageFilter(value)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  stageFilter === value
                    ? "border-zinc-900 bg-zinc-900 text-white"
                    : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Category</span>
            <button
              type="button"
              onClick={() => setCategoryFilter("All")}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                categoryFilter === "All"
                  ? "border-zinc-900 bg-zinc-900 text-white"
                  : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
              }`}
            >
              All
            </button>
            {categories.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => setCategoryFilter(category)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  categoryFilter === category
                    ? "border-zinc-900 bg-zinc-900 text-white"
                    : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                }`}
              >
                {category}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setAddingCategory((open) => !open)}
              className="inline-flex items-center gap-1 rounded-full border border-dashed border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50"
            >
              <Plus className="size-3" aria-hidden /> Add category
            </button>
          </div>
          {addingCategory ? (
            <form onSubmit={submitTopCategory} className="flex max-w-sm gap-2">
              <input
                autoFocus
                value={categoryDraft}
                onChange={(event) => setCategoryDraft(event.target.value)}
                placeholder="New category name"
                aria-label="New category name"
                className="min-w-0 flex-1 rounded-xl border border-zinc-200 px-3 py-2 text-xs outline-none focus:border-zinc-400"
              />
              <button type="submit" className="rounded-xl bg-zinc-900 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-700">Add</button>
            </form>
          ) : null}
        </div>
      </section>

      <section className="mt-8" aria-labelledby="active-bench-title">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h2 id="active-bench-title" className="text-lg font-semibold text-zinc-900">Active Bench</h2>
            <p className="mt-0.5 text-xs text-zinc-500">Ideas and works in progress, without points or pressure.</p>
          </div>
          <span className="rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[10px] font-medium tabular-nums text-zinc-500">{activeProjects.length} projects</span>
        </div>
        {activeProjects.length ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {activeProjects.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                busy={busyId === project.id}
                onEdit={() => {
                  setInitialStatus(project.status);
                  setEditing(project);
                }}
                onDelete={() => void removeProject(project)}
                onSetStatus={(status) => void changeStatus(project, status)}
                onToggleNextStep={() => void toggleNextStep(project)}
                onAddToWeekly={() => void addProjectStepToWeekly(project)}
                linkedInventoryItems={(project.linked_supplies.length
                  ? project.linked_supplies
                  : project.linked_inventory_ids.map((inventory_item_id) => ({
                      inventory_item_id,
                      quantity_used: 1,
                    }))
                ).flatMap((supply) => {
                  const item = inventoryItems.find(
                    (entry) => entry.id === supply.inventory_item_id,
                  );
                  if (!item) return [];
                  return [{
                    item,
                    quantityUsed: supply.quantity_used,
                    collectionTitle:
                      inventoryCollections.find((entry) => entry.id === item.collection_id)?.title ??
                      "Inventory",
                  }];
                })}
                onToggleCurrents={() => void toggleCurrentsFeature(project)}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-5 py-12 text-center">
            <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-zinc-100 text-zinc-500"><Scissors className="size-5" aria-hidden /></div>
            <h3 className="mt-3 text-sm font-medium text-zinc-800">
              {search || categoryFilter !== "All" ? "No projects match these filters" : "A clear bench, ready for an idea"}
            </h3>
            <p className="mt-1 text-xs text-zinc-500">Start something small, or save an idea for later.</p>
            <button type="button" onClick={() => { setInitialStatus("active"); setEditing(null); }} className="mt-4 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-700">+ New Project</button>
          </div>
        )}
      </section>

      <section className="mt-12 border-t border-zinc-200 pt-8" aria-labelledby="finished-projects-title">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 id="finished-projects-title" className="text-lg font-semibold text-zinc-900">Finished Projects ({finishedCount})</h2>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-emerald-700">Made with care</span>
            </div>
            <p className="mt-0.5 text-xs text-zinc-500">A little gallery of things brought to life.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setInitialStatus("finished");
              setEditing(null);
            }}
            className="inline-flex w-fit items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100"
          >
            <Plus className="size-3.5" aria-hidden /> Backfill Finished Project
          </button>
        </div>
        {finishedProjects.length ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {finishedProjects.map((project) => (
              <FinishedCard
                key={project.id}
                project={project}
                onEdit={() => {
                  setInitialStatus("finished");
                  setEditing(project);
                }}
                onDelete={() => void removeProject(project)}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-5 py-10 text-center">
            <p className="text-sm font-medium text-zinc-700">Your finished makes will live here.</p>
            <p className="mt-1 text-xs text-zinc-500">Log a past project or move a current project to Finished.</p>
          </div>
        )}
      </section>

      {notice ? (
        <div role="status" className={`fixed bottom-5 left-1/2 z-[70] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-xl px-4 py-3 text-xs font-medium shadow-lg ${
          notice.startsWith("Could not") ? "bg-rose-700 text-white" : "bg-zinc-900 text-white"
        }`}>
          {notice.startsWith("Could not") ? null : <Check className="size-3.5 shrink-0" aria-hidden />}
          <span>{notice}</span>
          {!notice.startsWith("Could not") ? <ArrowUpRight className="size-3.5 shrink-0 opacity-60" aria-hidden /> : null}
        </div>
      ) : null}

      {editing !== undefined ? (
        <WipProjectModal
          key={editing?.id ?? `new-${initialStatus}`}
          project={editing}
          preselectedStatus={initialStatus}
          categories={categories}
          inventoryCollections={inventoryCollections}
          inventoryItems={inventoryItems}
          onInventoryItemsChange={setInventoryItems}
          onAddCategory={addCategory}
          onAddInventoryItem={addInventoryItem}
          onClose={() => setEditing(undefined)}
          onSave={saveProject}
        />
      ) : null}
    </main>
  );
}
