<script setup lang="ts">
import { PhCircleNotch, PhImage, PhTrash } from '@phosphor-icons/vue'
import { computed, onBeforeUnmount, ref } from 'vue'
import ClassIcon from '@/contexts/character/presentation/components/ClassIcon.vue'
import { t } from '@/shared/i18n'
import { fromBrasiliaInputValue, toBrasiliaInputValue, tzLabel } from '@/shared/lib/brasilia'
import { errorMessage } from '@/shared/lib/errorMessage'
import { Button } from '@/shared/presentation/ui/button'
import { Input } from '@/shared/presentation/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/presentation/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/shared/presentation/ui/toggle-group'
import type { SaveRaidLogInput } from '../../application/saveRaidLog'
import {
  DIFFICULTIES,
  formatDuration,
  NOTE_MAX,
  parseDps,
  parseDuration,
  type Boss,
  type Difficulty,
  type RaidLog,
} from '../../domain/RaidLog'
import { compressImage } from '../../infrastructure/compressImage'

export interface LogMember {
  characterId: string
  name: string
  className: string
  /** id do jogo (liga o personagem aos jogadores do relatório do questlog). */
  aionId?: string
}

/**
 * Enviar ou editar um log. Novo: os membros aceitos vêm marcados. Editando: quem já estava
 * no log continua na lista mesmo se saiu da party.
 */
const props = defineProps<{
  bosses: Boss[]
  members: LogMember[]
  sanctuaryName: string
  log?: RaidLog | null
  save: (input: Omit<SaveRaidLogInput, 'partyId'>) => Promise<void>
}>()
/** `import`: o link é do questlog; a tela troca para a importação com ele. */
const emit = defineEmits<{ done: []; cancel: []; import: [url: string] }>()

const log = props.log ?? null
const bossId = ref(log?.bossId ?? '')
const difficulty = ref<Difficulty>(log?.difficulty ?? 'normal')
const when = ref(toBrasiliaInputValue(log ? new Date(log.foughtAt) : new Date()))
const durationText = ref(log?.durationSeconds ? formatDuration(log.durationSeconds) : '')
const url = ref(log?.url ?? '')
const note = ref(log?.note ?? '')

const rows = computed<LogMember[]>(() => {
  const list = [...props.members]
  for (const e of log?.entries ?? []) {
    if (!list.some((m) => m.characterId === e.characterId)) list.push(e)
  }
  return list
})
const checked = ref<Record<string, boolean>>(
  Object.fromEntries(
    rows.value.map((m) => [m.characterId, log ? log.entries.some((e) => e.characterId === m.characterId) : true]),
  ),
)
const dpsText = ref<Record<string, string>>(
  Object.fromEntries((log?.entries ?? []).map((e) => [e.characterId, e.dps === null ? '' : String(e.dps)])),
)

// --- print: o que já estava no log (editando) ou um arquivo novo, com prévia local.
const keepImage = ref(!!log?.imagePath)
const newFile = ref<File | null>(null)
const preview = ref<string | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)

function setPreview(file: File | null) {
  if (preview.value) URL.revokeObjectURL(preview.value)
  preview.value = file ? URL.createObjectURL(file) : null
}
function pickFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0] ?? null
  if (!file) return
  newFile.value = file
  keepImage.value = false
  setPreview(file)
}
function removeImage() {
  newFile.value = null
  keepImage.value = false
  setPreview(null)
  if (fileInput.value) fileInput.value.value = ''
}
onBeforeUnmount(() => setPreview(null))

