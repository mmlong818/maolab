// 登录 SDK（dual-login-sdk 浏览器包，vendored 自 byte-bite）单例。浏览器只持有本站 opaque token；
// 云一 OAuth 跳转、PKCE、回调换 token、AI 员工平台入场、登出后强制重新认证都由 SDK 负责。
// 后端未开启账号时 /api/auth/config 返回 enabled:false，bootstrap 直接得到空 token，页面照常使用（单用户模式）。
import { createClient } from '../vendor/agentia-auth/agentia-auth-browser.esm-browser.js'
import { sdkFetch, withSessionHeader } from './session-header'
import { clearTicket, noteTicket, ticketStale, withTicket } from './ticket'
import type { AuthClient } from '../vendor/agentia-auth/agentia-auth-browser.esm-browser.js'

const GATE_TEXT: Record<string, string> = {
  'auth.gate_title': '云一助教',
  'auth.gate_desc': '登录后开始备课，课程会保存在你的账号下',
  'auth.gate_btn': '登录',
  'auth.gate_busy': '登录中…',
  'auth.gate_expired': '登录已过期，请重新登录',
}

let client: AuthClient | null = null
let ready: Promise<string> | null = null

export function authClient(): AuthClient {
  if (!client) {
    client = createClient({
      apiBase: '', // 同源：/api 由 Nginx（部署）或 next dev 转发到后端
      callbackPath: '/login-callback', // 与云一登记的 redirect_uri 一致
      storageKey: 'maolab-prep-token',
      modeKey: 'maolab-prep-auth-mode',
      appName: '云一助教',
      logo: '云',
      fetch: sdkFetch, // SDK 内部请求不能走 apiFetch；sdkFetch 只把 ?token= 挪到请求头
      t: (key: string, fallback?: string) => GATE_TEXT[key] ?? fallback ?? key,
      wallet: false, // 余额由页面自己渲染（AccountMenu）
      // 平台网关（Kong nd-auth-restriction）会 403 掉任何带 `Authorization: Bearer` 的请求，
      // SDK 只能选 query；真正发出前由 sdkFetch 挪到 X-Session-Token 头，地址里不留 token
      tokenTransport: 'query',
    })
  }
  return client
}

/** 身份就绪：已登录返回 token；未开启账号返回空串；显示登录门或正在跳转时永不 resolve。 */
export function authReady(): Promise<string> {
  if (!ready) ready = authClient().bootstrap()
  return ready
}

/** 业务接口请求：等身份就绪后以 X-Session-Token 请求头带上本站 token（生产网关只拦 Authorization: Bearer）；撞 401 回到登录门。 */
export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const token = (await authReady()) || authClient().getStored()
  const response = await fetch(input, withSessionHeader(init, token))
  if (response.status === 401) clearTicket()
  else noteTicket(response)
  if (response.status === 401 && token) ready = authClient().reauth()
  return response
}

/** 无法带请求头的地址（图片、下载链接）：附加短时只读票据。 */
export const withAuthToken = withTicket

/** 票据快到期就先换一张（任何凭会话 token 的请求都会带回新票据）；失败不抛，地址照旧 */
export async function ensureTicket(): Promise<void> {
  if (ticketStale()) await apiFetch('/api/account/me', { cache: 'no-store' }).catch(() => undefined)
}

/** 下载链接的 onClick：页面放久了地址里的票据可能已过期，点击时换成当前的；快到期就先取新票据再继续这次点击 */
export function ticketLinkClick(event: { currentTarget: HTMLAnchorElement; preventDefault(): void }): void {
  const link = event.currentTarget
  const refresh = () => { link.setAttribute('href', withAuthToken(link.getAttribute('href') ?? '')) }
  if (!ticketStale()) { refresh(); return }
  event.preventDefault()
  // 没换到新票据就停在这里：再点一次会重试，不会循环
  void ensureTicket().then(() => { if (!ticketStale()) { refresh(); link.click() } })
}

export function logout(): void {
  authClient().logout()
}
