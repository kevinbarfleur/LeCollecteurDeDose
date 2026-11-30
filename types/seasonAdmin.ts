export type SeasonAdminAccount = {
  twitchId: string
  login: string | null
  role: 'owner' | 'configured' | 'admin' | 'player'
  grantedAt: string | null
  note: string
}
