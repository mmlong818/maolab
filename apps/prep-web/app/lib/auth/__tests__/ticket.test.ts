import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { clearTicket, noteTicket, ticketStale, withTicket } from '../ticket'
import { sdkFetch, takeTokenQuery } from '../session-header'

const res = (t?: string) => new Response('{}', t ? { headers: { 'X-Media-Ticket': t } } : {})
const MIN = 60_000
beforeEach(() => clearTicket())
afterEach(() => vi.unstubAllGlobals())

it('没有票据时地址原样；有票据时附加，旧票据被换掉，其余参数保留', () => {
  expect(withTicket('/a')).toBe('/a')
  noteTicket(res('t=1'), 0)
  expect(withTicket('/a')).toBe('/a?ticket=t%3D1')
  expect(withTicket('/a?name=%E4%B8%AD&ticket=old')).toBe('/a?name=%E4%B8%AD&ticket=t%3D1')
})

it('10 分钟内不换票据，之后才换；20 分钟算快到期；没票据不算', () => {
  expect(ticketStale(99 * MIN)).toBe(false)
  noteTicket(res('a'), 0)
  noteTicket(res('b'), 9 * MIN)
  noteTicket(res(), 11 * MIN)
  expect(withTicket('/x')).toBe('/x?ticket=a')
  expect([ticketStale(19 * MIN), ticketStale(20 * MIN)]).toEqual([false, true])
  noteTicket(res('b'), 21 * MIN)
  expect(withTicket('/x')).toBe('/x?ticket=b')
})

it('登录 SDK 的请求：token 从地址挪到请求头，其余参数与请求体不变', async () => {
  const fetch = vi.fn(async (_u: string, _i?: RequestInit) => res())
  vi.stubGlobal('window', { fetch })
  await sdkFetch('/api/billing/order?token=T%2B1', { method: 'POST', body: '{}', headers: { 'Content-Type': 'application/json' } })
  const [url, init] = fetch.mock.calls[0]!
  expect(url).toBe('/api/billing/order')
  expect(new Headers(init!.headers).get('X-Session-Token')).toBe('T+1')
  expect(new Headers(init!.headers).get('Content-Type')).toBe('application/json')
  expect([init!.method, init!.body]).toEqual(['POST', '{}'])
  await sdkFetch('/api/auth/config')
  expect(fetch.mock.calls[1]).toEqual(['/api/auth/config', undefined])
  expect(takeTokenQuery('/api/auth/wallet?fresh=1&token=T')).toEqual({ url: '/api/auth/wallet?fresh=1', token: 'T' })
})
