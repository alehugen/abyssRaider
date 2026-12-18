/**
 * Composition root: liga as portas (interfaces do domínio) às implementações
 * de infraestrutura. Stores e casos de uso pegam dependências daqui, e os
 * testes podem substituí-las com `overrideContainer`.
 */
import type { CharacterDirectory } from '@/contexts/character/domain/CharacterDirectory'
import type { CharacterRepository } from '@/contexts/character/domain/CharacterRepository'
import type { ClassTopsRepository } from '@/contexts/character/domain/ClassTop'
import { HttpCharacterDirectory } from '@/contexts/character/infrastructure/HttpCharacterDirectory'
import { SupabaseCharacterRepository } from '@/contexts/character/infrastructure/SupabaseCharacterRepository'
import { SupabaseClassTopsRepository } from '@/contexts/character/infrastructure/SupabaseClassTopsRepository'
import type { AuthRepository } from '@/contexts/identity/domain/AuthRepository'
import { SupabaseAuthRepository } from '@/contexts/identity/infrastructure/SupabaseAuthRepository'
import type { PartyRepository } from '@/contexts/party/domain/PartyRepository'
import type { SanctuaryCatalog } from '@/contexts/party/domain/SanctuaryCatalog'
import type { PartyNotificationsRepository } from '@/contexts/party/domain/PartyNotifications'
import { SupabasePartyNotificationsRepository } from '@/contexts/party/infrastructure/SupabasePartyNotificationsRepository'
import { SupabasePartyRepository } from '@/contexts/party/infrastructure/SupabasePartyRepository'
import { SupabaseSanctuaryCatalog } from '@/contexts/party/infrastructure/SupabaseSanctuaryCatalog'
import type { AvailabilityRepository } from '@/contexts/scheduling/domain/AvailabilityRepository'
import type { RaidEventRepository } from '@/contexts/scheduling/domain/RaidEventRepository'
import type { NotificationRepository } from '@/contexts/notifications/domain/Notification'
import { SupabaseNotificationRepository } from '@/contexts/notifications/infrastructure/SupabaseNotificationRepository'
import type { PushDeviceRepository } from '@/contexts/notifications/domain/PushDevice'
import { SupabasePushDeviceRepository } from '@/contexts/notifications/infrastructure/SupabasePushDeviceRepository'
import { SupabaseAvailabilityRepository } from '@/contexts/scheduling/infrastructure/SupabaseAvailabilityRepository'
import { SupabaseRaidEventRepository } from '@/contexts/scheduling/infrastructure/SupabaseRaidEventRepository'
import type { PatchNotesRepository } from '@/contexts/patchnotes/domain/PatchNote'
import { HttpPatchNotesRepository } from '@/contexts/patchnotes/infrastructure/HttpPatchNotesRepository'
import type { ArcanaCatalogSource } from '@/contexts/arcana/domain/ArcanaCatalog'
import type { ArcanaSimulationRepository } from '@/contexts/arcana/domain/ArcanaSimulation'
import { SupabaseArcanaCatalogSource } from '@/contexts/arcana/infrastructure/SupabaseArcanaCatalogSource'
import { SupabaseArcanaSimulationRepository } from '@/contexts/arcana/infrastructure/SupabaseArcanaSimulationRepository'
import type { RaidLogRepository } from '@/contexts/raidlogs/domain/RaidLog'
import type { QuestlogSource } from '@/contexts/raidlogs/domain/RaidReport'
import { HttpQuestlogSource } from '@/contexts/raidlogs/infrastructure/HttpQuestlogSource'
import { SupabaseRaidLogRepository } from '@/contexts/raidlogs/infrastructure/SupabaseRaidLogRepository'
import { DomainError } from '@/shared/domain/DomainError'
import { getSupabase, isSupabaseConfigured } from '@/shared/infrastructure/supabase/client'

export interface Container {
  authRepository: AuthRepository
  characterDirectory: CharacterDirectory
  characterRepository: CharacterRepository
  classTopsRepository: ClassTopsRepository
  sanctuaryCatalog: SanctuaryCatalog
  partyRepository: PartyRepository
  raidEventRepository: RaidEventRepository
  availabilityRepository: AvailabilityRepository
  partyNotificationsRepository: PartyNotificationsRepository
  notificationRepository: NotificationRepository
  pushDeviceRepository: PushDeviceRepository
  patchNotesRepository: PatchNotesRepository
  arcanaSimulationRepository: ArcanaSimulationRepository
  arcanaCatalogSource: ArcanaCatalogSource
  raidLogRepository: RaidLogRepository
  questlogSource: QuestlogSource
}

const notConfigured = async (): Promise<never> => {
  throw new DomainError('app.not_configured', 'Supabase não configurado (.env).')
}

