"use client"

import * as React from "react"
import { CalendarClock, Code2, GraduationCap, Headset, Lightbulb, Microscope, Rocket, UserCheck, UserPlus } from "lucide-react"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { AssessmentDialog } from "@/components/actions/assessment-dialog"
import { MeetingDialog } from "@/components/actions/meeting-dialog"
import { MentorDialog } from "@/components/actions/mentor-dialog"
import { ProjectSetupDialog } from "@/components/actions/project-setup-dialog"
import { PocOwnerDialog } from "@/components/actions/poc-owner-dialog"
import { ProgrammeDialog } from "@/components/actions/programme-dialog"
import { ResearchMentorDialog } from "@/components/actions/research-mentor-dialog"
import { SrmDialog } from "@/components/actions/srm-dialog"
import { useCanSendActions } from "@/components/auth/auth-provider"
import { StoppedBadge } from "@/components/stop-operations"
import type { GroupCase, Mentor } from "@/lib/types"

type ActionId = "programme" | "poc-owner" | "cs" | "prototyping" | "meeting" | "mentor" | "research-mentor" | "srm" | "project-setup" | null

export function ActionsBar({
  groupCase,
  mentors,
  onDone,
}: {
  groupCase: GroupCase
  mentors: Mentor[]
  onDone: () => void
}) {
  const [active, setActive] = React.useState<ActionId>(null)
  const close = () => setActive(null)
  // Stopping is permanent, so the buttons go dead rather than failing on the
  // server. The server refuses these anyway -- this is so nobody composes a
  // message for a family that was never going to receive it.
  const stopped = Boolean(groupCase.operations_stopped_at)
  const canSend = useCanSendActions() && !stopped

  const programmeMissing = !groupCase.program_code
  const programmeLocked = Boolean(groupCase.poc_owner_id)
  const commonBlock = programmeMissing ? "Choose the programme before continuing" : null

  const actions = [
    {
      id: "programme" as const,
      label: groupCase.program_code
        ? `Programme: ${groupCase.program_label ?? groupCase.program_code}`
        : "Choose programme",
      description: programmeLocked ? "Locked after permanent POC assignment" : "Set PPP, RBP, CMP, or ENC",
      icon: GraduationCap,
      disabledReason: programmeLocked ? "The programme is locked after the permanent POC assignment" : null,
    },
    {
      id: "poc-owner" as const,
      label: groupCase.poc_owner_id ? "POC owner assigned" : "Assign POC owner",
      description: "Aashna, Dhruv, or Urja; first entry wins",
      icon: UserCheck,
      disabledReason: commonBlock
        ?? (groupCase.stage === "AWAITING_JOIN" ? "Wait until the family has joined and the welcome has been sent" : null)
        ?? (groupCase.poc_owner_id ? "The permanent POC owner is already assigned" : null),
    },
    {
      id: "cs" as const,
      label: "CS assessment",
      description: "Send the Computer Science task",
      icon: Code2,
      disabledReason: commonBlock,
    },
    {
      id: "prototyping" as const,
      label: "Prototyping",
      description: "Send the Prototyping task",
      icon: Lightbulb,
      disabledReason: commonBlock,
    },
    {
      id: "meeting" as const,
      label: "Booking link",
      description: "Send a call scheduling link",
      icon: CalendarClock,
      disabledReason: commonBlock,
    },
    {
      id: "mentor" as const,
      label: "Introduce mentor",
      description: "Assign and introduce a mentor",
      icon: UserPlus,
      disabledReason: commonBlock,
    },
    {
      id: "srm" as const,
      label: "Introduce SRM",
      description: "Introduce the family's SRM",
      icon: Headset,
      disabledReason: commonBlock,
    },
    {
      id: "project-setup" as const,
      label: "Project setup",
      description: "Queue the Stage 5 automation",
      icon: Rocket,
      disabledReason: commonBlock,
    },
    ...(groupCase.program_code === "RBP" ? [{
      id: "research-mentor" as const,
      label: groupCase.research_mentor_name ? "Replace research mentor" : "Assign research mentor",
      description: groupCase.research_mentor_name
        ? `Currently ${groupCase.research_mentor_name}`
        : "Introduce and make them the Cosmic project mentor",
      icon: Microscope,
      disabledReason: groupCase.mentor_intro_sent_at ? null : "Introduce the regular mentor first",
    }] : []),
  ].filter((action) => {
    if (groupCase.program_code !== "CMP") return true
    return action.id !== "mentor" && action.id !== "project-setup"
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2 text-base">
          Actions
          {stopped ? (
            <StoppedBadge />
          ) : !canSend ? (
            <Badge variant="secondary" className="font-normal">
              Read-only
            </Badge>
          ) : null}
        </CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {actions.map((a) => {
          const Icon = a.icon
          const button = (
            <Button
              variant="outline"
              className="h-auto w-full flex-col items-start gap-1 p-3 text-left"
              onClick={() => setActive(a.id)}
              disabled={!canSend || Boolean(a.disabledReason)}
            >
              <span className="flex items-center gap-2 font-medium">
                <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
                {a.label}
              </span>
              <span className="text-xs font-normal text-muted-foreground">
                {a.description}
              </span>
            </Button>
          )

          if (canSend && !a.disabledReason) {
            return <React.Fragment key={a.id}>{button}</React.Fragment>
          }

          return (
            <Tooltip key={a.id}>
              <TooltipTrigger render={<span className="flex" />}>
                {button}
              </TooltipTrigger>
              <TooltipContent>
                {a.disabledReason
                  ?? (stopped
                  ? "Operations are stopped for this project"
                  : "Read-only access — ask an admin to send this")}
              </TooltipContent>
            </Tooltip>
          )
        })}
      </CardContent>

      <ProgrammeDialog
        groupCase={groupCase}
        open={active === "programme"}
        onOpenChange={(o) => (o ? setActive("programme") : close())}
        onDone={onDone}
      />
      <PocOwnerDialog
        groupCase={groupCase}
        open={active === "poc-owner"}
        onOpenChange={(o) => (o ? setActive("poc-owner") : close())}
        onDone={onDone}
      />

      <AssessmentDialog
        kind="CS"
        groupCase={groupCase}
        open={active === "cs"}
        onOpenChange={(o) => (o ? setActive("cs") : close())}
        onDone={onDone}
      />
      <AssessmentDialog
        kind="PROTOTYPING"
        groupCase={groupCase}
        open={active === "prototyping"}
        onOpenChange={(o) => (o ? setActive("prototyping") : close())}
        onDone={onDone}
      />
      <MeetingDialog
        groupCase={groupCase}
        open={active === "meeting"}
        onOpenChange={(o) => (o ? setActive("meeting") : close())}
        onDone={onDone}
      />
      <MentorDialog
        groupCase={groupCase}
        mentors={mentors}
        open={active === "mentor"}
        onOpenChange={(o) => (o ? setActive("mentor") : close())}
        onDone={onDone}
      />
      <ResearchMentorDialog
        groupCase={groupCase}
        mentors={mentors}
        open={active === "research-mentor"}
        onOpenChange={(o) => (o ? setActive("research-mentor") : close())}
        onDone={onDone}
      />
      <SrmDialog
        groupCase={groupCase}
        open={active === "srm"}
        onOpenChange={(o) => (o ? setActive("srm") : close())}
        onDone={onDone}
      />
      <ProjectSetupDialog
        groupCase={groupCase}
        open={active === "project-setup"}
        onOpenChange={(o) => (o ? setActive("project-setup") : close())}
        onDone={onDone}
      />
    </Card>
  )
}
