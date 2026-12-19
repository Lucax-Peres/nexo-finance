import { Tags, type Icon } from "@/components/icons";
import { food, health, home, income, leisure, shopping, sporadic, transport } from "@/components/icons/category";
import type { Category } from "@/lib/domain";
import { groupOf } from "@/lib/categories";

export const categoryIcons: Record<string, Icon> = {
  home,
  food,
  transport,
  shopping,
  health,
  leisure,
  sporadic,
  income,
};

/** A category's icon: its own, its group's, or a tag for the ones made by the household. */
export const categoryIcon = (id: string, categories: Category[]) =>
  categoryIcons[id] ?? categoryIcons[groupOf(id, categories)] ?? Tags;
