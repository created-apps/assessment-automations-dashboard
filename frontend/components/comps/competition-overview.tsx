import { websiteHref, type CompetitionOverview } from "@/lib/comps"

export function CompetitionOverviewContent({ overview }: { overview: CompetitionOverview }) {
  const facts = [
    ["Focus", overview.focus],
    ["Participation", overview.participation],
    ["Eligibility", overview.eligibility],
  ].filter(([, value]) => value)
  const resources = [overview.officialWebsite, ...(overview.links ?? [])]
    .flatMap((link) => {
      const href = link?.url && websiteHref(link.url)
      return link && href ? [{ ...link, href }] : []
    })
  const roadmap = [overview.roadmap?.now, overview.roadmap?.afterReview, overview.roadmap?.then]
    .filter((item) => item?.title || item?.text)

  return (
    <div className="space-y-4 break-words text-sm">
      {overview.tagline && <p>{overview.tagline}</p>}
      {facts.length > 0 && (
        <dl className="grid gap-3 sm:grid-cols-3">
          {facts.map(([label, value]) => (
            <div key={label} className="rounded-lg border p-3">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="mt-1">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {Boolean(overview.stages?.length) && (
        <section className="space-y-2">
          <h3 className="font-semibold">Stages</h3>
          {overview.stages?.map((stage) => (
            <article key={stage.key} className="space-y-2 rounded-lg border p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="font-medium">{stage.name}</h4>
                {stage.deadline?.date && (
                  <time className="text-xs text-muted-foreground" dateTime={stage.deadline.date}>{stage.deadline.date}</time>
                )}
              </div>
              {stage.description && <p className="text-muted-foreground">{stage.description}</p>}
              {Boolean(stage.deliverables?.length) && (
                <ul className="list-disc space-y-1.5 pl-5">
                  {stage.deliverables?.map((deliverable, index) => (
                    <li key={`${deliverable.title}-${index}`}>
                      <span className="font-medium">{deliverable.title}</span>
                      {deliverable.requirement && <p>{deliverable.requirement}</p>}
                      {deliverable.note && <p className="text-muted-foreground">{deliverable.note}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </section>
      )}
      {Boolean(overview.rules?.length) && (
        <section className="space-y-2">
          <h3 className="font-semibold">Rules</h3>
          <ul className="list-disc space-y-1.5 pl-5">
            {overview.rules?.map((rule, index) => (
              <li key={`${rule.label}-${index}`}>
                <span className="font-medium">{rule.label}</span>
                {rule.text && <p>{rule.text}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {roadmap.length > 0 && (
        <section className="space-y-2">
          <h3 className="font-semibold">Submission roadmap</h3>
          <ol className="list-decimal space-y-1.5 pl-5">
            {roadmap.map((item, index) => (
              <li key={index}>
                {item?.title && <span className="font-medium">{item.title}</span>}
                {item?.text && <p>{item.text}</p>}
              </li>
            ))}
          </ol>
        </section>
      )}
      {resources.length > 0 && (
        <section className="space-y-2">
          <h3 className="font-semibold">Links</h3>
          <ul className="space-y-1">
            {resources.map(({ href, label }, index) => (
              <li key={`${href}-${index}`}>
                <a href={href} target="_blank" rel="noreferrer" className="underline underline-offset-4">{label || href}</a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
