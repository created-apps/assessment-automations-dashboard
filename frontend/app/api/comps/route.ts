import { NextResponse } from "next/server"
import {
  getCompetitionListing, getCompetitionMasterlist, getCompetitionTemplate, getCompetitionTemplates,
  publishCompetitionOverview, runCompetitionAction, updateCompetitionListing, updateCompetitionTemplate,
} from "@/lib/backend"
import { backendFailure, requireAdmin, requireUser } from "@/lib/route-helpers"

export const maxDuration = 60

export async function GET(req: Request) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  try {
    const params = new URL(req.url).searchParams
    const listingId = params.get("listing_id")
    if (listingId) return NextResponse.json(await getCompetitionListing(listingId))
    const templateId = params.get("template_id")
    if (templateId) return NextResponse.json(await getCompetitionTemplate(templateId))
    if (params.get("view") === "templates") return NextResponse.json(await getCompetitionTemplates())
    return NextResponse.json(await getCompetitionMasterlist())
  } catch (error) {
    return backendFailure(error)
  }
}

export async function POST(req: Request) {
  const auth = await requireAdmin()
  if (!auth.ok) return NextResponse.json(
    { error: auth.response.status === 401 ? "Sign in to continue." : "Only admins can manage competitions." },
    { status: auth.response.status },
  )

  const action = new URL(req.url).searchParams.get("action")
  if (action !== "extract" && action !== "save" && action !== "index") {
    return NextResponse.json({ error: "Unknown competition action." }, { status: 400 })
  }
  const multipart = action === "extract" || action === "save"
  if (multipart && Number(req.headers.get("content-length")) > 5 * 1024 * 1024) {
    return NextResponse.json({ error: "The competition form exceeds 5 MB." }, { status: 413 })
  }
  let body: unknown
  try {
    body = multipart ? await req.formData() : await req.json()
  } catch {
    return NextResponse.json({ error: "Invalid competition form." }, { status: 400 })
  }
  if (body instanceof FormData) {
    const file = body.get("file")
    if (file instanceof File && file.size > 4 * 1024 * 1024) {
      return NextResponse.json({ error: "Choose a PDF of 4 MB or less." }, { status: 413 })
    }
  }
  try {
    return NextResponse.json(await runCompetitionAction(action, body))
  } catch (error) {
    return backendFailure(error)
  }
}

async function writeCompetitionRecord(
  req: Request, parameter: "listing_id" | "template_id", write: (id: string, body: unknown) => Promise<unknown>,
) {
  const auth = await requireAdmin()
  if (!auth.ok) return NextResponse.json(
    { error: auth.response.status === 401 ? "Sign in to continue." : "Only admins can manage competitions." },
    { status: auth.response.status },
  )
  const id = new URL(req.url).searchParams.get(parameter)
  if (!id) return NextResponse.json({ error: "Choose a competition record." }, { status: 400 })
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "Invalid competition details." }, { status: 400 })
  }
  try {
    return NextResponse.json(await write(id, body))
  } catch (error) {
    return backendFailure(error)
  }
}

export async function PATCH(req: Request) {
  if (new URL(req.url).searchParams.has("listing_id")) {
    return writeCompetitionRecord(req, "listing_id", updateCompetitionListing)
  }
  return writeCompetitionRecord(req, "template_id", updateCompetitionTemplate)
}

export async function PUT(req: Request) {
  return writeCompetitionRecord(req, "template_id", publishCompetitionOverview)
}
