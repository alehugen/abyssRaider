<script setup lang="ts">
import { errorMessage } from '@/shared/lib/errorMessage'
import { PhCircleNotch, PhLightbulb, PhPlus } from '@phosphor-icons/vue'
import { computed, ref, shallowRef, watch } from 'vue'
import { getContainer } from '@/app/container'
import { t } from '@/shared/i18n'
import { useRouter } from 'vue-router'
import { useCharactersStore } from '@/contexts/character/presentation/useCharactersStore'
import { Button } from '@/shared/presentation/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/presentation/ui/dialog'
import { Input } from '@/shared/presentation/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/presentation/ui/select'
import { isValidTime, WEEKDAYS, type RaidRoutine, type RoutineSlot } from '../../domain/RaidRoutine'
import { itemLevelWarning } from '../../domain/Sanctuary'
import { formatNextRaid, formatRoutine } from '../routineFormat'
import RoutineEditor from './RoutineEditor.vue'
import { APP_TIME_ZONE } from '@/shared/lib/brasilia'
import { usePartiesStore } from '../usePartiesStore'
import { REGION_LABEL } from '@/contexts/character/domain/Character'
import { bestSlots, formatMinutes, type Slot } from '@/contexts/scheduling/domain/Availability'
import { useSanctuariesStore } from '../useSanctuariesStore'

/** "Criar de novo": nome, santuário e recorrência de uma party finalizada. */
const props = defineProps<{ prefill?: { name: string; sanctuaryId: string; routine?: RaidRoutine | null } | null }>()

const router = useRouter()
const characters = useCharactersStore()
const raid = useSanctuariesStore()
const parties = usePartiesStore()

const open = ref(false)
const name = ref('')
const sanctuaryId = ref<string>('')
const characterLinkId = ref<string>('')
const submitting = ref(false)
const error = ref<string | null>(null)

// Recorrência opcional: dias da semana, cada um com seu horário (Brasília).
const slots = ref<RoutineSlot[]>([])
const routine = computed<RaidRoutine>(() => ({ slots: slots.value, timeZone: APP_TIME_ZONE }))
const hasRoutine = computed(() => slots.value.length > 0)
const routineValid = computed(() => slots.value.every((s) => isValidTime(s.time)))
const routinePreview = computed(() => {
  if (!hasRoutine.value || !routineValid.value) return null
  const next = formatNextRaid(routine.value)
  const text = formatRoutine(routine.value)
  const sentence = `${text.charAt(0).toUpperCase()}${text.slice(1)}.`
  return next ? `${sentence} ${t('party.create.nextRaid', { date: next })}` : sentence
})

const sanctuary = computed(() => raid.sanctuaries.find((s) => s.id === sanctuaryId.value) ?? null)

const characterOptions = computed(() =>
  characters.items.map((linked) => ({
    linked,
    // Item level abaixo do santuário só avisa: dá para montar a party antes de chegar lá.
    warning: sanctuary.value ? itemLevelWarning(linked.character, sanctuary.value) : null,
  })),
)

const selectedCharacter = computed(() => characterOptions.value.find((o) => o.linked.linkId === characterLinkId.value))
const canSubmit = computed(
  () =>
    name.value.trim().length >= 2 &&
    sanctuary.value &&
    selectedCharacter.value &&
    routineValid.value &&
    !submitting.value,
)

watch(open, async (isOpen) => {
  if (!isOpen) return
  error.value = null
  if (props.prefill) {
    name.value = props.prefill.name
    sanctuaryId.value = props.prefill.sanctuaryId
    slots.value = [...(props.prefill.routine?.slots ?? [])]
  }
  await Promise.all([raid.load(), characters.loaded ? null : characters.load()])
  sanctuaryId.value ||= raid.sanctuaries[0]?.id ?? ''
  characterLinkId.value ||= characterOptions.value[0]?.linked.linkId ?? ''
})

// --- sugestão de horário: quando há mais jogadores da região livres (raid é entre facções)
const demandSlots = shallowRef<Slot[]>([])
watch(
  () => selectedCharacter.value?.linked.character.region ?? '',
  async (key, _previous, onCleanup) => {
    // Trocou de personagem (outra região) antes da resposta: ela não vale mais.
    let stale = false
    onCleanup(() => (stale = true))
    demandSlots.value = []
    const c = selectedCharacter.value?.linked.character
    if (!key || !c) return
    try {
      const windows = await getContainer().availabilityRepository.demand(c.region)
      if (stale) return
      // Cada faixa conta como uma pessoa: as de um mesmo jogador nunca se sobrepõem.
      demandSlots.value = bestSlots(windows.map((w) => [w]), { limit: 3, minPeople: 2 })
    } catch {
      if (!stale) demandSlots.value = [] // sugestão é opcional: sem ela, o formulário segue igual
    }
  },
  { immediate: true },
)
const demandScope = computed(() => {
  const c = selectedCharacter.value?.linked.character
  return c ? REGION_LABEL[c.region] : ''
})

function useSlot(slot: Slot) {
  const time = formatMinutes(slot.start)
  slots.value = [...slots.value.filter((s) => s.day !== slot.weekday), { day: slot.weekday, time }].sort((a, b) => a.day - b.day)
}