const duration = computed(() => parseDuration(durationText.value))
const durationBad = computed(() => Number.isNaN(duration.value))
const isQuestlog = computed(() => /^https:\/\/(www\.)?questlog\.gg\/.*\/combat-logs\/reports\//.test(url.value.trim()))
const urlBad = computed(() => !!url.value.trim() && !/^https:\/\/\S+$/.test(url.value.trim()))
const dpsBad = (id: string) => Number.isNaN(parseDps(dpsText.value[id] ?? ''))
const foughtAt = computed(() => fromBrasiliaInputValue(when.value))
const hasAttachment = computed(() => !!url.value.trim() || keepImage.value || !!newFile.value)
const selected = computed(() => rows.value.filter((m) => checked.value[m.characterId]))

const busy = ref(false)
const error = ref<string | null>(null)
/** Já tentou salvar: daí em diante o aviso do que falta acompanha o formulário. */
const attempted = ref(false)

/** O que falta para salvar (o botão fica sempre ativo e diz isso ao clicar). */
const missing = computed(() => {
  if (!bossId.value) return t('raidlogs.form.bossRequired')
  if (!foughtAt.value) return t('raidlogs.form.dateRequired')
  if (!hasAttachment.value) return t('raidlogs.form.attachmentHint')
  if (!selected.value.length) return t('raidlogs.form.participantsRequired')
  if (durationBad.value) return t('raidlogs.form.durationInvalid')
  if (urlBad.value) return t('raidlogs.form.linkInvalid')
  if (selected.value.some((m) => dpsBad(m.characterId))) return t('raidlogs.form.dpsInvalid')
  return null
})
const shownError = computed(() => (attempted.value && missing.value) || error.value)

async function submit() {
  if (busy.value) return
  attempted.value = true
  error.value = null
  if (missing.value || !foughtAt.value) return
  busy.value = true
  try {
    const newImage = newFile.value ? await compressImage(newFile.value) : null
    await props.save({
      id: log?.id,
      newImage,
      previousImagePath: log?.imagePath ?? null,
      draft: {
        bossId: bossId.value,
        difficulty: difficulty.value,
        foughtAt: foughtAt.value.toISOString(),
        durationSeconds: duration.value as number | null,
        url: url.value,
        imagePath: keepImage.value ? (log?.imagePath ?? null) : null,
        note: note.value,
        entries: selected.value.map((m) => ({ characterId: m.characterId, dps: parseDps(dpsText.value[m.characterId] ?? '') })),
      },
    })
    emit('done')
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    busy.value = false
  }
}

const field = 'space-y-1.5'
const label = 'text-sm font-medium'
const hint = 'text-[13px] text-muted-foreground'
const warn = 'text-[13px] text-warning-ink'
</script>

<template>
  <form class="space-y-5" @submit.prevent="submit">
    <p v-if="!bosses.length" class="text-sm text-warning-ink">{{ t('raidlogs.form.noBosses', { sanctuary: sanctuaryName }) }}</p>

    <div class="grid gap-4 sm:grid-cols-2">
      <div :class="field">
        <label id="log-boss-label" :class="label">{{ t('raidlogs.form.boss') }}</label>
        <Select v-model="bossId">
          <SelectTrigger class="w-full" aria-labelledby="log-boss-label">
            <SelectValue :placeholder="t('raidlogs.form.bossPlaceholder')" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="b in bosses" :key="b.id" :value="b.id">{{ b.name }}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div :class="field">
        <span id="log-difficulty-label" :class="label">{{ t('raidlogs.form.difficulty') }}</span>
        <ToggleGroup
          :model-value="difficulty"
          type="single"
          variant="outline"
          class="grid w-full grid-cols-3"
          aria-labelledby="log-difficulty-label"
          @update:model-value="(v) => (difficulty = (v as Difficulty) || difficulty)"
        >
          <ToggleGroupItem
            v-for="d in DIFFICULTIES"
            :key="d"
            :value="d"
            class="data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
          >
            {{ t(`raidlogs.difficulty.${d}`) }}
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      <div :class="field">
        <label for="log-when" :class="label">
          {{ t('raidlogs.form.foughtAt') }} <span class="font-normal text-muted-foreground">({{ tzLabel() }})</span>
        </label>
        <Input id="log-when" v-model="when" type="datetime-local" />
      </div>
      <div :class="field">
        <label for="log-duration" :class="label">{{ t('raidlogs.form.duration') }}</label>
        <Input
          id="log-duration"
          v-model="durationText"
          inputmode="numeric"
          autocomplete="off"
          :placeholder="t('raidlogs.form.durationPlaceholder')"
          :aria-invalid="durationBad"
        />
        <p v-if="durationBad" :class="warn">{{ t('raidlogs.form.durationInvalid') }}</p>
      </div>
    </div>

    <fieldset class="space-y-3">
      <legend class="sr-only">{{ t('raidlogs.form.attachmentHint') }}</legend>
      <div :class="field">
        <label for="log-url" :class="label">{{ t('raidlogs.form.link') }}</label>
        <Input
          id="log-url"
          v-model="url"
          type="url"
          autocomplete="off"
          spellcheck="false"
          :placeholder="t('raidlogs.form.linkPlaceholder')"
          :aria-invalid="urlBad"
        />
        <p v-if="urlBad" :class="warn">{{ t('raidlogs.form.linkInvalid') }}</p>
        <div v-else-if="isQuestlog" class="flex flex-wrap items-center gap-2 rounded-lg bg-primary/10 p-2 text-[13px]">
          <span class="flex-1">{{ t('raidlogs.report.useImport') }}</span>
          <Button type="button" size="sm" @click="emit('import', url.trim())">{{ t('raidlogs.report.importTrigger') }}</Button>
        </div>
      </div>
      <div :class="field">
        <span :class="label">{{ t('raidlogs.form.image') }}</span>
        <input ref="fileInput" type="file" accept="image/png,image/jpeg,image/webp" class="sr-only" @change="pickFile" />
        <div class="flex flex-wrap items-center gap-3">
          <img v-if="preview" :src="preview" alt="" class="h-16 w-28 rounded-md bg-muted object-cover" />
          <span v-else-if="keepImage" class="inline-flex h-16 w-28 items-center justify-center rounded-md bg-muted text-muted-foreground">
            <PhImage :size="24" aria-hidden="true" />
          </span>
          <Button type="button" variant="outline" size="sm" @click="fileInput?.click()">
            <PhImage /> {{ preview || keepImage ? t('raidlogs.form.imageChange') : t('raidlogs.form.imagePick') }}
          </Button>
          <Button v-if="preview || keepImage" type="button" variant="ghost" size="sm" class="text-muted-foreground" @click="removeImage">
            <PhTrash /> {{ t('raidlogs.form.imageRemove') }}
          </Button>
        </div>
        <p :class="hint">{{ t('raidlogs.form.imageHint') }}</p>
      </div>
      <p :class="hasAttachment ? hint : warn">{{ t('raidlogs.form.attachmentHint') }}</p>
    </fieldset>

    <fieldset class="space-y-2">
      <legend :class="label">{{ t('raidlogs.form.participants') }}</legend>
      <p :class="hint">{{ t('raidlogs.form.participantsHint') }}</p>
      <ul class="divide-y rounded-xl border">
        <li v-for="m in rows" :key="m.characterId" class="flex items-center gap-3 px-3 py-2">
          <label class="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm">
            <input v-model="checked[m.characterId]" type="checkbox" class="size-4 flex-none accent-primary" />
            <ClassIcon :class-name="m.className" size="sm" />
            <span class="truncate">{{ m.name }}</span>
          </label>
          <Input
            v-model="dpsText[m.characterId]"
            class="h-8 w-32 text-right tabular-nums"
            inputmode="numeric"
            autocomplete="off"
            placeholder="DPS"
            :disabled="!checked[m.characterId]"
            :aria-label="t('raidlogs.form.dpsOf', { name: m.name })"
            :aria-invalid="dpsBad(m.characterId)"
            :title="dpsBad(m.characterId) ? t('raidlogs.form.dpsInvalid') : undefined"
          />
        </li>
      </ul>
    </fieldset>

    <div :class="field">
      <label for="log-note" :class="label">{{ t('raidlogs.form.note') }}</label>
      <Input id="log-note" v-model="note" :maxlength="NOTE_MAX" :placeholder="t('raidlogs.form.notePlaceholder')" />
    </div>

    <p v-if="shownError" role="alert" class="text-sm text-destructive-ink">{{ shownError }}</p>

    <div class="flex justify-end gap-2">
      <Button type="button" variant="ghost" :disabled="busy" @click="emit('cancel')">{{ t('common.actions.cancel') }}</Button>
      <Button type="submit" :disabled="busy">
        <PhCircleNotch v-if="busy" class="animate-spin" />
        {{ t('raidlogs.form.save') }}
      </Button>
    </div>
  </form>
</template>
