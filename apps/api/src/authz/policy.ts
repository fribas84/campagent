export type ViewerRole = 'OWNER' | 'ADMIN' | 'PARTICIPANT' | 'VISITOR';

export function isOwner(role: ViewerRole): boolean {
  return role === 'OWNER';
}

export function isStaff(role: ViewerRole): boolean {
  return role === 'OWNER' || role === 'ADMIN';
}

/** Dueño o admin, o la propia familia. */
export function canTouchFamily(
  role: ViewerRole,
  registrationUserId: string,
  actorId: string,
): boolean {
  if (isStaff(role)) return true;
  return registrationUserId === actorId;
}

export function canAddExpense(status: 'ACTIVE' | 'DROPPED'): boolean {
  return status === 'ACTIVE';
}

export function canManageAdmins(role: ViewerRole): boolean {
  return isOwner(role);
}
