import type { RouteRecordRaw } from 'vue-router'

export const arcanaRoutes: RouteRecordRaw[] = [
  {
    path: '/arcanas',
    name: 'arcana',
    component: () => import('./views/ArcanaSimulationsView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/arcanas/nova',
    name: 'arcana-new',
    component: () => import('./views/ArcanaPlannerView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/arcanas/:id',
    name: 'arcana-simulation',
    component: () => import('./views/ArcanaPlannerView.vue'),
    props: true,
    meta: { requiresAuth: true },
  },
]
