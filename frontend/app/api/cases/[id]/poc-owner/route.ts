import { NextResponse } from "next/server"
import { z } from "zod"

import { assignPocOwner } from "@/lib/backend"
import { backendFailure, requireAdmin } from "@/lib/route-helpers"

const schema = z.object({ poc_owner_id: z.string().uuid() })

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin()
  if (!auth.ok) return auth.response
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Choose a POC owner." }, { status: 400 })
  const { id } = await params
  try {
    return NextResponse.json(
      await assignPocOwner(id, parsed.data.poc_owner_id, auth.user.name),
      { status: 201 },
    )
  } catch (err) {
    return backendFailure(err)
  }
}
