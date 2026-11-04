import { z } from "zod";
export const importProfileSchema = z
  .object({
    id: z.string().max(100),
    name: z.string().trim().min(1).max(80),
    account: z.string().trim().min(1).max(80),
    headers: z.array(z.string().max(200)).min(3).max(100),
    columns: z.object({
      date: z.number().int().min(0).max(99),
      description: z.number().int().min(0).max(99),
      amount: z.number().int().min(0).max(99),
      id: z.number().int().min(0).max(99).optional(),
      balance: z.number().int().min(0).max(99).optional(),
    }),
  })
  .refine(
    (p) =>
      new Set(
        [
          p.columns.date,
          p.columns.description,
          p.columns.amount,
          p.columns.id,
          p.columns.balance,
        ].filter((v) => v !== undefined),
      ).size ===
      [
        p.columns.date,
        p.columns.description,
        p.columns.amount,
        p.columns.id,
        p.columns.balance,
      ].filter((v) => v !== undefined).length,
    "Colunas devem ser diferentes.",
  );
export const settlementSchema = z.object({
  id: z.string().max(100),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amount: z.number().int().safe().min(1).max(100000000000),
  from: z.union([z.literal(1), z.literal(2)]),
  note: z.string().max(160),
});
export type ImportProfile = z.infer<typeof importProfileSchema>;
export function profileHeader(rows: unknown[][], profile: ImportProfile) {
  return rows.slice(0, 50).findIndex(
    (row) =>
      row.length === profile.headers.length &&
      row.every(
        (value, index) =>
          String(value ?? "")
            .trim()
            .toLocaleLowerCase() ===
          profile.headers[index].trim().toLocaleLowerCase(),
      ),
  );
}
