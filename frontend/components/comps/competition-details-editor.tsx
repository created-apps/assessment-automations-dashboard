import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import type { CompetitionOverview, TemplateDetailsFields } from "@/lib/comps"

function TextField({ label, value, onChange, type = "text", multiline = false, required = false }: {
  label: string
  value?: string | null
  onChange: (value: string) => void
  type?: "text" | "date" | "url"
  multiline?: boolean
  required?: boolean
}) {
  return (
    <label className="grid gap-1.5">
      <span className="font-medium">{label}</span>
      {multiline
        ? <Textarea value={value ?? ""} onChange={(event) => onChange(event.target.value)} />
        : <Input value={value ?? ""} type={type} required={required} onChange={(event) => onChange(event.target.value)} />}
    </label>
  )
}

export function TemplateDetailsEditor({ value, onChange }: {
  value: TemplateDetailsFields
  onChange: (value: TemplateDetailsFields) => void
}) {
  return (
    <div className="grid gap-3">
      <TextField label="Name" value={value.name} required onChange={(name) => onChange({ ...value, name })} />
      <TextField label="Description" value={value.description} multiline onChange={(description) => onChange({ ...value, description })} />
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="Final deadline" type="date" value={value.final_deadline}
          onChange={(final_deadline) => onChange({ ...value, final_deadline })} />
        <TextField label="Matcher listing slug" value={value.comp_ai_slug}
          onChange={(comp_ai_slug) => onChange({ ...value, comp_ai_slug })} />
      </div>
      <TextField label="Compliance warning" value={value.compliance_warning} multiline
        onChange={(compliance_warning) => onChange({ ...value, compliance_warning })} />
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={value.downloads_enabled}
          onChange={(event) => onChange({ ...value, downloads_enabled: event.target.checked })} />
        Offer generated .docx downloads
      </label>
    </div>
  )
}

const overviewFacts = {
  name: "Name",
  tagline: "Tagline",
  focus: "Focus",
  participation: "Participation",
  eligibility: "Eligibility",
} as const

const roadmapSlots = {
  now: "Now",
  afterReview: "After mentor review",
  then: "Later",
} as const

function ItemHeading({ title, onRemove }: { title: string; onRemove: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="font-medium">{title}</span>
      <Button type="button" variant="ghost" size="sm" aria-label={`Remove ${title}`} onClick={onRemove}>Remove</Button>
    </div>
  )
}

