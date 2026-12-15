<script setup lang="ts">
import { cn } from '@/shared/lib/utils'
import { vGlare } from '@/shared/presentation/directives/glare'
import { enchantLabel, type Gear, type GearDetail } from '../../domain/CharacterBuild'
import { gradeClass } from '@/shared/presentation/grade'

/** Arcana como carta: a arte do jogo inteira, moldura da raridade e as skills que ela dá. */
defineProps<{ gear: Gear; detail?: Pick<GearDetail, 'category' | 'skills'>; note?: string }>()
</script>

<template>
  <article :class="cn(gradeClass(gear.grade), 'flex h-full flex-col gap-3')">
    <div
      v-glare
      class="relative isolate aspect-3/4 overflow-hidden rounded-xl border-2 border-(--grade) bg-icon-well shadow-card ring-1 ring-black/40 ring-inset pointer-fine:hover:shadow-card-hover"
    >
      <img v-if="gear.icon" :src="gear.icon" alt="" loading="lazy" class="absolute inset-0 -z-10 size-full object-cover" />
      <div class="absolute inset-0 -z-10 bg-linear-to-t from-black/90 via-black/25 via-45% to-transparent" />
      <span
        v-if="gear.enchantLevel"
        class="absolute top-2 right-2 rounded-md bg-black/70 px-1.5 text-sm font-bold text-(--grade) tabular-nums"
      >
        {{ enchantLabel(gear) }}
      </span>
      <div class="absolute inset-x-0 bottom-0 p-3 text-white">
        <p v-if="detail" class="text-xs text-white/70">{{ detail.category }}</p>
        <h3 class="font-display text-base leading-tight font-semibold text-balance">{{ gear.name }}</h3>
      </div>
    </div>
    <p v-if="note" class="-mt-1 text-xs text-muted-foreground">{{ note }}</p>
    <ul v-if="detail?.skills.length" class="space-y-1.5">
      <li v-for="s in detail.skills" :key="s.name" class="flex items-center gap-2 text-[13px] leading-tight">
        <img v-if="s.icon" :src="s.icon" alt="" loading="lazy" class="size-6 flex-none rounded bg-icon-well" />
        <span class="min-w-0 flex-1">{{ s.name }}</span>
        <b class="flex-none tabular-nums">+{{ s.level }}</b>
      </li>
    </ul>
  </article>
</template>
