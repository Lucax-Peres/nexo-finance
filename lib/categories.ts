import type { Category } from "./domain";

/**
 * Subcategories: a category may sit inside another one ("Delivery" inside
 * "Alimentação"). Only one level: a group cannot itself be inside a group.
 */
export const parentOf = (id: string, categories: Category[]) =>
  categories.find((c) => c.id === id)?.parent;

/** The group an entry's category adds up to in the charts (itself when top level). */
export function groupOf(id: string, categories: Category[]) {
  const parent = parentOf(id, categories);
  return parent && categories.some((c) => c.id === parent) ? parent : id;
}

/** Whether `id` is the chosen category or one of its subcategories. */
export const inCategory = (id: string, chosen: string, categories: Category[]) =>
  id === chosen || parentOf(id, categories) === chosen;

export const childrenOf = (id: string, categories: Category[]) =>
  categories.filter((c) => c.parent === id);

/** Each group followed by its subcategories, in the household's order. */
export function orderedCategories(categories: Category[]) {
  const known = new Set(categories.map((c) => c.id));
  const top = categories.filter((c) => !c.parent || !known.has(c.parent));
  return top.flatMap((c) => [c, ...childrenOf(c.id, categories)]);
}

/** "Alimentação › Delivery" for a subcategory, the name otherwise. */
export function categoryLabel(c: Category, categories: Category[]) {
  const parent = c.parent && categories.find((p) => p.id === c.parent);
  return parent ? `${parent.name} › ${c.name}` : c.name;
}

/**
 * Why `parent` cannot hold `id`, or null when it can. A group cannot go inside
 * another group, and a subcategory cannot hold others.
 */
export function parentProblem(
  id: string,
  parent: string | null,
  categories: Category[],
) {
  if (!parent) return null;
  const target = categories.find((c) => c.id === parent);
  if (!target || parent === id) return "Escolha outra categoria principal.";
  if (target.parent) return "Uma subcategoria não pode ter subcategorias.";
  if (childrenOf(id, categories).length)
    return "Esta categoria já tem subcategorias e não pode ficar dentro de outra.";
  return null;
}