async function submit() {
  if (!canSubmit.value || !sanctuary.value) return
  submitting.value = true
  error.value = null
  try {
    const id = await parties.create({
      name: name.value.trim(),
      sanctuaryId: sanctuary.value.id,
      characterLinkId: characterLinkId.value,
      routine: hasRoutine.value ? routine.value : null,
    })
    open.value = false
    name.value = ''
    slots.value = []
    await router.push({ name: 'party', params: { id } })
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogTrigger as-child>
      <slot>
        <Button>
          <PhPlus />
          {{ t('party.create.button') }}
        </Button>
      </slot>
    </DialogTrigger>

    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle class="font-display text-2xl">{{ t('party.create.title') }}</DialogTitle>
        <DialogDescription>
          {{ t('party.create.description') }}
        </DialogDescription>
      </DialogHeader>

      <p v-if="!characters.items.length && characters.loaded" class="text-sm text-muted-foreground">
        <i18n-t keypath="party.create.needCharacter" tag="span">
          <template #link>
            <RouterLink to="/me" class="font-medium text-foreground underline">{{ t('party.create.myCharacters') }}</RouterLink>
          </template>
        </i18n-t>
      </p>

      <form v-else class="space-y-4" @submit.prevent="submit">
        <label class="block space-y-1.5">
          <span class="text-sm font-medium">{{ t('party.create.name') }}</span>
          <Input v-model="name" maxlength="40" :placeholder="t('party.create.namePlaceholder')" autocomplete="off" />
        </label>

        <div class="space-y-1.5">
          <span id="sanctuary-label" class="text-sm font-medium">{{ t('party.create.sanctuary') }}</span>
          <Select v-model="sanctuaryId">
            <SelectTrigger class="w-full" aria-labelledby="sanctuary-label">
              <SelectValue :placeholder="t('party.create.sanctuaryPlaceholder')" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="s in raid.sanctuaries" :key="s.id" :value="s.id">{{ s.name }}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <fieldset class="space-y-1.5">
          <legend class="text-sm font-medium">
            {{ t('party.create.routine') }} <span class="font-normal text-muted-foreground">{{ t('party.create.optional') }}</span>
          </legend>
          <RoutineEditor v-model="slots" id-prefix="create-routine" />
          <p class="text-[13px] text-muted-foreground">
            {{
              routinePreview
                ? `${routinePreview} ${t('party.create.routineAuto')}`
                : t('party.create.routineNone')
            }}
          </p>
        </fieldset>

        <div v-if="demandSlots.length" class="space-y-1.5 rounded-xl bg-muted/60 p-3">
          <p class="flex items-center gap-1.5 text-[13px] font-medium">
            <PhLightbulb class="text-warning-ink" aria-hidden="true" />
            {{ t('party.create.demandTitle', { scope: demandScope }) }}
          </p>
          <div class="flex flex-wrap gap-1.5">
            <Button
              v-for="s in demandSlots"
              :key="`${s.weekday}-${s.start}`"
              type="button"
              size="sm"
              variant="outline"
              class="h-auto flex-col items-start gap-0 bg-background px-2.5 py-1.5 text-left"
              :title="t('party.create.demandUse', { day: WEEKDAYS[s.weekday]!.long, time: formatMinutes(s.start) })"
              @click="useSlot(s)"
            >
              <span class="text-[13px] font-medium">
                {{ WEEKDAYS[s.weekday]!.short }} {{ formatMinutes(s.start) }}–{{ formatMinutes(s.end) }}
              </span>
              <span class="text-xs font-normal text-muted-foreground">{{ t('party.create.players', s.people.length) }}</span>
            </Button>
          </div>
          <p class="text-xs text-muted-foreground">{{ t('party.create.demandHint') }}</p>
        </div>

        <div class="space-y-1.5">
          <span id="leader-label" class="text-sm font-medium">{{ t('party.create.character') }}</span>
          <Select v-model="characterLinkId">
            <SelectTrigger class="w-full" aria-labelledby="leader-label">
              <SelectValue :placeholder="t('party.create.characterPlaceholder')" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="o in characterOptions" :key="o.linked.linkId" :value="o.linked.linkId">
                {{ o.linked.character.name }}
                <span class="text-muted-foreground">{{ o.linked.character.serverName }}</span>
              </SelectItem>
            </SelectContent>
          </Select>
          <p v-if="selectedCharacter?.warning" class="text-[13px] text-warning-ink">
            {{ selectedCharacter.warning }}
          </p>
          <p v-else class="text-[13px] text-muted-foreground">
            {{ t('party.create.characterHint') }}
          </p>
        </div>

        <p v-if="error || raid.error" role="alert" class="text-sm text-destructive-ink">{{ error ?? raid.error }}</p>

        <DialogFooter>
          <Button type="button" variant="ghost" @click="open = false">{{ t('common.actions.cancel') }}</Button>
          <Button type="submit" :disabled="!canSubmit">
            <PhCircleNotch v-if="submitting" class="animate-spin" />
            {{ t('party.create.button') }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
