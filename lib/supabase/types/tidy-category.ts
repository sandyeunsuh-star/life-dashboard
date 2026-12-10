export type TidyCategory = {
  id: string;
  user_id: string;
  icon_key: string;
  label: string;
  color_token: TidyCategoryColor;
  sort_order: number;
};

export type TidyCategoryColor =
  | "sky"
  | "emerald"
  | "zinc"
  | "purple"
  | "indigo"
  | "rose"
  | "amber"
  | "teal"
  | "orange"
  | "lime";

export const TIDY_CATEGORY_COLORS: {
  token: TidyCategoryColor;
  label: string;
  className: string;
}[] = [
  { token: "sky", label: "Sky", className: "bg-sky-100 text-sky-700 border-sky-200" },
  { token: "emerald", label: "Emerald", className: "bg-emerald-100 text-emerald-800 border-emerald-200" },
  { token: "zinc", label: "Zinc", className: "bg-zinc-100 text-zinc-700 border-zinc-200" },
  { token: "purple", label: "Purple", className: "bg-purple-100 text-purple-700 border-purple-200" },
  { token: "indigo", label: "Indigo", className: "bg-indigo-100 text-indigo-700 border-indigo-200" },
  { token: "rose", label: "Rose", className: "bg-rose-100 text-rose-700 border-rose-200" },
  { token: "amber", label: "Amber", className: "bg-amber-100 text-amber-800 border-amber-200" },
  { token: "teal", label: "Teal", className: "bg-teal-100 text-teal-800 border-teal-200" },
  { token: "orange", label: "Orange", className: "bg-orange-100 text-orange-800 border-orange-200" },
  { token: "lime", label: "Lime", className: "bg-lime-100 text-lime-800 border-lime-200" },
];
