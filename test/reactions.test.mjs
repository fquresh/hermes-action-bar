// The React button: a short curated set of reactions, sent as their own
// characters so a reaction stays text in the transcript.
import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'

import { fake, setup, tick } from './helpers.mjs'

const P1 = 'Backup the database before you move it to the new server.'

let page

afterEach(async () => {
  await page?.dispose()
  page = null
})

const popover = () => page.doc.querySelector('.hab-react')
const tiles = () => [...popover().querySelectorAll('button')]
const paletteCommand = id => page.area('palette').find(item => item.data?.id?.endsWith(`.${id}`))

test('React opens a short grid of reactions, and a pick replies to the selection', async () => {
  page = setup()
  await page.highlight(page.byId('p1'))

  assert.equal(popover().style.display, 'none')

  await page.click(page.button(page.bar(), 'React'))

  assert.equal(popover().style.display, 'grid')
  assert.equal(tiles().length, 15, 'a curated set, not the whole emoji keyboard')

  await page.click(tiles()[0])

  // The emoji leads so it is never buried, and the selection follows it.
  assert.deepEqual(fake.calls.submit.at(-1), { id: null, text: `❤️\n\n> ${P1}` })
  assert.equal(popover().style.display, 'none', 'the grid closes on a pick')
  assert.equal(page.barVisible(), false, 'and so does the bar')
})

test('React with nothing selected sends the bare emoji', async () => {
  page = setup()

  const command = paletteCommand('react')

  assert.ok(command, 'the React command is registered')

  await command.data.run()
  await page.click(tiles()[0])

  assert.deepEqual(fake.calls.submit.at(-1), { id: null, text: '❤️' })
})

test('React never eats a draft: the emoji and the quote join it, and nothing is sent', async () => {
  page = setup()
  fake.draft = 'half a thought'

  await page.highlight(page.byId('p1'))
  await page.click(page.button(page.bar(), 'React'))
  await page.click(tiles()[4])

  assert.equal(fake.calls.submit.length, 0, 'no message sent over a draft')
  assert.equal(fake.draft, `half a thought\n\n🔥\n\n> ${P1}`)
  assert.equal(fake.calls.notify.at(-1)?.kind, 'info')
})

test('the React button toggles the grid closed again', async () => {
  page = setup()
  await page.highlight(page.byId('p1'))

  await page.click(page.button(page.bar(), 'React'))
  assert.equal(popover().style.display, 'grid')

  await page.click(page.button(page.bar(), 'React'))
  await tick()

  assert.equal(popover().style.display, 'none')
})

test('a failed send is reported instead of failing silently', async () => {
  page = setup()
  fake.submitOk = false

  await page.highlight(page.byId('p1'))
  await page.click(page.button(page.bar(), 'React'))
  await page.click(tiles()[0])

  assert.equal(fake.calls.submit.length, 1)
  assert.equal(fake.calls.notify.at(-1)?.kind, 'error')
})

test('a long passage is cut to one line, so the emoji is never buried', async () => {
  const long = `${P1} ${'More words that keep the passage going. '.repeat(30)}`
  const html = `
    <main data-chat-surface="">
      <div id="msg"><p id="p1">${long}</p></div>
      <div id="composer" contenteditable="true"></div>
    </main>
  `

  page = setup(html)
  await page.highlight(page.byId('p1'))
  await page.click(page.button(page.bar(), 'React'))
  await page.click(tiles()[0])

  const text = fake.calls.submit.at(-1).text
  const lines = text.split('\n')

  assert.equal(lines.length, 3, 'the emoji, a blank line, one quoted line')
  assert.equal(lines[0], '❤️', 'the emoji is the first thing on screen')
  assert.ok(lines[2].startsWith('> Backup the database'), 'the quote still identifies the passage')
  assert.ok(lines[2].endsWith('…'), 'and is marked as cut')
  assert.ok(lines[2].length <= 63, `quote stays short, was ${lines[2].length}`)
})

test('Escape closes the grid, and the bar underneath survives it', async () => {
  page = setup()
  await page.highlight(page.byId('p1'))
  await page.click(page.button(page.bar(), 'React'))

  page.fire(page.doc, 'keydown', { key: 'Escape' })
  await tick()

  assert.equal(popover().style.display, 'none')
  assert.equal(page.barVisible(), true, 'one Escape closes one layer')
})

test('an outside click closes a grid opened from the palette', async () => {
  page = setup()

  const command = paletteCommand('react')

  assert.ok(command)

  await command.data.run()
  assert.equal(popover().style.display, 'grid')

  page.fire(page.byId('msg'), 'mousedown')
  await tick()

  assert.equal(popover().style.display, 'none', 'no capture, and it still dismisses')
})

test('a command in the composer is left alone', async () => {
  page = setup()
  fake.draft = '/model opus'

  await page.highlight(page.byId('p1'))
  await page.click(page.button(page.bar(), 'React'))
  await page.click(tiles()[0])

  assert.equal(fake.calls.submit.length, 0, 'a command is never sent as a reaction')
  assert.equal(fake.draft, '/model opus', 'and it is not rewritten')
  assert.equal(fake.calls.notify.at(-1)?.kind, 'warning')
})

test('a whitespace-only draft is not a send', async () => {
  page = setup()
  fake.draft = '   '

  await page.highlight(page.byId('p1'))
  await page.click(page.button(page.bar(), 'React'))
  await page.click(tiles()[0])

  assert.equal(fake.calls.submit.length, 0, 'the draft is not typed over')
  assert.equal(fake.draft, `   \n\n❤️\n\n> ${P1}`)
})

test('a live selection still quotes after the bar was dismissed', async () => {
  page = setup()
  await page.highlight(page.byId('p1'))

  // The bar goes, the selection stays: a command must still know the passage.
  page.fire(page.doc, 'keydown', { key: 'Escape' })
  await tick()
  assert.equal(page.barVisible(), false)

  await paletteCommand('react').data.run()
  await page.click(tiles()[0])

  assert.deepEqual(fake.calls.submit.at(-1), { id: null, text: `❤️\n\n> ${P1}` })
})

test('dispose removes the grid from the page', async () => {
  page = setup()

  const pop = popover()

  assert.ok(pop)

  await page.dispose()

  assert.equal(pop.isConnected, false)
  page = null
})
