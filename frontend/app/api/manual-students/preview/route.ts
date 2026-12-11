import { NextResponse } from "next/server"
import { previewManualStudent } from "@/lib/backend"
import { backendFailure, requireAdmin } from "@/lib/route-helpers"

export const runtime = "nodejs"

export async function POST(req: Request) {
  const auth = await requireAdmin()
  if (!auth.ok) return auth.response
  try {
    const body = await req.json()
    return NextResponse.json(await previewManualStudent({ ...body, actor: auth.user.email || auth.user.name }))
  } catch (err) { return backendFailure(err) }
}
