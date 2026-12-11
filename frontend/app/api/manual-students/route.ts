import { NextResponse } from "next/server"

import { createManualStudent, listManualStudents, previewManualStudent } from "@/lib/backend"
import { backendFailure, requireAdmin } from "@/lib/route-helpers"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  const auth = await requireAdmin()
  if (!auth.ok) return auth.response
  try { return NextResponse.json(await listManualStudents()) }
  catch (err) { return backendFailure(err) }
}

export async function POST(req: Request) {
  const auth = await requireAdmin()
  if (!auth.ok) return auth.response
  try {
    const body = await req.json()
    const actor = auth.user.email || auth.user.name
    if (new URL(req.url).searchParams.get("preview") === "1") {
      return NextResponse.json(await previewManualStudent({ ...body, actor }))
    }
    return NextResponse.json(await createManualStudent({ ...body, actor }), { status: 201 })
  } catch (err) { return backendFailure(err) }
}
