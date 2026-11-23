import { NextResponse } from "next/server"
import { z } from "zod"

import { assignResearchMentor } from "@/lib/backend"
import { backendFailure, requireAdmin } from "@/lib/route-helpers"

const schema = z.object({
  mentor: z.string().trim().min(1),
  variant: z.string().trim().min(1).optional(),
})

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin()
  if (!auth.ok) return auth.response
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Choose a research mentor." }, { status: 400 })
  const { id } = await params
  try {
    return NextResponse.json(await assignResearchMentor(id, parsed.data.mentor, parsed.data.variant))
  } catch (err) {
    return backendFailure(err)
  }
}
