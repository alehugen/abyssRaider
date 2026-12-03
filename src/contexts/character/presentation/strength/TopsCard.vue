<script setup lang="ts">
import { PhArrowsLeftRight, PhCrown, PhX } from '@phosphor-icons/vue'
import { computed } from 'vue'
import { t } from '@/shared/i18n'
import { numberFormat } from '@/shared/i18n/format'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/presentation/ui/button'
import { REGION_LABEL, type Character, type Region } from '../../domain/Character'
import type { Cohort } from '../../domain/ClassTop'
import { median } from '../../domain/compareBuilds'
import ClassIcon from '../components/ClassIcon.vue'

/** O grupo de tops no lugar do outro jogador: quem são, de onde, e atalho para comparar com um só. */
const props = defineProps<{ cohort: Cohort; className: string; region: Region }>()
const emit = defineEmits<{ pick: [character: Character]; change: []; clear: [] }>()

const number = (n: number) => numberFormat().format(n)
const title = computed(() =>
  t(`character.strength.tops.${props.cohort.scope}`, {
    n: props.cohort.tops.length,
    className: props.className,
    region: REGION_LABEL[props.region],
  }),
)
const itemLevel = computed(() => median(props.cohort.tops.map((x) => x.character.itemLevel ?? 0)))

// Os termos do MetaBot.GG pedem link normal (sem nofollow) para a página de onde veio o dado.
const source = computed(
  () =>
    `https://metabot.gg/en/aion-2/leaderboards${props.cohort.scope === 'region' ? `/${props.region}/${props.className.toLowerCase()}` : ''}`,
)
</script>

<template>
  <article class="relative flex min-h-36 flex-col justify-between gap-3 rounded-2xl bg-card p-4 shadow-card sm:px-5">
    <div class="pr-20">
      <p class="text-xs font-semibold text-highlight-ink">{{ t('character.strength.compare.role') }}</p>
      <div class="mt-0.5 flex items-center gap-2">
        <ClassIcon :class-name="className" />
        <h3 class="font-display text-xl leading-tight font-semibold">{{ title }}</h3>
      </div>
      <p class="mt-1 text-sm text-muted-foreground tabular-nums">{{ t('character.strength.tops.median', { n: number(itemLevel) }) }}</p>
    </div>

    <ol class="flex flex-wrap items-end gap-1.5">
      <li v-for="(x, i) in cohort.tops" :key="x.topId">
        <button
          type="button"
          data-action="top"
          :title="`${x.character.name}, ${number(x.character.itemLevel ?? 0)}`"
          :aria-label="t('character.strength.tops.player', { place: i + 1, name: x.character.name, itemLevel: number(x.character.itemLevel ?? 0) })"
          :class="
            cn(
              `faction-${x.character.faction}`,
              'relative block size-11 overflow-hidden rounded-lg bg-faction-soft ring-2 ring-faction/60 transition-shadow hover:ring-foreground focus-visible:ring-foreground focus-visible:outline-none',
              i === 0 && 'ring-primary',
            )
          "
          @click="emit('pick', x.character)"
        >
          <img v-if="x.character.portraitUrl" :src="x.character.portraitUrl" alt="" loading="lazy" class="size-full object-cover object-top" />
          <span v-else class="grid size-full place-items-center font-display font-bold text-faction-ink">
            {{ x.character.name.slice(0, 2).toUpperCase() }}
          </span>
          <span v-if="i === 0" class="absolute right-0 bottom-0 grid size-4.5 place-items-center rounded-tl-md bg-primary text-primary-foreground">
            <PhCrown :size="12" weight="fill" aria-hidden="true" />
          </span>
        </button>
      </li>
    </ol>

    <div class="space-y-1 text-xs text-muted-foreground">
      <p>{{ t('character.strength.tops.explain') }}</p>
      <i18n-t keypath="character.strength.tops.credit" scope="global" tag="p">
        <template #source>
          <a :href="source" target="_blank" rel="noopener" class="underline underline-offset-2 hover:text-foreground">MetaBot.GG</a>
        </template>
      </i18n-t>
    </div>

    <div class="absolute top-2.5 right-2.5 flex items-center gap-0.5">
      <Button
        size="icon"
        variant="ghost"
        class="size-8 text-muted-foreground"
        :title="t('character.strength.compare.change')"
        :aria-label="t('character.strength.compare.change')"
        @click="emit('change')"
      >
        <PhArrowsLeftRight />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        class="size-8 text-muted-foreground"
        :title="t('character.strength.compare.clear')"
        :aria-label="t('character.strength.compare.clear')"
        @click="emit('clear')"
      >
        <PhX />
      </Button>
    </div>
  </article>
</template>
