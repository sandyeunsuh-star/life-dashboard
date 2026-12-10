import * as Lucide from "lucide-react";
import type { LucideIcon } from "lucide-react";

const GROUPS = [
  {
    label: "Cleaning & Upkeep",
    icons: [
      "Wand2", "Sparkles", "Trash2", "Recycle", "SprayCan", "Droplets", "Wind",
      "Bath", "Brush", "Eraser", "Layers", "PackageCheck", "Archive", "Box",
      "CheckCircle2", "Broom", "House", "Sofa", "DoorOpen", "Toilet", "ShowerHead",
      "Fan", "Heater", "AirVent", "Paintbrush", "PlugZap",
    ],
  },
  {
    label: "Laundry & Wardrobe",
    icons: [
      "Shirt", "WashingMachine", "Scissors", "Ruler", "Tag", "ShoppingBag",
      "Footprints", "Watch", "Glasses", "Crown",       "Package",
      "ShoppingCart", "BriefcaseBusiness", "Backpack", "Gem", "Shirt",
    ],
  },
  {
    label: "Kitchen & Food",
    icons: [
      "Utensils", "CookingPot", "Coffee", "CupSoda", "Soup", "Apple",
      "Croissant", "CakeSlice", "Refrigerator", "Flame", "ChefHat", "Salad",
      "Cherry", "Banana", "Carrot", "Fish", "Wine", "Sandwich", "Pizza",
      "Milk", "Egg", "Beef", "Popcorn",       "IceCreamBowl", "Cookie", "GlassWater",
    ],
  },
  {
    label: "Plants & Outdoors",
    icons: [
      "Leaf", "Sprout", "Flower2", "Trees", "Sun", "CloudRain", "Umbrella",
      "Compass", "Mountain", "Tent",       "TreePine", "TreeDeciduous", "CloudSun",
      "Cloud", "Snowflake", "Waves",       "Fence", "Bug", "Bird",
      "Clover", "Axe", "Shovel",       "Pickaxe", "TentTree", "Globe",
    ],
  },
  {
    label: "Home Lab, Tech & Admin",
    icons: [
      "Home", "Wrench", "Hammer", "Drill", "Laptop", "Smartphone", "Wifi",
      "HardDrive", "Plug", "Lightbulb", "KeyRound", "Lock", "FileText",
      "Receipt", "CreditCard", "Mail", "Server", "Database", "Keyboard",
      "Mouse", "Printer", "Cable", "BatteryCharging", "FolderOpen", "FileCheck",
      "ClipboardCheck", "CalendarCheck", "Wallet", "Router", "Monitor",
      "Tablet", "Settings", "SlidersHorizontal", "ShieldCheck", "Search",
      "CloudCog", "Bell", "Link", "Pencil", "ListChecks", "ClipboardList",
    ],
  },
  {
    label: "Finance & Money",
    icons: [
      "Wallet", "CreditCard", "Landmark", "PiggyBank", "Receipt", "Coins",
      "BadgeDollarSign",
    ],
  },
  {
    label: "Creative, Books & Wellness",
    icons: [
      "Heart", "Palette", "PenTool", "BookOpen", "Music", "Headphones", "Tv",
      "Film", "Camera", "Gamepad2", "Dumbbell", "Bike", "BedDouble", "Moon",
      "Smile", "PawPrint", "Cat", "Dog", "BookMarked", "NotebookPen",
      "Mic", "Podcast", "Drama", "Puzzle", "Brain", "HandHeart",
      "PersonStanding", "Footprints", "Timer", "Clock3", "Activity", "Flower",
      "Baby", "Accessibility", "Sparkle", "Gift", "Trophy", "Medal", "Star",
      "MountainSnow",
    ],
  },
] as const;

const ICON_KEYWORDS: Record<string, string> = {
  wallet: "finance money pay budget",
  "credit-card": "finance money bills pay",
  landmark: "finance money bank rent",
  "piggy-bank": "finance money budget savings",
  receipt: "finance money bills pay",
  coins: "finance money budget",
  "badge-dollar-sign": "finance money rent pay",
};

export type TidyIconGroup = (typeof GROUPS)[number]["label"];

function iconKey(name: string) {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Za-z])([0-9]+)/g, "$1-$2")
    .toLowerCase();
}

export type TidyIconEntry = {
  name: string;
  key: string;
  group: TidyIconGroup;
  icon: LucideIcon;
  keywords?: string;
};

function resolveIcon(name: string): LucideIcon | null {
  const candidate = Lucide[name as keyof typeof Lucide];
  if (typeof candidate !== "function" && (typeof candidate !== "object" || candidate === null)) {
    return null;
  }
  return candidate as LucideIcon;
}

export const TIDY_ICON_CATALOG: TidyIconEntry[] = GROUPS.flatMap((group) =>
  [...new Set(group.icons)].flatMap((name) => {
    const icon = resolveIcon(name);
    const key = iconKey(name);
    return icon
      ? [{
          name,
          key,
          group: group.label,
          icon,
          keywords: ICON_KEYWORDS[key],
        }]
      : [];
  }),
);

const ICON_BY_KEY = new Map(
  TIDY_ICON_CATALOG.map((entry) => [entry.key, entry]),
);

export function tidyLucideIcon(key: string) {
  return ICON_BY_KEY.get(key)?.icon ?? null;
}

export function tidyIconKeyFromName(name: string) {
  return iconKey(name);
}
