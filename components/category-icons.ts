import {
  Banknote,
  Car,
  Heart,
  House,
  ShoppingBag,
  Sparkles,
  Tags,
  Utensils,
  Zap,
} from "lucide-react";
import type { Category } from "@/lib/domain";
import { groupOf } from "@/lib/categories";

export const categoryIcons: Record<string, typeof House> = {
  home: House,
  food: Utensils,
  transport: Car,
  shopping: ShoppingBag,
  health: Heart,
  leisure: Sparkles,
  sporadic: Zap,
  income: Banknote,
};

/** A category's icon: its own, its group's, or a tag for the ones made by the household. */
export const categoryIcon = (id: string, categories: Category[]) =>
  categoryIcons[id] ?? categoryIcons[groupOf(id, categories)] ?? Tags;
