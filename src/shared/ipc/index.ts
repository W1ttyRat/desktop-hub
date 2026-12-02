// IPC contracts shared by main, preload and renderer. Keep every channel typed: add it to the domain module here.
import { uiChannels, type UiApi } from './ui'
import { authChannels, type AuthApi } from './auth'
import { projectsChannels, type ProjectsApi } from './projects'
import { sessionsChannels, type SessionsApi } from './sessions'
import { petChannels, type PetApi } from './pet'
import { voiceChannels, type VoiceApi } from './voice'
import { toolsChannels, type ToolsApi } from './tools'
import { notificationsChannels, type NotificationsApi } from './notifications'
import { metricsChannels, type MetricsApi } from './metrics'
import { packsChannels, type PacksApi } from './packs'

export * from './ui'
export * from './auth'
export * from './projects'
export * from './sessions'
export * from './questions'
export * from './pet'
export * from './voice'
export * from './tools'
export * from './notifications'
export * from './metrics'
export * from './packs'

/** The API exposed on `window.hub` by the preload script. */
export interface HubApi
  extends UiApi,
    AuthApi,
    ProjectsApi,
    SessionsApi,
    PetApi,
    VoiceApi,
    ToolsApi,
    NotificationsApi,
    MetricsApi,
    PacksApi {}

export const IPC = {
  ...uiChannels,
  ...authChannels,
  ...projectsChannels,
  ...sessionsChannels,
  ...petChannels,
  ...voiceChannels,
  ...toolsChannels,
  ...notificationsChannels,
  ...metricsChannels,
  ...packsChannels
} as const
