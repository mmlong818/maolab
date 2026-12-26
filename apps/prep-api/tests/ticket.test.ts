import { expect, test } from 'vitest'
import { fernetEncrypt } from '@maolab-core/auth'
import { issueTicket, readTicket, TICKET_TTL_MS } from '../src/auth/ticket.ts'

const KEY = Buffer.alloc(32, 7).toString('base64url')
const OTHER = Buffer.alloc(32, 8).toString('base64url')

test('票据只在有效期内、用同一把密钥、未被改动时认得出用户', () => {
  const t = issueTicket(KEY, 'lr_abc', 1000)!
  expect(readTicket(KEY, t, 1000 + TICKET_TTL_MS - 1)).toBe('lr_abc')
  expect(readTicket(KEY, t, 1000 + TICKET_TTL_MS)).toBeNull()
  expect(readTicket(OTHER, t, 1000)).toBeNull()
  expect(readTicket(KEY, `${t.slice(0, 40)}${t[40] === 'A' ? 'B' : 'A'}${t.slice(41)}`, 1000)).toBeNull()
  expect(t).not.toContain('lr_abc')
})

test('同一把密钥加密的别的内容（如上游凭证）、缺字段、非字符串都不是票据', () => {
  for (const body of ['{"api_key":"x"}', '{"p":"media","u":"a"}', '{"p":"other","u":"a","e":9e15}', 'null', 'x']) expect(readTicket(KEY, fernetEncrypt(KEY, body), 1)).toBeNull()
  for (const v of [undefined, '', 'nope', ['a'], 'a'.repeat(5000)]) expect(readTicket(KEY, v, 1)).toBeNull()
  expect(issueTicket('', 'a')).toBeUndefined()
  expect(readTicket('', issueTicket(KEY, 'a'))).toBeNull()
})
