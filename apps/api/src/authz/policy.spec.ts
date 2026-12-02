import { canAddExpense, canManageAdmins, canTouchFamily, isStaff } from './policy';

describe('authz policy', () => {
  it('solo el dueño administra admins', () => {
    expect(canManageAdmins('OWNER')).toBe(true);
    expect(canManageAdmins('ADMIN')).toBe(false);
    expect(canManageAdmins('PARTICIPANT')).toBe(false);
    expect(canManageAdmins('VISITOR')).toBe(false);
  });

  it('dueño y admin son staff; la familia no', () => {
    expect(isStaff('OWNER')).toBe(true);
    expect(isStaff('ADMIN')).toBe(true);
    expect(isStaff('PARTICIPANT')).toBe(false);
  });

  it('una familia toca sus datos y el staff toca cualquiera', () => {
    expect(canTouchFamily('PARTICIPANT', 'user-ana', 'user-ana')).toBe(true);
    expect(canTouchFamily('VISITOR', 'user-ana', 'user-ana')).toBe(true);
    expect(canTouchFamily('PARTICIPANT', 'user-ana', 'user-martin')).toBe(false);
    expect(canTouchFamily('ADMIN', 'user-ana', 'user-lucia')).toBe(true);
    expect(canTouchFamily('OWNER', 'user-ana', 'user-fer')).toBe(true);
  });

  it('la baja no carga gastos nuevos', () => {
    expect(canAddExpense('ACTIVE')).toBe(true);
    expect(canAddExpense('DROPPED')).toBe(false);
  });
});
