/// <reference types="vite/client" />

import { afterEach, describe, expect, it } from 'vitest'
import playgroundHtml from '../../playground/index.html?raw'
import playgroundCss from '../../playground/style.css?raw'

const frames: HTMLIFrameElement[] = []

function element<T extends Element>(root: ParentNode, selector: string): T {
  const found = root.querySelector<T>(selector)
  if (!found) throw new Error(`The playground fixture is missing ${selector}`)
  return found
}

function mountPlayground(width: number): Promise<Document> {
  const frame = document.createElement('iframe')
  frame.width = String(width)
  frame.height = '4000'
  frame.style.border = '0'
  frames.push(frame)
  const fixture = playgroundHtml
    .replace(/<link[^>]*>/g, '')
    .replace(/<script[^>]*><\/script>/g, '')
    .replace('</head>', `<style>${playgroundCss}</style></head>`)
  frame.srcdoc = fixture
  const loaded = new Promise<void>((resolve) => {
    frame.addEventListener('load', () => resolve(), { once: true })
  })
  document.body.append(frame)
  return loaded.then(() => {
    if (!frame.contentDocument) throw new Error('The playground iframe did not load')
    return frame.contentDocument
  })
}

function styleOf(doc: Document, node: Element): CSSStyleDeclaration {
  if (!doc.defaultView) throw new Error('The playground iframe has no window')
  return doc.defaultView.getComputedStyle(node)
}

function contentBounds(doc: Document, node: Element): { left: number; right: number } {
  const box = node.getBoundingClientRect()
  const style = styleOf(doc, node)
  return {
    left:
      box.left + Number.parseFloat(style.borderLeftWidth) + Number.parseFloat(style.paddingLeft),
    right:
      box.right - Number.parseFloat(style.borderRightWidth) - Number.parseFloat(style.paddingRight),
  }
}

afterEach(() => {
  for (const frame of frames.splice(0)) frame.remove()
})

describe('playground mobile layout', () => {
  it('keeps the query controls inside the card on narrow screens', async () => {
    for (const width of [320, 375, 600]) {
      const doc = await mountPlayground(width)
      const form = element<HTMLFormElement>(doc, '#query')
      const card = form.closest('.card')
      if (!card) throw new Error('The query form is not inside a card')
      const bounds = contentBounds(doc, card)
      for (const child of form.children) {
        const box = child.getBoundingClientRect()
        expect(box.left).toBeGreaterThanOrEqual(bounds.left - 0.5)
        expect(box.right).toBeLessThanOrEqual(bounds.right + 0.5)
      }
      const submit = element<HTMLButtonElement>(form, 'button[type="submit"]')
      const formBox = form.getBoundingClientRect()
      const submitBox = submit.getBoundingClientRect()
      expect(submitBox.left).toBeCloseTo(formBox.left, 0)
      expect(submitBox.right).toBeCloseTo(formBox.right, 0)
      expect(submitBox.height).toBeGreaterThanOrEqual(43.5)
      for (const control of form.querySelectorAll<HTMLElement>(
        'input:not([type="checkbox"]), select',
      )) {
        expect(control.getBoundingClientRect().height).toBeGreaterThanOrEqual(43.5)
      }
      const reverse = element<HTMLElement>(form, 'label.query-reverse')
      expect(reverse.getBoundingClientRect().height).toBeGreaterThanOrEqual(43.5)
      expect(doc.documentElement.scrollWidth).toBeLessThanOrEqual(width)
    }
  })

  it('scrolls the results table horizontally without wrapping columns at 375px', async () => {
    const doc = await mountPlayground(375)
    const rows = element<HTMLTableSectionElement>(doc, '#rows')
    const row = doc.createElement('tr')
    for (const text of [
      '1',
      'Alexandria',
      'alexandria+lots-of-tags@example.com',
      '30',
      'admin, dev',
      '',
    ]) {
      const cell = doc.createElement('td')
      cell.textContent = text
      row.append(cell)
    }
    rows.append(row)
    const wrapper = element<HTMLElement>(doc, '.table-wrap')
    const table = element<HTMLTableElement>(wrapper, 'table')
    expect(styleOf(doc, wrapper).overflowX).toBe('auto')
    expect(styleOf(doc, table).display).toBe('table')
    expect(table.getBoundingClientRect().width).toBeGreaterThan(wrapper.clientWidth)
    for (const cell of table.querySelectorAll('th, td'))
      expect(styleOf(doc, cell).whiteSpace).toBe('nowrap')
    wrapper.scrollLeft = 40
    expect(wrapper.scrollLeft).toBeGreaterThan(0)
    expect(doc.documentElement.scrollWidth).toBeLessThanOrEqual(375)
  })
})
