import { NextResponse } from "next/server"
import { retryManualStudent } from "@/lib/backend"
import { backendFailure, requireAdmin } from "@/lib/route-helpers"

export const runtime = "nodejs"

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin()
  if (!auth.ok) return auth.response
  try {
    const { id } = await params
    return NextResponse.json(await retryManualStudent(id))
  } catch (err) { return backendFailure(err) }
}
