import { useMemo } from 'react'
import type { Item, Priority } from '../data/types'
import { formatEuro, formatEuroRange, interpolate } from '../i18n/format'
import { useI18n } from '../i18n/useI18n'
import { addEstimates, budgetTiers, progressByPriority, ZERO_ESTIMATE } from '../lib/budget'
import type { OwnedCounts } from '../lib/owned'
import { PriorityProgressList } from './PriorityProgress'

interface Props {
  readonly items: readonly Item[]
  /** How many of each item the user has. */
  readonly counts: OwnedCounts
  /** Items marked "don't need": left out of the progress and what is still to spend. */
  readonly skipped: ReadonlySet<string>
  readonly referenceTotal: number
  readonly referenceCount: number
  readonly onClearOwned: () => void
  /** Brings an item's card into view. */
  readonly onJumpToItem: (item: Item) => void
  /** Filters the list down to what is still missing of one priority. */
  readonly onShowMissing: (priority: Priority) => void
}

export function BudgetSummary({
  items,
  counts,
  skipped,
  referenceTotal,
  referenceCount,
  onClearOwned,
  onJumpToItem,
  onShowMissing,
}: Props) {
  const { lang, t } = useI18n()
  const tiers = useMemo(() => budgetTiers(items), [items])
  const groups = useMemo(() => progressByPriority(items, counts, skipped), [items, counts, skipped])
  const total = groups.reduce((sum, group) => sum + group.total, 0)
  const done = groups.reduce((sum, group) => sum + group.done, 0)
  const remaining = groups.map((group) => group.remaining).reduce(addEstimates, ZERO_ESTIMATE)
  const tierLabels = [t.budgetEssentials, t.budgetRecommended, t.budgetAll]
  const started = Object.keys(counts).length > 0 || skipped.size > 0

  return (
    <section className="budget" aria-labelledby="budget-title">
      <h2 id="budget-title" className="visually-hidden">
        {t.budgetTitle}
      </h2>
      <ul className="budget__tiles">
        {tiers.map((tier, index) => (
          <li key={tier.upTo} className="stat" data-priority={tier.upTo}>
            <span className="stat__label">
              <span className="badge__dot" aria-hidden="true" />
              {tierLabels[index]}
            </span>
            <span className="stat__value">
              {formatEuroRange(tier.estimate.min, tier.estimate.max, lang)}
            </span>
            <span className="stat__sub">
              {interpolate(t.budgetTypical, {
                amount: formatEuro(Math.round(tier.estimate.typical), lang),
              })}{' '}
              · {interpolate(t.budgetItems, { count: tier.itemCount })}
            </span>
          </li>
        ))}
        <li className="stat stat--reference">
          <span className="stat__label">{t.referenceTitle}</span>
          <span className="stat__value">{formatEuro(referenceTotal, lang)}</span>
          <span className="stat__sub">
            {interpolate(t.referenceBody, { count: referenceCount })}
          </span>
        </li>
      </ul>

      <div className="progress">
        <div className="progress__text">
          <span className="progress__label">{interpolate(t.progressLabel, { done, total })}</span>
          <span className="progress__remaining">
            {interpolate(t.progressRemaining, {
              amount: formatEuro(Math.round(remaining.typical), lang),
            })}
          </span>
          {started && (
            <button
              type="button"
              className="text-button"
              onClick={() => {
                if (window.confirm(t.confirmClear)) onClearOwned()
              }}
            >
              {t.clearOwned}
            </button>
          )}
        </div>
        <PriorityProgressList
          groups={groups}
          listMissing={started}
          onJumpToItem={onJumpToItem}
          onShowMissing={onShowMissing}
        />
      </div>
    </section>
  )
}
