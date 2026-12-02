"use client"

import useSWR from "swr"

import {
  getCase,
  getCaseActions,
  getCaseStudents,
  getProjectSetup,
  getQueue,
  listCaseSummaries,
  listCurriculumSubjects,
  listMentors,
  listIntakeStudents,
  listPocOwners,
} from "@/lib/api"

export function useCases() {
  return useSWR("cases", () => listCaseSummaries())
}

export function useCase(id: string | null) {
  return useSWR(id ? ["case", id] : null, () => getCase(id as string))
}

export function useCaseActions(id: string | null) {
  return useSWR(id ? ["case-actions", id] : null, () =>
    getCaseActions(id as string),
  )
}

export function useCaseStudents(id: string | null) {
  return useSWR(id ? ["case-students", id] : null, () =>
    getCaseStudents(id as string),
  )
}

export function useIntakeStudents() {
  return useSWR("intake-students", () => listIntakeStudents())
}

export function useMentors() {
  return useSWR("mentors", () => listMentors())
}

export function usePocOwners() {
  return useSWR("poc-owners", () => listPocOwners())
}

export function useProjectSetup(id: string | null) {
  return useSWR(id ? ["project-setup", id] : null, () =>
    getProjectSetup(id as string),
  )
}

/** What is lined up for a case, in the order it will run. */
export function useQueue(id: string | null) {
  return useSWR(id ? ["queue", id] : null, () => getQueue(id as string))
}

export function useCurriculumSubjects() {
  return useSWR("curriculum-subjects", () => listCurriculumSubjects())
}
