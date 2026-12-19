<script setup lang="ts">
import ArcanaArt from '../components/ArcanaArt.vue'
import { cn } from '@/shared/lib/utils'
import { enchantLabel, type Gear, type GearDetail } from '../../domain/CharacterBuild'
import { gradeClass } from '@/shared/presentation/grade'

/** Arcana como carta: a arte do jogo inteira, moldura da raridade e as skills que ela dá. */
defineProps<{ gear: Gear; detail?: Pick<GearDetail, 'category' | 'skills'>; note?: string }>()
</script>

<template>
  <article :class="cn(gradeClass(gear.grade), 'flex h-full flex-col gap-3')">
    <ArcanaArt v-slot="{ framed }" :art="gear.icon">
      <span
        v-if="gear.enchantLevel"
        class="absolute top-[6%] right-[8%] rounded-md bg-black/70 px-1.5 text-sm font-bold text-(--grade) tabular-nums"
      >
        {{ enchantLabel(gear) }}
      </span>
      <!-- Carta pronta do jogo não tem o nosso degradê: o nome ganha um fundo sobre a moldura dela. -->
      <div :class="cn('absolute text-white', framed ? 'inset-x-[9%] bottom-[7%] rounded-md bg-black/75 px-2 py-1.5' : 'inset-x-0 bottom-0 p-3')">
        <p v-if="detail" class="text-xs text-white/70">{{ detail.category }}</p>
        <h3 class="font-display text-base leading-tight font-semibold text-balance">{{ gear.name }}</h3>
      </div>
    </ArcanaArt>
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
