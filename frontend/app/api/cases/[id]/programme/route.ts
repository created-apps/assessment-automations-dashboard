import { NextResponse } from "next/server"
import { z } from "zod"

import { setProgramme } from "@/lib/backend"
import { backendFailure, requireAdmin } from "@/lib/route-helpers"

const schema = z.object({ program_code: z.enum(["PPP", "RBP", "CMP", "ENC"]) })

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin()
  if (!auth.ok) return auth.response
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Choose PPP, RBP, CMP, or ENC." }, { status: 400 })
  const { id } = await params
  try {
    return NextResponse.json(await setProgramme(id, parsed.data.program_code))
  } catch (err) {
    return backendFailure(err)
  }
}
