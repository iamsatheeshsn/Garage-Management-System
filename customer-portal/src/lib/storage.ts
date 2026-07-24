const tokenKey = (slug: string) => `gms.customer.${slug}.token`

export const storage = {
  getToken: (slug: string) => localStorage.getItem(tokenKey(slug)),
  setToken: (slug: string, token: string) => localStorage.setItem(tokenKey(slug), token),
  clearToken: (slug: string) => localStorage.removeItem(tokenKey(slug)),
}
