import { Check } from 'lucide-react'
import type { Item, Priority } from '../data/types'
import { formatEuro, interpolate } from '../i18n/format'
import { useI18n } from '../i18n/useI18n'
import type { PriorityProgress } from '../lib/budget'

/** How many missing items a group names before it offers "+N more". */
export const MISSING_SHOWN = 6

interface Props {
  readonly groups: readonly PriorityProgress[]
  /**
   * Name the missing items. Off until the user ticks something: before that every item is
   * missing, and the names would only repeat the list below.
   */
  readonly listMissing: boolean
  /** Brings an item's card into view. */
  readonly onJumpToItem: (item: Item) => void
  /** Filters the list down to what is still missing of one priority. */
  readonly onShowMissing: (priority: Priority) => void
}

/** What is left to get for each priority: a bar, the cost still to go and the missing items. */
export function PriorityProgressList({ groups, listMissing, onJumpToItem, onShowMissing }: Props) {
  const { lang, t, l } = useI18n()

  return (
    <ul className="progress__groups" aria-label={t.progressByPriority}>
      {groups
        .filter((group) => group.total > 0)
        .map(({ priority, total, done, missing, remaining }) => {
          const name = t.priorityPlural[priority]
          const shown = missing.slice(0, MISSING_SHOWN)
          const more = missing.length - shown.length
          const amount = Math.round(remaining.typical)
          return (
            <li key={priority} className="progress-group" data-priority={priority}>
              <div className="progress-group__head">
                <span className="progress-group__name">
                  <span className="badge__dot" aria-hidden="true" />
                  {name}
                </span>
                <span className="progress-group__count" aria-hidden="true">
                  {done}/{total}
                </span>
              </div>
              <progress
                className="progress__bar progress-group__bar"
                aria-label={interpolate(t.progressGroupLabel, { priority: name, done, total })}
                max={total}
                value={done}
              />
              {missing.length === 0 ? (
                <p className="progress-group__done">
                  <Check aria-hidden="true" size={14} strokeWidth={2.5} />
                  {t.progressAllDone}
                </p>
              ) : (
                <>
                  {amount > 0 && (
                    <p className="progress-group__remaining">
                      {interpolate(t.progressRemaining, { amount: formatEuro(amount, lang) })}
                    </p>
                  )}
                  {listMissing && (
                    <p className="progress-group__missing">
                      <span className="progress-group__missing-label">
                        {missing.length === 1 ? t.progressMissing.one : t.progressMissing.other}
                      </span>
                      {shown.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className="missing-chip"
                          aria-label={interpolate(t.progressJump, { name: l(item.name) })}
                          title={l(item.name)}
                          onClick={() => onJumpToItem(item)}
                        >
                          {l(item.name)}
                        </button>
                      ))}
                      {more > 0 && (
                        <button
                          type="button"
                          className="text-button"
                          onClick={() => onShowMissing(priority)}
                        >
                          {interpolate(t.progressMore, { count: more })}
                          <span className="visually-hidden">
                            {' '}
                            ({interpolate(t.progressMoreLabel, { priority: name })})
                          </span>
                        </button>
                      )}
                    </p>
                  )}
                </>
              )}
            </li>
          )
        })}
    </ul>
  )
}
