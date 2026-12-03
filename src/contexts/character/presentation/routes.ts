import type { RouteRecordRaw } from 'vue-router'

export const characterRoutes: RouteRecordRaw[] = [
  {
    path: '/me',
    name: 'me',
    component: () => import('./views/MyCharactersView.vue'),
    meta: { requiresAuth: true },
  },
  {
    // ?vs=região:servidor:id = jogador da comparação.
    path: '/me/:linkId/fortalecimento',
    name: 'strength',
    component: () => import('./views/StrengthView.vue'),
    props: true,
    meta: { requiresAuth: true },
  },
]
