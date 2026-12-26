// 只读票据：<img> 与下载链接带不了请求头，过去把 7 天有效的会话 token 放进地址（?token=），会落进 Nginx、网关日志与浏览器历史。
// 现在地址里只放 30 分钟有效的加密票据，且只对下面几条 GET 路由有效；凭票据的请求不会换到新票据（server.ts 只在会话 token 通过时发）。
// 票据不随登出失效，最多再活 30 分钟。
import { fernetDecrypt, fernetEncrypt } from '@maolab-core/auth'

export const TICKET_HEADER = 'x-media-ticket'
export const TICKET_TTL_MS = 30 * 60_000
/** 认票据的路由模板（routeKey），只有 GET / HEAD */
export const TICKET_ROUTES: ReadonlySet<string> = new Set(['/api/prep/artifacts/:id'])
const PURPOSE = 'media'

/** 没配密钥（本机单用户）或密钥格式不对时返回 undefined */
export function issueTicket(secretKey: string, userId: string, now = Date.now()): string | undefined {
  if (!secretKey) return undefined
  try {
    return fernetEncrypt(secretKey, JSON.stringify({ p: PURPOSE, u: userId, e: now + TICKET_TTL_MS }))
  } catch {
    return undefined
  }
}

/** 票据里的用户 id；被改过、过期、用途不对一律 null */
export function readTicket(secretKey: string, ticket: unknown, now = Date.now()): string | null {
  if (!secretKey || typeof ticket !== 'string' || !ticket || ticket.length > 1024) return null
  try {
    const t = JSON.parse(fernetDecrypt(secretKey, ticket)) as { p?: unknown; u?: unknown; e?: unknown } | null
    return t && t.p === PURPOSE && typeof t.u === 'string' && t.u && typeof t.e === 'number' && t.e > now ? t.u : null
  } catch {
    return null
  }
}
