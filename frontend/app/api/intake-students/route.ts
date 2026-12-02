import { NextResponse } from "next/server"

import { listIntakeStudents } from "@/lib/backend"
import { backendFailure, requireUser } from "@/lib/route-helpers"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  try {
    return NextResponse.json(await listIntakeStudents())
  } catch (err) {
    return backendFailure(err)
  }
}
