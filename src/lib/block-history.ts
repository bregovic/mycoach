import { prisma } from "@/lib/prisma";

/** Bloky z posledních tréninků uživatele (nejnovější první) – plánovač je odsouvá. */
export async function recentBlockRuns(userId: string, take = 6): Promise<string[][]> {
  const logs = await prisma.workoutLog.findMany({
    where: { userId, data: { path: ["source"], equals: "bloky" } },
    orderBy: { createdAt: "desc" },
    take,
    select: { data: true },
  });
  return logs.map((l) => {
    const d = l.data as { blocks?: unknown } | null;
    return Array.isArray(d?.blocks) ? d!.blocks.filter((x): x is string => typeof x === "string") : [];
  });
}
