export const SESSION_HEADER = 'X-Session-Token'

/** 业务请求用请求头带本站 token（生产 Kong 只拦 Authorization: Bearer）；图片与下载链接用短时票据（ticket.ts）。 */
export function withSessionHeader(init: RequestInit, token: string): RequestInit {
  if (!token) return init
  const headers = new Headers(init.headers)
  headers.set(SESSION_HEADER, token)
  return { ...init, headers }
}

/** 登录 SDK 只会把 token 放 Authorization 头（被生产网关拦）或 ?token=（会进访问日志）；发出前把 ?token= 挪到 X-Session-Token 头 */
export function sdkFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (typeof input !== 'string') return window.fetch(input, init)
  const { url, token } = takeTokenQuery(input)
  return window.fetch(url, token ? withSessionHeader(init ?? {}, token) : init)
}
export function takeTokenQuery(input: string): { url: string; token: string } {
  const q = input.indexOf('?')
  if (q < 0) return { url: input, token: '' }
  const params = new URLSearchParams(input.slice(q + 1))
  const token = params.get('token') ?? ''
  if (!token) return { url: input, token: '' }
  params.delete('token')
  const rest = params.toString()
  return { url: input.slice(0, q) + (rest ? `?${rest}` : ''), token }
}
