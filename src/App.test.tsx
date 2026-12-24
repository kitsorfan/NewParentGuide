import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { feedingProblems, nappyChart } from './data/breastfeeding'
import { bagGroups } from './data/hospitalBag'
import { items } from './data/items'
import { safeSleepRules, sleepBands } from './data/sleep'
import { stages } from './data/stages'
import { BIRTH_DATE_STORAGE_KEY } from './hooks/useBirthDate'
import {
  LEGACY_OWNED_STORAGE_KEY,
  OWNED_STORAGE_KEY,
  PACKED_STORAGE_KEY,
  SKIPPED_STORAGE_KEY,
} from './hooks/useOwnedItems'
import { messages } from './i18n/messages'
import { BAG_TOTAL } from './lib/bag'
import { parseIsoDate } from './lib/dates'
import { renderWithI18n } from './test/render'

const el = messages.el
const en = messages.en

/** Navigates like a link click would, and lets the router react. */
function goTo(hash: string) {
  act(() => {
    window.location.hash = hash
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
}

describe('App shell', () => {
  it('opens on the Greek shopping list with every category', () => {
    renderWithI18n(<App />)
    expect(screen.getByRole('heading', { level: 1, name: el.checklistTitle })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Ύπνος' })).toBeInTheDocument()
    expect(screen.getAllByTestId(/^item-/)).toHaveLength(items.length)
    expect(document.title).toBe(`${el.nav.checklist} · ${el.brand}`)
  })

  it('lists every page in the sidebar and the current page’s sections', () => {
    renderWithI18n(<App />, 'en')
    const nav = screen.getByRole('complementary', { name: en.mainNav })
    for (const label of Object.values(en.nav)) {
      expect(within(nav).getByRole('link', { name: new RegExp(label) })).toBeInTheDocument()
    }
    expect(within(nav).getByRole('link', { name: /Shopping list/ })).toHaveAttribute(
      'aria-current',
      'page',
    )
    // The shopping-list section ("Sleep 0/12"), not the "Sleep guide" page.
    expect(within(nav).getByRole('link', { name: /^Sleep\s*\d+\/\d+$/ })).toHaveAttribute(
      'href',
      '#/checklist/sleep',
    )
  })

  it('switches language', async () => {
    const user = userEvent.setup()
    renderWithI18n(<App />)
    await user.click(screen.getByRole('button', { name: 'English' }))
    expect(screen.getByRole('heading', { level: 1, name: en.checklistTitle })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('opens and closes the mobile menu, moving focus in and back out', async () => {
    const user = userEvent.setup()
    renderWithI18n(<App />, 'en')
    const menuButton = screen.getByRole('button', { name: en.menuOpen })
    expect(menuButton).toHaveAttribute('aria-expanded', 'false')

    await user.click(menuButton)
    expect(menuButton).toHaveAttribute('aria-expanded', 'true')
    const sidebar = document.getElementById('sidebar')
    expect(sidebar).toContainElement(document.activeElement as HTMLElement)
    expect(document.getElementById('main-content')).toHaveAttribute('inert')

    await user.keyboard('{Escape}')
    expect(menuButton).toHaveAttribute('aria-expanded', 'false')
    expect(menuButton).toHaveFocus()
    expect(document.getElementById('main-content')).not.toHaveAttribute('inert')
  })
})

describe('Shopping list page', () => {
  it('shows what the reference parent bought', () => {
    renderWithI18n(<App />, 'en')
    const card = screen.getByTestId('item-bottles')
    expect(within(card).getByText(/Chicco Well-Being glass bottle/)).toBeInTheDocument()
    expect(within(card).getByText('3 × €9.41 = €28.22')).toBeInTheDocument()
  })

  it('explains why to buy an item on hover', async () => {
    const user = userEvent.setup()
    renderWithI18n(<App />, 'en')
    const card = screen.getByTestId('item-car-seat')
    const why = items.find((item) => item.id === 'car-seat')?.why.en ?? ''
    expect(within(card).getByText(why)).not.toBeVisible()

    await user.hover(within(card).getByRole('heading'))
    expect(within(card).getByText(why)).toBeVisible()
  })

  it('remembers ticked items, updates progress and the sidebar', async () => {
    const user = userEvent.setup()
    renderWithI18n(<App />, 'en')
    const card = screen.getByTestId('item-sterilizer')
    // The whole "Got it" pill is the hit area, not just the box.
    await user.click(within(card).getByText(en.ownedShort))

    expect(within(card).getByRole('checkbox', { name: /I have: Bottle steriliser/ })).toBeChecked()
    expect(card).toHaveClass('is-owned')
    expect(screen.getByText(`You have 1 of ${items.length}`)).toBeInTheDocument()
    expect(JSON.parse(window.localStorage.getItem(OWNED_STORAGE_KEY) ?? '{}')).toEqual({
      sterilizer: 1,
    })
    const feeding = items.filter((item) => item.category === 'feeding').length
    expect(screen.getByRole('link', { name: new RegExp(`Feeding\\s*1/${feeding}`) })).toBeVisible()

    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await user.click(screen.getByRole('button', { name: en.clearOwned }))
    expect(card).not.toHaveClass('is-owned')
  })

  it('counts items bought in quantity, up to the need and beyond', async () => {
    const user = userEvent.setup()
    renderWithI18n(<App />, 'en')
    // Baby bottles: need 3–6.
    const card = screen.getByTestId('item-bottles')
    const more = within(card).getByRole('button', { name: 'One more: Baby bottles' })
    const input = within(card).getByRole('spinbutton', { name: /Baby bottles: how many/ })
    expect(within(card).getByRole('button', { name: 'One fewer: Baby bottles' })).toBeDisabled()

    await user.click(more)
    await user.click(more)
    expect(input).toHaveValue(2)
    expect(within(card).getByText('1 more to go', { selector: '.qty-tip' })).toBeInTheDocument()
    expect(card).not.toHaveClass('is-owned')

    await user.click(more)
    expect(card).toHaveClass('is-owned')
    expect(screen.getByText(`You have 1 of ${items.length}`)).toBeInTheDocument()

    await user.clear(input)
    await user.type(input, '8')
    await user.tab()
    expect(input).toHaveValue(8)
    expect(within(card).getByText('+2 extra', { selector: '.qty-tip' })).toBeInTheDocument()
    expect(JSON.parse(window.localStorage.getItem(OWNED_STORAGE_KEY) ?? '{}')).toEqual({
      bottles: 8,
    })
  })

  it('marks items as not needed, leaving them out of the progress', async () => {
    const user = userEvent.setup()
    renderWithI18n(<App />, 'en')
    const card = screen.getByTestId('item-bottle-warmer')
    const skip = within(card).getByRole('button', { name: 'Don’t need: Bottle warmer' })

    await user.click(skip)
    expect(skip).toHaveAttribute('aria-pressed', 'true')
    expect(card).toHaveClass('is-skipped')
    expect(screen.getByText(`You have 0 of ${items.length - 1}`)).toBeInTheDocument()
    expect(JSON.parse(window.localStorage.getItem(SKIPPED_STORAGE_KEY) ?? '[]')).toEqual([
      'bottle-warmer',
    ])

    // Ticking it after all means it is needed again.
    await user.click(within(card).getByText(en.ownedShort))
    expect(skip).toHaveAttribute('aria-pressed', 'false')
    expect(card).toHaveClass('is-owned')
    expect(screen.getByText(`You have 1 of ${items.length}`)).toBeInTheDocument()
  })

  it('carries ticks over from the old checklist format', () => {
    window.localStorage.setItem(LEGACY_OWNED_STORAGE_KEY, JSON.stringify(['bottles', 'crib']))
    renderWithI18n(<App />, 'en')
    expect(screen.getByTestId('item-crib')).toHaveClass('is-owned')
    expect(
      within(screen.getByTestId('item-bottles')).getByRole('spinbutton', { name: /Baby bottles/ }),
    ).toHaveValue(3)
    expect(screen.getByText(`You have 2 of ${items.length}`)).toBeInTheDocument()
  })

  it('shows what is still missing per priority, jumps to it and filters to the rest', async () => {
    const user = userEvent.setup()
    const essentials = items.filter((item) => item.priority === 'essential')
    const optional = items.filter((item) => item.priority === 'optional')
    // Every essential but the car seat and the thermometer, every recommended item, no optional.
    const owned = items.filter(
      (item) =>
        (item.priority === 'essential' && item.id !== 'car-seat' && item.id !== 'thermometer') ||
        item.priority === 'recommended',
    )
    window.localStorage.setItem(
      OWNED_STORAGE_KEY,
      JSON.stringify(Object.fromEntries(owned.map((item) => [item.id, item.quantity.min]))),
    )
    renderWithI18n(<App />, 'en')

    const [essentialGroup, recommendedGroup, optionalGroup] = within(
      screen.getByRole('list', { name: en.progressByPriority }),
    ).getAllByRole('listitem')
    if (!essentialGroup || !recommendedGroup || !optionalGroup) throw new Error('missing groups')

    expect(
      within(essentialGroup).getByRole('progressbar', {
        name: `Essentials: you have ${essentials.length - 2} of ${essentials.length}`,
      }),
    ).toBeInTheDocument()
    expect(
      within(essentialGroup)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Infant car seat 0–13 kg (i-Size)', 'Digital thermometer'])
    expect(within(recommendedGroup).getByText(en.progressAllDone)).toBeInTheDocument()

    // A search hides the thermometer; jumping to it clears the search and focuses its card.
    await user.type(screen.getByRole('searchbox'), 'bottle')
    expect(screen.queryByTestId('item-thermometer')).not.toBeInTheDocument()
    await user.click(
      within(essentialGroup).getByRole('button', { name: 'Go to item: Digital thermometer' }),
    )
    expect(screen.getByRole('searchbox')).toHaveValue('')
    await vi.waitFor(() => expect(screen.getByTestId('item-thermometer')).toHaveFocus())

    // "+N more" narrows the list to the optional items still missing.
    await user.click(within(optionalGroup).getByRole('button', { name: /^\+\d+ more/ }))
    expect(screen.getByRole('button', { name: en.priority.optional, pressed: true })).toBeVisible()
    expect(screen.getByRole('checkbox', { name: en.hideOwned })).toBeChecked()
    expect(screen.getByText(`${optional.length} of ${items.length}`)).toBeInTheDocument()
  })

  it('names the missing items only once something is ticked', async () => {
    const user = userEvent.setup()
    renderWithI18n(<App />, 'en')
    expect(screen.queryAllByRole('button', { name: /^Go to item:/ })).toEqual([])

    await user.click(within(screen.getByTestId('item-sterilizer')).getByText(en.ownedShort))
    expect(screen.getAllByRole('button', { name: /^Go to item:/ }).length).toBeGreaterThan(0)
  })

  it('filters by priority and search, and can reset', async () => {
    const user = userEvent.setup()
    renderWithI18n(<App />, 'en')
    const essentials = items.filter((item) => item.priority === 'essential').length

    await user.click(screen.getByRole('button', { name: en.priority.essential, pressed: false }))
    expect(screen.getByText(`${essentials} of ${items.length}`)).toBeInTheDocument()
    expect(screen.queryByTestId('item-bouncer')).not.toBeInTheDocument()

    await user.type(screen.getByRole('searchbox'), 'zzz-nothing')
    expect(screen.getByText(en.noResults)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: en.resetFilters }))
    expect(screen.getByText(`${items.length} of ${items.length}`)).toBeInTheDocument()
  })

  it('links every item to a Skroutz search', () => {
    renderWithI18n(<App />)
    const link = within(screen.getByTestId('item-bottles')).getByRole('link')
    expect(link).toHaveAttribute('href', expect.stringContaining('skroutz.gr/search?keyphrase='))
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })
})

describe('Hospital bag page', () => {
  it('lists the groups and remembers packed items', async () => {
    const user = userEvent.setup()
    renderWithI18n(<App />, 'en')
    goTo('#/bag')

    expect(screen.getByRole('heading', { level: 1, name: en.bagTitle })).toBeInTheDocument()
    for (const group of bagGroups) {
      expect(screen.getByRole('heading', { level: 2, name: group.title.en })).toBeInTheDocument()
    }
    expect(screen.getByText(`0 of ${BAG_TOTAL} packed`)).toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: 'Packed: ID cards for both parents' }))
    expect(screen.getByText(`1 of ${BAG_TOTAL} packed`)).toBeInTheDocument()
    expect(JSON.parse(window.localStorage.getItem(PACKED_STORAGE_KEY) ?? '[]')).toEqual([
      'documents/ids',
    ])
  })

  it('links bag entries to the matching shopping-list category', () => {
    renderWithI18n(<App />, 'en')
    goTo('#/bag')
    expect(
      screen.getByRole('link', { name: 'See “Maternity pads” on the shopping list' }),
    ).toHaveAttribute('href', '#/checklist/mom')
  })
})

describe('Guide page', () => {
  it('shows every stage and highlights the current one from the birth date', async () => {
    const user = userEvent.setup()
    renderWithI18n(<App today={parseIsoDate('2027-02-01')} />, 'en')
    goTo('#/guide')

    expect(screen.getByRole('heading', { level: 1, name: en.guideTitle })).toBeInTheDocument()
    for (const stage of stages) {
      expect(screen.getByRole('heading', { level: 2, name: stage.title.en })).toBeInTheDocument()
    }
    expect(screen.queryByText(en.youAreHere)).not.toBeInTheDocument()

    const input = screen.getByLabelText(en.birthDateLabel)
    await user.type(input, '2027-01-20')
    expect(screen.getByText('Baby is 12 days old')).toBeInTheDocument()
    const current = screen.getByText(en.youAreHere).closest('section')
    expect(current).toHaveAttribute('id', 'sec-first-2-weeks')
  })
})

describe('Guide page links', () => {
  it('points the sleep and feeding topics to their guides', () => {
    renderWithI18n(<App />, 'en')
    goTo('#/guide')
    const sleepLinks = screen.getAllByRole('link', { name: `More: ${en.nav.sleep}` })
    expect(sleepLinks).toHaveLength(
      stages.filter((s) => s.topics.some((t) => t.id === 'sleep')).length,
    )
    expect(sleepLinks[0]).toHaveAttribute('href', '#/sleep')
    expect(
      screen.getAllByRole('link', { name: `More: ${en.nav.breastfeeding}` })[0],
    ).toHaveAttribute('href', '#/breastfeeding')
  })
})

describe('Sleep page', () => {
  it('shows the safe-sleep basics, the sidebar sections and its sources', () => {
    renderWithI18n(<App />, 'en')
    goTo('#/sleep')

    expect(screen.getByRole('heading', { level: 1, name: en.sleepPage.title })).toBeInTheDocument()
    for (const rule of safeSleepRules) {
      expect(screen.getByRole('heading', { level: 3, name: rule.title.en })).toBeInTheDocument()
    }
    const nav = screen.getByRole('complementary', { name: en.mainNav })
    expect(within(nav).getByRole('link', { name: en.sleepPage.sections.room })).toHaveAttribute(
      'href',
      '#/sleep/room',
    )
    expect(screen.getByRole('heading', { name: en.pageSourcesTitle })).toBeInTheDocument()
    expect(document.title).toBe(`${en.nav.sleep} · ${en.brand}`)
  })

  it('marks the baby’s age band from the saved birth date', () => {
    window.localStorage.setItem(BIRTH_DATE_STORAGE_KEY, JSON.stringify('2026-11-01'))
    // 10 weeks old.
    renderWithI18n(<App today={parseIsoDate('2027-01-10')} />, 'en')
    goTo('#/sleep')

    const current = screen.getByText(en.youAreHere).closest('li')
    expect(current).toHaveTextContent(sleepBands[1]?.age.en ?? '')
    expect(current).toHaveClass('is-current')
  })
})

describe('Breastfeeding page', () => {
  it('shows the nappy chart, problems and a tap-to-call helpline', () => {
    renderWithI18n(<App />, 'en')
    goTo('#/breastfeeding')

    expect(
      screen.getByRole('heading', { level: 1, name: en.feedingPage.title }),
    ).toBeInTheDocument()
    for (const row of nappyChart) {
      expect(screen.getByRole('heading', { level: 3, name: row.age.en })).toBeInTheDocument()
    }
    for (const problem of feedingProblems) {
      expect(screen.getByRole('heading', { name: problem.title.en })).toBeInTheDocument()
    }
    expect(screen.getByRole('link', { name: /Call 10525/ })).toHaveAttribute('href', 'tel:10525')
    // No "you are here" without a birth date.
    expect(screen.queryByText(en.youAreHere)).not.toBeInTheDocument()
  })

  it('marks today’s row of the nappy chart', () => {
    window.localStorage.setItem(BIRTH_DATE_STORAGE_KEY, JSON.stringify('2027-01-20'))
    // Day 3 of life (born on day 1).
    renderWithI18n(<App today={parseIsoDate('2027-01-22')} />, 'el')
    goTo('#/breastfeeding')

    const current = screen.getByText(el.youAreHere).closest('li')
    expect(current).toHaveTextContent(nappyChart[1]?.age.el ?? '')
  })
})

describe('Health page', () => {
  it('shows the timeline, vaccine chart and paperwork, with dates from the due date', async () => {
    const user = userEvent.setup()
    renderWithI18n(<App today={parseIsoDate('2026-11-21')} />, 'en')
    goTo('#/health')

    expect(screen.getByRole('heading', { level: 1, name: en.healthTitle })).toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 2, name: en.sectionLabels.paperwork }),
    ).toBeVisible()

    await user.type(screen.getByLabelText(en.birthDateLabel), '2027-01-20')
    // The pregnancy-vaccine window is the next thing due: 27–36+6 weeks of pregnancy.
    const next = screen.getByText(en.nextUp).closest('li')
    expect(next).toHaveTextContent('During pregnancy')
    expect(next).toHaveTextContent('21 Oct 2026 – 29 Dec 2026')
  })
})

describe('Sources page', () => {
  it('groups the sources and keeps the disclaimer off the other pages', () => {
    renderWithI18n(<App />, 'en')
    expect(screen.queryByText(en.disclaimerTitle)).not.toBeInTheDocument()

    goTo('#/sources')
    expect(screen.getByRole('heading', { level: 1, name: en.sourcesTitle })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: en.sourceTopics.sleep })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: en.sourceTopics.schedule })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: en.disclaimerTitle })).toBeInTheDocument()
    expect(document.title).toBe(`${en.nav.sources} · ${en.brand}`)
  })
})
