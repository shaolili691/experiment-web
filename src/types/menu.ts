// src/types/menu.ts
export interface MenuItem {
  id: string;
  name: string;
  path: string;
  icon?: string;
  children?: MenuItem[];
  [key: string]: any;
}
