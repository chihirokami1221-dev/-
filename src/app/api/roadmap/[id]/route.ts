import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { roadmapItemUpdateSchema } from "@/lib/validation";
import { syncProgressWithStatus } from "@/lib/roadmapProgress";
import { syncIndividualGoalsForPhase, reconcileIndividualGoalsForDeletedRoadmapItem } from "@/lib/keyActionSync";
import { requireAuth, requireSameOrigin } from "@/lib/auth";
import { notFoundResponseOrNull, invalidReferenceResponseOrNull } from "@/lib/apiErrors";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authError = requireAuth(req);
  if (authError) return authError;

  const { id } = await params;
  const item = await prisma.roadmapItem.findUnique({ where: { id }, include: { category: true } });
  if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(item);
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authError = requireAuth(req);
  if (authError) return authError;
  const csrfError = requireSameOrigin(req);
  if (csrfError) return csrfError;

  const { id } = await params;
  const body = await req.json();
  const parsed = roadmapItemUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const existing = await prisma.roadmapItem.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const data = parsed.data;
  const nextStatus = data.status ?? existing.status;
  const basePercent = data.progressPercent ?? existing.progressPercent;
  const progressPercent = syncProgressWithStatus(nextStatus, basePercent);

  let updated;
  try {
    updated = await prisma.roadmapItem.update({
      where: { id },
      data: { ...data, progressPercent },
    });
  } catch (error) {
    const invalidRef = invalidReferenceResponseOrNull(error);
    if (invalidRef) return invalidRef;
    throw error;
  }

  if (data.startDate !== undefined || data.dueDate !== undefined) {
    await syncIndividualGoalsForPhase(id);
  }

  return NextResponse.json(updated);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authError = requireAuth(req);
  if (authError) return authError;
  const csrfError = requireSameOrigin(req);
  if (csrfError) return csrfError;

  const { id } = await params;
  // 計画ブロックの削除で、紐づく個別目標が一覧に残り続けないようにする(履歴がある個別目標は保護する)。
  await reconcileIndividualGoalsForDeletedRoadmapItem(id);
  try {
    await prisma.roadmapItem.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const notFound = notFoundResponseOrNull(error);
    if (notFound) return notFound;
    throw error;
  }
}
