import { NextResponse } from "next/server"

import { createIntakeRoster } from "@/lib/backend"
import { backendFailure, requireAdmin } from "@/lib/route-helpers"

export const runtime = "nodejs"

export async function POST(req: Request) {
  const auth = await requireAdmin()
  if (!auth.ok) return auth.response
  try {
    return NextResponse.json(await createIntakeRoster(await req.json()), { status: 201 })
  } catch (err) {
    return backendFailure(err)
  }
}