export function PublishedDetailsEditor({ value, onChange }: {
  value: CompetitionOverview
  onChange: (value: CompetitionOverview) => void
}) {
  const stages = value.stages ?? []
  const rules = value.rules ?? []
  const links = value.links ?? []

  return (
    <div className="grid gap-5">
      <div className="grid gap-3 sm:grid-cols-2">
        {Object.entries(overviewFacts).map(([field, label]) => {
          const key = field as keyof typeof overviewFacts
          return <TextField key={key} label={label} value={value[key]} onChange={(text) => onChange({ ...value, [key]: text })} />
        })}
        <TextField label="Official website" type="url" value={value.officialWebsite?.url}
          onChange={(url) => onChange({ ...value, officialWebsite: { label: "Official website", url } })} />
      </div>
      <section className="grid gap-3">
        <h3 className="font-semibold">Stages</h3>
        {stages.map((stage, index) => {
          const changeStage = (fields: Partial<typeof stage>) =>
            onChange({ ...value, stages: stages.map((item) => item === stage ? { ...item, ...fields } : item) })
          const deliverables = stage.deliverables ?? []
          return (
            <div key={stage.key} className="grid gap-3 rounded-lg border p-3">
              <ItemHeading title={`Stage ${index + 1}`} onRemove={() => onChange({ ...value, stages: stages.filter((item) => item !== stage) })} />
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField label="Stage name" value={stage.name} onChange={(name) => changeStage({ name })} />
                <TextField label="Deadline" type="date" value={stage.deadline?.date} onChange={(date) => changeStage({ deadline: { date } })} />
              </div>
              <TextField label="Stage description" value={stage.description} multiline onChange={(description) => changeStage({ description })} />
              <TextField label="Includes (comma separated)" value={stage.includes?.join(",")}
                onChange={(includes) => changeStage({ includes: includes.split(",") })} />
              {deliverables.map((deliverable, number) => {
                const changeDeliverable = (fields: Partial<typeof deliverable>) =>
                  changeStage({ deliverables: deliverables.map((item) => item === deliverable ? { ...item, ...fields } : item) })
                return (
                  <div key={number} className="grid gap-3 rounded-md border p-3">
                    <ItemHeading title={`Deliverable ${number + 1}`}
                      onRemove={() => changeStage({ deliverables: deliverables.filter((item) => item !== deliverable) })} />
                    <TextField label="Title" value={deliverable.title} onChange={(title) => changeDeliverable({ title })} />
                    <TextField label="Requirement" value={deliverable.requirement} onChange={(requirement) => changeDeliverable({ requirement })} />
                    <TextField label="Note" value={deliverable.note} onChange={(note) => changeDeliverable({ note })} />
                  </div>
                )
              })}
              <Button type="button" variant="outline" size="sm" className="justify-self-start"
                onClick={() => changeStage({ deliverables: [...deliverables, { title: "", requirement: "", note: "" }] })}>
                Add deliverable
              </Button>
            </div>
          )
        })}
        <Button type="button" variant="outline" size="sm" className="justify-self-start"
          onClick={() => onChange({ ...value, stages: [...stages, { key: crypto.randomUUID(), name: "" }] })}>Add stage</Button>
      </section>
      <section className="grid gap-3">
        <h3 className="font-semibold">Rules</h3>
        {rules.map((rule, index) => (
          <div key={index} className="grid gap-3 rounded-lg border p-3">
            <ItemHeading title={`Rule ${index + 1}`} onRemove={() => onChange({ ...value, rules: rules.filter((item) => item !== rule) })} />
            <TextField label="Rule name" value={rule.label}
              onChange={(label) => onChange({ ...value, rules: rules.map((item) => item === rule ? { ...rule, label } : item) })} />
            <TextField label="Rule text" value={rule.text} multiline
              onChange={(text) => onChange({ ...value, rules: rules.map((item) => item === rule ? { ...rule, text } : item) })} />
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="justify-self-start"
          onClick={() => onChange({ ...value, rules: [...rules, { label: "", text: "" }] })}>Add rule</Button>
      </section>
      <section className="grid gap-3">
        <h3 className="font-semibold">Links</h3>
        {links.map((link, index) => (
          <div key={index} className="grid gap-3 rounded-lg border p-3">
            <ItemHeading title={`Link ${index + 1}`} onRemove={() => onChange({ ...value, links: links.filter((item) => item !== link) })} />
            <TextField label="Link label" value={link.label}
              onChange={(label) => onChange({ ...value, links: links.map((item) => item === link ? { ...link, label } : item) })} />
            <TextField label="URL" type="url" value={link.url}
              onChange={(url) => onChange({ ...value, links: links.map((item) => item === link ? { ...link, url } : item) })} />
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="justify-self-start"
          onClick={() => onChange({ ...value, links: [...links, { label: "", url: "" }] })}>Add link</Button>
      </section>
      <section className="grid gap-3">
        <h3 className="font-semibold">Submission roadmap</h3>
        {Object.entries(roadmapSlots).map(([slot, label]) => {
          const key = slot as keyof typeof roadmapSlots
          const item = value.roadmap?.[key]
          return (
            <fieldset key={key} className="grid gap-3 rounded-lg border p-3">
              <legend className="px-1 font-medium">{label}</legend>
              <TextField label="Title" value={item?.title}
                onChange={(title) => onChange({ ...value, roadmap: { ...value.roadmap, [key]: { title, text: item?.text ?? null } } })} />
              <TextField label="Instructions" value={item?.text} multiline
                onChange={(text) => onChange({ ...value, roadmap: { ...value.roadmap, [key]: { title: item?.title ?? null, text } } })} />
            </fieldset>
          )
        })}
      </section>
    </div>
  )
}
