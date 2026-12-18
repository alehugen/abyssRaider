import type { RouteRecordRaw } from 'vue-router'

export const raidLogRoutes: RouteRecordRaw[] = [
  {
    path: '/logs',
    name: 'my-logs',
    component: () => import('./views/MyLogsView.vue'),
    meta: { requiresAuth: true },
  },
]
