// src/App.js
import * as React from "react";
import { Admin, Resource, fetchUtils, CustomRoutes } from "react-admin";
import { Route } from 'react-router-dom';
// ...其他代码...
import simpleRestProvider from "ra-data-simple-rest";
import authProvider from "./authProvider.js";
import { useEffect } from "react";
// 导入缓存管理器
import {  PermissionChangeListener } from "./services/cacheManager.ts";
import CustomLayout from './components/Layout.tsx';
import MyLoginPage from "./pages/login/MyLoginPage.tsx";
import './App.css';
import theme from "./theme.js";
import UserList from "./pages/RBAC/User/UserList.tsx";
import UserEdit from "./pages/RBAC/User/UserEdit.tsx";
import UserCreate from "./pages/RBAC/User/UserCreate.tsx";
import DepartmentList from "./pages/RBAC/Department/DepartmentList.tsx";
import DepartmentEdit from "./pages/RBAC/Department/DepartmentEdit.tsx";
import DepartmentCreate from "./pages/RBAC/Department/DepartmentCreate.tsx";
import RoleList from "./pages/RBAC/Role/RoleList.tsx";
import RoleEdit from "./pages/RBAC/Role/RoleEdit.tsx";
import ActionList from "./pages/RBAC/Action/ActionList.tsx";
import ActionEdit from "./pages/RBAC/Action/ActionEdit.tsx";
import ActionCreate from "./pages/RBAC/Action/ActionCreate.tsx";
import MenuList from "./pages/RBAC/Menu/MenuList.tsx";
import MenuEdit from "./pages/RBAC/Menu/MenuEdit.tsx";
import MenuCreate from "./pages/RBAC/Menu/MenuCreate.tsx";

import ConvertCodeList from "./pages/ConvertCode/ConvertCodeList.tsx";
import ConvertCodeEdit from "./pages/ConvertCode/ConvertCodeEdit.tsx";
import ConvertCodeCreate from "./pages/ConvertCode/ConvertCodeCreate.tsx";
import ConvertCodeView from "./pages/ConvertCode/ConvertCodeView.tsx";
import LanguageConventionPage from "./pages/LanguageConvention/LanguageConventionPage.tsx";
import SpecificationPage from "./pages/Specification/SpecificationPage.tsx";
import SpecificationCreate from "./pages/Specification/SpecificationCreate.tsx";
import SpecificationEdit from "./pages/Specification/SpecificationEdit.tsx";
import SpecificationView from "./pages/Specification/SpecificationView.tsx";
import SchemaGherkinLabelPage from "./pages/SchemaGherkin/SchemaGherkinLabelPage.tsx";
import ReportPage from "./pages/Report/ReportPage.tsx";
import ReportDetailPage from "./pages/Report/ReportDetailPage.tsx";
import PlaywrightDashboard from './pages/playwright/PlaywrightDashboard.tsx';
import PlaywrightTestDetailPage from './pages/playwright/PlaywrightTestDetailPage.tsx';

import polyglotI18nProvider from 'ra-i18n-polyglot';
import englishMessages from 'ra-language-english';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { enUS } from 'date-fns/locale/en-US';
import RoleCreate from "./pages/RBAC/Role/RoleCreate.tsx";

const i18nProvider = polyglotI18nProvider(() => englishMessages, 'en');
const fetchJsonWithAuth = (url, options = {}) => {
  if (!options.headers) {
    options.headers = new Headers({ Accept: "application/json" });
  }
  const token = localStorage.getItem("token");
  if (token) {
    options.headers.set("Authorization", `Bearer ${token}`);
  }
  // 添加错误处理
  return fetchUtils.fetchJson(url, options).catch((error) => {
    const status = error.status || (error.response && error.response.status);

    if (status === 401 || status === 403) {
      return Promise.reject({ status, message: 'Unauthorized' });
    }

    if (error instanceof TypeError) {
      return Promise.reject({ status: 0, message: 'Network error or server down' });
    }

    return Promise.reject(error);
  });
};
const apiUrl = process.env.REACT_APP_API_URL || "http://localhost:5180/api";
const baseProvider = simpleRestProvider(`${apiUrl}`, fetchJsonWithAuth); // 后端 API 地址

