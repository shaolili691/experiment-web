// authProvider.ts
import { fetchUserPermissions } from './permissionService';

export const authProvider = {
  async getPermissions() {
    const roleId = localStorage.getItem('roleId');
    if (!roleId) return null;

    return await fetchUserPermissions(Number(roleId));
  },
};
