import type { Params } from '@angular/router';

// Other routes use entity_id for products/opportunities, not goals.
export function commerceGoalParams(route: string, goalId?: string | null): Params | null {
  return route === '/intelligence/business-agent' && goalId ? { goal_id: goalId } : null;
}
