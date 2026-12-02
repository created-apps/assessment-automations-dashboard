"use client"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { useCaseStudents } from "@/hooks/use-data"

export function StudentsPanel({ caseId }: { caseId: string }) {
  const { data, isLoading } = useCaseStudents(caseId)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between text-base">
          Students
          {data ? <Badge variant="secondary">{data.length}</Badge> : null}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {isLoading ? <Skeleton className="h-16 w-full" /> : null}
        {data?.map((student) => (
          <div key={student.id} className="rounded-lg border p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">{student.student_name}</span>
              {student.is_primary ? <Badge>Primary</Badge> : null}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {student.student_email ?? "No email"} · {student.student_phone ?? "No phone"}
            </p>
            <p className="text-xs text-muted-foreground">
              Parent: {student.parent_name ?? "Unknown"} · {student.parent_phone ?? "No phone"}
            </p>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
