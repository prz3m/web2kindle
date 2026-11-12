import { css } from 'styled-system/css'
import * as Accordion from '../../components/ui/accordion'
import { Badge, DisclosureCard } from '../../components/ui'
import { disclosureIndicator, disclosureLabel, disclosureTrigger } from '../../components/ui/layout'
import type { ArticleGroup } from './groupArticles'
import { ArticleRow } from './ArticleRow'
import { DraggableArticleRow } from './DraggableArticleRow'

type Props = {
  group: ArticleGroup
  draggable?: boolean
  dragDisabled?: boolean
  sendDisabled?: boolean
  onSendArticle?: (identifier: string) => void
  onRemoveArticle?: (identifier: string) => void
}

export function SourceGroup({
  group,
  draggable = false,
  dragDisabled = false,
  sendDisabled = false,
  onSendArticle,
  onRemoveArticle
}: Props) {
  if (!draggable) {
    return (
      <Accordion.Root asChild collapsible defaultValue={[group.label]} lazyMount unmountOnExit variant="plain">
        <DisclosureCard>
          <Accordion.Item value={group.label}>
            <Accordion.ItemTrigger className={disclosureTrigger} px="4" py="3">
              <span className={disclosureLabel}>
                <Accordion.ItemIndicator className={disclosureIndicator} />
                {group.label}
              </span>
              <Badge>{group.articles.length}</Badge>
            </Accordion.ItemTrigger>
            <Accordion.ItemContent>
              <Accordion.ItemBody pb="0">
                {group.articles.map((article) => (
                  <ArticleRow
                    key={article.identifier}
                    article={article}
                    sendDisabled={sendDisabled}
                    onSend={onSendArticle}
                    onRemove={onRemoveArticle}
                  />
                ))}
              </Accordion.ItemBody>
            </Accordion.ItemContent>
          </Accordion.Item>
        </DisclosureCard>
      </Accordion.Root>
    )
  }

  return (
    <section className={sourceGroup} aria-labelledby={`source-${encodeURIComponent(group.label)}`}>
      <header className={sourceHeader}>
        <h3 id={`source-${encodeURIComponent(group.label)}`} className={sourceTitle}>
          {group.label}
        </h3>
        <Badge>{group.articles.length}</Badge>
      </header>
      <ol className={articleList}>
        {group.articles.map((article) => (
          <DraggableArticleRow
            key={article.identifier}
            article={article}
            containerId={null}
            disabled={dragDisabled}
            sendDisabled={sendDisabled}
            onSendArticle={onSendArticle ?? (() => undefined)}
            onRemoveArticle={onRemoveArticle ?? (() => undefined)}
          />
        ))}
      </ol>
    </section>
  )
}

const sourceGroup = css({
  bg: 'white',
  borderColor: 'gray.5',
  borderRadius: 'l2',
  borderWidth: '1px',
  overflow: 'hidden'
})

const sourceHeader = css({
  alignItems: 'center',
  bg: 'gray.2',
  borderBottomColor: 'gray.4',
  borderBottomWidth: '1px',
  display: 'flex',
  justifyContent: 'space-between',
  px: '3',
  py: '2.5'
})

const sourceTitle = css({
  color: 'gray.12',
  fontSize: 'sm',
  fontWeight: 'bold',
  letterSpacing: '-0.01em',
  margin: '0',
  minWidth: '0',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap'
})

const articleList = css({
  display: 'grid',
  listStyle: 'none',
  margin: '0',
  padding: '0'
})
