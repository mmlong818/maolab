// 图片与下载地址用的只读票据：<img> 与 <a> 带不了请求头，地址里只放短时票据，不放会话 token。
// api 在每个凭会话 token 通过的响应头里给一张（30 分钟有效）；这里留一张用 10 分钟再换，免得地址频繁变化、图片反复重载。
export const TICKET_HEADER = 'X-Media-Ticket'
const ROTATE_MS = 10 * 60_000
const FRESH_MS = 20 * 60_000

let held: { value: string; at: number } | null = null

export function noteTicket(response: Response, now = Date.now()): void {
  const value = response.headers?.get(TICKET_HEADER)
  if (value && (!held || now - held.at >= ROTATE_MS)) held = { value, at: now }
}
export function clearTicket(): void { held = null }
/** 手里的票据快到期了；没有票据（未开登录的本机模式）不算 */
export const ticketStale = (now = Date.now()): boolean => held !== null && now - held.at >= FRESH_MS

/** 给地址带上当前票据；已带的旧票据换成新的 */
export function withTicket(url: string): string {
  if (!held) return url
  const [path = '', query = ''] = url.split('?', 2)
  const rest = query.split('&').filter((p) => p && !p.startsWith('ticket='))
  return `${path}?${[...rest, `ticket=${encodeURIComponent(held.value)}`].join('&')}`
}
