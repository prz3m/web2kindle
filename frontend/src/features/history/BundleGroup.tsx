import type { SentBundle } from '../../api/types'
import * as Accordion from '../../components/ui/accordion'
import { Badge, DisclosureCard } from '../../components/ui'
import { disclosureIndicator, disclosureLabel, disclosureTrigger, stack } from '../../components/ui/layout'
import { formatUtc } from '../queue/ArticleRow'
import { groupArticles } from '../queue/groupArticles'
import { SourceGroup } from '../queue/SourceGroup'

export function BundleGroup({ bundle }: { bundle: SentBundle }) {
  return (
    <Accordion.Root asChild collapsible lazyMount unmountOnExit variant="plain">
      <DisclosureCard>
        <Accordion.Item value={bundle.bundle_id}>
          <Accordion.ItemTrigger className={disclosureTrigger} px="4" py="3">
            <span className={disclosureLabel}>
              <Accordion.ItemIndicator className={disclosureIndicator} />
              {bundle.title ?? formatUtc(bundle.sent_at)}
            </span>
            <Badge>{bundle.article_count}</Badge>
          </Accordion.ItemTrigger>
          <Accordion.ItemContent>
            <Accordion.ItemBody pb="3" px="3">
              <div className={stack}>
                {groupArticles(bundle.articles).map((group) => (
                  <SourceGroup key={group.label} group={group} />
                ))}
              </div>
            </Accordion.ItemBody>
          </Accordion.ItemContent>
        </Accordion.Item>
      </DisclosureCard>
    </Accordion.Root>
  )
}
