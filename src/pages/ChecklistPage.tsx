import { Info } from 'lucide-react'
import { BudgetSummary } from '../components/BudgetSummary'
import { CategorySection } from '../components/CategorySection'
import { AvoidSection, TipCard } from '../components/ContentBlocks'
import { PageHeader } from '../components/layout/PageHeader'
import { PriorityBadge } from '../components/PriorityBadge'
import { Toolbar } from '../components/Toolbar'
import { categories } from '../data/categories'
import { items } from '../data/items'
import { REFERENCE_ORDER_TOTAL, referenceOrder } from '../data/referenceOrder'
import { groupByCategory, itemsByCategory, references } from '../lib/catalog'
import { tips } from '../data/tips'
import { PRIORITIES, type Item, type Priority } from '../data/types'
import type { OwnedItems } from '../hooks/useOwnedItems'
import { useI18n } from '../i18n/useI18n'
import { DEFAULT_FILTERS, type ItemFilters } from '../lib/filter'
import { itemDomId, sectionDomId } from '../router/routes'

const shoppingTips = tips.filter((tip) => tip.page === 'checklist')
const TOOLBAR_ID = 'item-filters'

/** Scrolls an item's card into view and moves focus to it, which outlines it. */
function focusCard(itemId: string): void {
  const card = document.getElementById(itemDomId(itemId))
  if (!card) return
  card.scrollIntoView?.({ block: 'center' })
  card.tabIndex = -1
  card.focus({ preventScroll: true })
}

interface Props extends OwnedItems {
  readonly filters: ItemFilters
  readonly onFiltersChange: (filters: ItemFilters) => void
  readonly visible: readonly Item[]
}

export function ChecklistPage({
  counts,
  skipped,
  setCount,
  setSkipped,
  clear,
  filters,
  onFiltersChange,
  visible,
}: Props) {
  const { t } = useI18n()
  const visibleByCategory = groupByCategory(visible)

  const jumpToItem = (item: Item) => {
    // A missing item is only hidden by the search or the priority chips: clear those.
    if (!visible.includes(item))
      onFiltersChange({ ...DEFAULT_FILTERS, hideOwned: filters.hideOwned })
    // Wait a frame so a card that was filtered out is back in the DOM.
    requestAnimationFrame(() => focusCard(item.id))
  }

  const showMissing = (priority: Priority) => {
    onFiltersChange({ query: '', priorities: [priority], hideOwned: true })
    requestAnimationFrame(() =>
      document.getElementById(TOOLBAR_ID)?.scrollIntoView?.({ block: 'start' }),
    )
  }

  return (
    <>
      <PageHeader kicker={t.checklistKicker} title={t.checklistTitle} lead={t.checklistLead}>
        <ul className="legend">
          {PRIORITIES.map((priority) => (
            <li key={priority}>
              <PriorityBadge priority={priority} />
              <span>{t.priorityDescription[priority]}</span>
            </li>
          ))}
        </ul>
      </PageHeader>

      <BudgetSummary
        items={items}
        counts={counts}
        skipped={skipped}
        referenceTotal={REFERENCE_ORDER_TOTAL}
        referenceCount={referenceOrder.length}
        onClearOwned={clear}
        onJumpToItem={jumpToItem}
        onShowMissing={showMissing}
      />

      <p className="hint-banner">
        <Info aria-hidden="true" size={16} />
        {t.legendHint}
      </p>

      <Toolbar
        id={TOOLBAR_ID}
        filters={filters}
        onChange={onFiltersChange}
        visibleCount={visible.length}
        totalCount={items.length}
      />

      {categories.map((category) => {
        const categoryItems = visibleByCategory.get(category.id)
        if (!categoryItems) return null
        return (
          <CategorySection
            key={category.id}
            category={category}
            items={categoryItems}
            allItems={itemsByCategory.get(category.id) ?? []}
            references={references}
            counts={counts}
            skipped={skipped}
            onCountChange={setCount}
            onSkipChange={setSkipped}
          />
        )
      })}
      {visible.length === 0 && <p className="empty">{t.noResults}</p>}

      <AvoidSection />

      <section id={sectionDomId('tips')} className="section" aria-labelledby="tips-title">
        <header className="section-head section-head--plain">
          <div className="section-head__text">
            <h2 id="tips-title">{t.shoppingTipsTitle}</h2>
          </div>
        </header>
        <div className="card-grid card-grid--wide">
          {shoppingTips.map((tip) => (
            <TipCard key={tip.id} tip={tip} />
          ))}
        </div>
      </section>
    </>
  )
}