// 包装一层，覆盖 deleteMany 和 ConvertCode 资源
const dataProvider = {
  ...baseProvider,

  getList: async (resource, params) => {
    // ConvertCode 资源自定义处理
    if (resource === 'ConvertCode') {
      const { page, perPage } = params.pagination;
      const { field, order } = params.sort;
      const filter = params.filter || {};
      
      const token = localStorage.getItem("token");
      const headers = new Headers({ Accept: "application/json" });
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }

      try {
        // 构建查询字符串
        const queryParams = new URLSearchParams({
          page: String(page),
          perPage: String(perPage),
          pageNumber: String(page),
          pageSize: String(perPage),
          sortField: field,
          sortOrder: order,
        });
        
        // 添加过滤参数
        if (filter.specificationId) {
          queryParams.append('specificationId', String(filter.specificationId));
        }
        if (filter.aiMode) {
          queryParams.append('aiMode', filter.aiMode);
        }
        if (filter.prompt) {
          queryParams.append('prompt', filter.prompt);
        }
        
        const url = `${apiUrl}/ConvertCode?${queryParams.toString()}`;
        const response = await fetch(url, { headers });
        const json = await response.json();
        
        // 处理后端返回的数据格式
        const rawData = Array.isArray(json) ? json : (json.data || []);
        const normalizedFilter = {
          specificationId: filter.specificationId,
          aiMode: filter.aiMode,
          prompt: filter.prompt,
        };

        const filteredData = rawData.filter((item) => {
          const sid = item?.specificationId ?? item?.SpecificationId ?? item?.specification_id;
          const specOk = normalizedFilter.specificationId
            ? String(sid) === String(normalizedFilter.specificationId)
            : true;
          const aiOk = normalizedFilter.aiMode
            ? String(item?.aiMode || '') === String(normalizedFilter.aiMode)
            : true;
          const promptOk = normalizedFilter.prompt
            ? String(item?.prompt || '').includes(String(normalizedFilter.prompt))
            : true;

          return specOk && aiOk && promptOk;
        });

        const total = filteredData.length;

        // Backend compatibility fallback: if API returns unpaged full data,
        // slice client-side to guarantee RA pagination behavior.
        const start = (page - 1) * perPage;
        const end = start + perPage;
        const data = filteredData.length > perPage ? filteredData.slice(start, end) : filteredData;
        
        return {
          data,
          total,
        };
      } catch (error) {
        console.error('ConvertCode getList error:', error);
        return { data: [], total: 0 };
      }
    }

    // AIModel 资源自定义处理
    if (resource === 'AIModel') {
      const token = localStorage.getItem("token");
      const headers = new Headers({ Accept: "application/json" });
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }

      try {
        const url = `${apiUrl}/AIModel`;
        const response = await fetch(url, { headers });
        const json = await response.json();
        
        // 处理后端返回的数据格式
        const data = Array.isArray(json) ? json : (json.data || []);
        const total = json.total || data.length;
        
        return {
          data: data,
          total: total,
        };
      } catch (error) {
        console.error('AIModel getList error:', error);
        return { data: [], total: 0 };
      }
    }
    
    // 其他资源使用默认处理
    return baseProvider.getList(resource, params);
  },

  getOne: async (resource, params) => {
    if (resource === 'ConvertCode') {
      const token = localStorage.getItem("token");
      const headers = new Headers({ Accept: "application/json" });
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }

      const response = await fetch(`${apiUrl}/ConvertCode/${params.id}`, { headers });
      const json = await response.json();
      
      return { data: json.data || json };
    }
    
    return baseProvider.getOne(resource, params);
  },

  create: async (resource, params) => {
    if (resource === 'ConvertCode') {
      const token = localStorage.getItem("token");
      const headers = new Headers({
        Accept: "application/json",
        "Content-Type": "application/json",
      });
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }

      const response = await fetch(`${apiUrl}/ConvertCode/save`, {
        method: "POST",
        headers,
        body: JSON.stringify(params.data),
      });
      const json = await response.json();
      
      return { data: { ...params.data, id: json.id || json.data?.id } };
    }
    
    return baseProvider.create(resource, params);
  },

  update: async (resource, params) => {
    if (resource === 'ConvertCode') {
      const token = localStorage.getItem("token");
      const headers = new Headers({
        Accept: "application/json",
        "Content-Type": "application/json",
      });
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }

      const response = await fetch(`${apiUrl}/ConvertCode/save/${params.id}`, {
        method: "PUT",
        headers,
        body: JSON.stringify(params.data),
      });
      await response.json();
      
      return { data: { ...params.data, id: params.id } };
    }
    
    return baseProvider.update(resource, params);
  },

  delete: async (resource, params) => {
    if (resource === 'ConvertCode') {
      const token = localStorage.getItem("token");
      const headers = new Headers({ Accept: "application/json" });
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }

      await fetch(`${apiUrl}/ConvertCode/${params.id}`, {
        method: "DELETE",
        headers,
      });
      
      return { data: params.previousData };
    }
    
    return baseProvider.delete(resource, params);
  },

  deleteMany: async (resource, params) => {
    const token = localStorage.getItem("token"); // 获取 token
    const headers = new Headers({
      Accept: "application/json",
      "Content-Type": "application/json",
    });

    if (token) {
      headers.set("Authorization", `Bearer ${token}`); // 添加 Authorization 头
    }

    const response = await fetch(`${apiUrl}/${resource}/batchDelete`, {
      method: "POST",
      headers,
      body: JSON.stringify(params.ids), // 传递要删除的 ID 列表,
    });

    // fetch() does not throw on non-2xx. Make sure react-admin doesn't
    // treat 404/500 as success.
    if (!response.ok) {
      let message = `Batch delete failed (${response.status})`;
      try {
        const text = await response.text();
        if (text) {
          try {
            const json = JSON.parse(text);
            message = json.message || json.detail || message;
          } catch {
            message = text;
          }
        }
      } catch {
        // ignore parsing errors
      }

      const error = new Error(message);
      error.status = response.status;
      throw error;
    }

    return { data: params.ids };
  },
}
const App = () => {

  // 初始化缓存管理器和事件监听器
  useEffect(() => {
    // 在浏览器 console 输出调试信息
    // eslint-disable-next-line no-console
    console.log('[App] Cache management initialized');
    // eslint-disable-next-line no-console
    console.log('[App] Use window.__cacheDebug to manage caches');

    // 注册权限变更监听器（可以集成 WebSocket 或事件总线）
    PermissionChangeListener.on('userPermissionChanged', (data) => {
      // eslint-disable-next-line no-console
      console.log('[App] User permission changed:', data);
    });

    PermissionChangeListener.on('rolePermissionChanged', (data) => {
      // eslint-disable-next-line no-console
      console.log('[App] Role permission changed:', data);
    });

    PermissionChangeListener.on('menuPermissionChanged', (data) => {
      // eslint-disable-next-line no-console
      console.log('[App] Menu permission changed:', data);
    });

    return () => {
      // 清理监听器
    };
  }, []);

  return (
    <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={enUS}>
      <Admin
        i18nProvider={i18nProvider}
        theme={theme}
        layout={CustomLayout}
        authProvider={authProvider}
        dataProvider={dataProvider}
        // dashboard={Dashboard}
        loginPage={MyLoginPage}
        queryClientOptions={{
          defaultOptions: {
            queries: {
              retry: false,
              staleTime: 0,
              refetchOnWindowFocus: true,
              refetchOnReconnect: true,
            },
          },
        }}
      >
      <Resource name="permissionUsers" list={UserList} edit={UserEdit} create={UserCreate} />
      <Resource name="permissionDepartment" list={DepartmentList} edit={DepartmentEdit} create={DepartmentCreate} />
      <Resource name="permissionRoles" list={RoleList} edit={RoleEdit} create={RoleCreate} />
      <Resource name="permissionActions" list={ActionList} edit={ActionEdit} create={ActionCreate} />
      <Resource name="permissionMenus" list={MenuList} edit={MenuEdit} create={MenuCreate} />
  
      <Resource
        name="ConvertCode"
        list={ConvertCodeList}
        edit={ConvertCodeEdit}
        create={ConvertCodeCreate}
        options={{ label: "Record", menu: null }}
      />

      {/* Custom Routes */}
      <CustomRoutes>
        <Route path="/language-convention" element={<LanguageConventionPage />} />
        <Route path="/specification" element={<SpecificationPage />} />
        <Route path="/specification/create" element={<SpecificationCreate />} />
        <Route path="/specification/edit/:id" element={<SpecificationEdit />} />
        <Route path="/specification/view/:id" element={<SpecificationView />} />
        <Route path="/schema-gherkin-label" element={<SchemaGherkinLabelPage />} />
        <Route path="/report" element={<ReportPage />} />
        <Route path="/report/detail/:id" element={<ReportDetailPage />} />
        <Route path="/ConvertCode/view/:id" element={<ConvertCodeView />} />
        <Route path="/playwright-stats" element={<PlaywrightDashboard />} />
        <Route path="/playwright-stats/detail/:runId/:testId" element={<PlaywrightTestDetailPage />} />
        <Route path="PlaywrightStats" element={<PlaywrightDashboard />} />
        <Route path="PlaywrightStats/detail/:runId/:testId" element={<PlaywrightTestDetailPage />} />

      </CustomRoutes>
      </Admin>
    </LocalizationProvider>
  );
};

export default App;
