const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')

const sourcePath = path.join(__dirname, '../web/Notifications.vue')

function loadSetup() {
  const component = fs.readFileSync(sourcePath, 'utf8')
  const match = component.match(/<script setup>\s*([\s\S]*?)\s*<\/script>/)
  assert.ok(match, 'Notifications.vue should expose its setup script')
  const script = match[1]
    .replace(/^import \{ ref, onMounted \} from 'vue'\s*$/m, '')
    .replace(/^import Obelisk from '@\/obelisk\.js'\s*$/m, '')
  assert.ok(!/^import /m.test(script), 'setup imports need explicit test bindings')

  const mounted = []
  const listeners = new Map()
  const emitted = []
  const timers = []
  const setup = new Function('ref', 'onMounted', 'Obelisk', 'setTimeout', `${script}
    return { notifications, addNotification, dismiss, getTypeClasses, getIcon }`)
  const app = setup(
    (value) => ({ value }),
    (callback) => mounted.push(callback),
    {
      on: (eventName, callback) => listeners.set(eventName, callback),
      emit: (eventName, payload) => emitted.push({ eventName, payload }),
    },
    (callback, delay) => { timers.push({ callback, delay }) },
  )
  return { app, mounted, listeners, emitted, timers }
}

test('notification show event adds a toast and schedules its dismissal', () => {
  const { app, mounted, listeners, timers } = loadSetup()
  mounted[0]()
  assert.equal(typeof listeners.get('core:client:notification-show'), 'function')

  const notification = { id: 'n1', type: 'success', title: 'Saved', duration: 2500 }
  listeners.get('core:client:notification-show')(notification)

  assert.deepEqual(app.notifications.value, [notification])
  assert.equal(timers[0].delay, 2500)
  timers[0].callback()
  assert.deepEqual(app.notifications.value, [])
})

test('dismiss emits once for a visible toast and ignores unknown ids', () => {
  const { app, emitted } = loadSetup()
  app.notifications.value.push({ id: 'n2', title: 'Done' })

  app.dismiss('missing')
  assert.equal(emitted.length, 0)
  app.dismiss('n2')
  app.dismiss('n2')
  assert.deepEqual(app.notifications.value, [])
  assert.deepEqual(emitted, [{
    eventName: 'core:client:notification-dismissed',
    payload: { id: 'n2' },
  }])
})

test('notification types map to their display classes and unknown types use the default', () => {
  const { app } = loadSetup()
  assert.match(app.getTypeClasses('success'), /bg-green/)
  assert.match(app.getTypeClasses('danger'), /bg-red/)
  assert.match(app.getTypeClasses('warning'), /bg-yellow/)
  assert.match(app.getTypeClasses('info'), /bg-blue/)
  assert.match(app.getTypeClasses('custom'), /bg-gray/)
  assert.equal(app.getIcon('success'), 'svg')
})