/** Usado quando não há .env: o app abre, mas o login avisa que falta configuração. */
const unconfiguredAuth: AuthRepository = {
  getCurrentUser: async () => null,
  signInWithDiscord: notConfigured,
  signOut: async () => {},
  onChange: () => () => {},
}

const unconfiguredCharacters: CharacterRepository = {
  listByOwner: async () => [],
  save: notConfigured,
  remove: async () => {},
  findOwners: async () => [],
  searchPlayers: async () => [],
}

const unconfiguredParties: PartyRepository = {
  listMine: async () => [],
  listOpen: async () => [],
  get: async () => null,
  create: notConfigured,
  remove: notConfigured,
  rename: notConfigured,
  finish: notConfigured,
  setLayout: notConfigured,
  setRecurrence: notConfigured,
  invite: notConfigured,
  acceptInvite: notConfigured,
  listMemberships: async () => [],
  requestJoin: notConfigured,
  decide: notConfigured,
  removeMember: notConfigured,
}

const unconfiguredEvents: RaidEventRepository = {
  listForParty: async () => [],
  listAgenda: async () => [],
  schedule: notConfigured,
  update: notConfigured,
  cancel: notConfigured,
  respond: notConfigured,
  remind: notConfigured,
}

const unconfiguredAvailability: AvailabilityRepository = {
  listByOwner: async () => [],
  listByOwners: async () => new Map(),
  save: notConfigured,
  demand: async () => [],
}

const unconfiguredNotifications: PartyNotificationsRepository = {
  get: async () => null,
  save: notConfigured,
  remove: notConfigured,
  test: notConfigured,
  announce: notConfigured,
}

const unconfiguredInbox: NotificationRepository = {
  list: async () => [],
  markRead: async () => {},
  markAllRead: async () => {},
  subscribe: () => () => {},
}

const unconfiguredPush: PushDeviceRepository = {
  find: async () => null,
  save: notConfigured,
  remove: async () => {},
}

const unconfiguredSimulations: ArcanaSimulationRepository = {
  list: async () => [],
  get: async () => null,
  create: notConfigured,
  update: notConfigured,
  remove: notConfigured,
}

const unconfiguredRaidLogs: RaidLogRepository = {
  listBosses: async () => [],
  listForParty: async () => [],
  listMine: async () => [],
  save: notConfigured,
  remove: notConfigured,
  uploadImage: notConfigured,
  removeImage: async () => {},
  imageUrl: notConfigured,
  importReport: notConfigured,
  getReport: async () => null,
  removeReport: notConfigured,
}

let container: Container | null = null

export function getContainer(): Container {
  if (!container) {
    const supabase = isSupabaseConfigured() ? getSupabase() : null
    container = {
      authRepository: supabase ? new SupabaseAuthRepository(supabase) : unconfiguredAuth,
      characterDirectory: new HttpCharacterDirectory(),
      characterRepository: supabase ? new SupabaseCharacterRepository(supabase) : unconfiguredCharacters,
      classTopsRepository: supabase
        ? new SupabaseClassTopsRepository(supabase)
        : { list: async () => [], builds: async () => new Map() },
      sanctuaryCatalog: supabase ? new SupabaseSanctuaryCatalog(supabase) : { listActive: async () => [] },
      partyRepository: supabase ? new SupabasePartyRepository(supabase) : unconfiguredParties,
      raidEventRepository: supabase ? new SupabaseRaidEventRepository(supabase) : unconfiguredEvents,
      availabilityRepository: supabase ? new SupabaseAvailabilityRepository(supabase) : unconfiguredAvailability,
      partyNotificationsRepository: supabase
        ? new SupabasePartyNotificationsRepository(supabase)
        : unconfiguredNotifications,
      notificationRepository: supabase ? new SupabaseNotificationRepository(supabase) : unconfiguredInbox,
      pushDeviceRepository: supabase ? new SupabasePushDeviceRepository(supabase) : unconfiguredPush,
      patchNotesRepository: new HttpPatchNotesRepository(),
      arcanaSimulationRepository: supabase ? new SupabaseArcanaSimulationRepository(supabase) : unconfiguredSimulations,
      arcanaCatalogSource: supabase
        ? new SupabaseArcanaCatalogSource(supabase)
        : { observe: async () => ({ cards: [], skills: [] }) },
      raidLogRepository: supabase ? new SupabaseRaidLogRepository(supabase) : unconfiguredRaidLogs,
      questlogSource: new HttpQuestlogSource(),
    }
  }
  return container
}

export function overrideContainer(partial: Partial<Container>): void {
  container = { ...getContainer(), ...partial }
}
