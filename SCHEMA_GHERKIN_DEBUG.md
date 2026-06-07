# Schema-Gherkin 页面问题修复说明

## 🔍 根本原因

重新进入页面后，虽然映射数据（mappings）已从数据库加载，但**右侧 Gherkin 列表为空**，导致：
- ❌ 无法显示已保存的映射关系
- ❌ 连接线无法渲染（需要左右两侧都有数据）

**核心问题**：右侧列表依赖 `convertCode` 选择，页面刷新后选择状态丢失。

## ✅ 已实现的修复

### 1. **API 404 错误处理**
- 检测到后端 `/api/SchemaGherkins/specification/{id}` 端点不存在
- 实现降级策略：使用 `/api/SchemaGherkins` 加载所有映射，在前端按 schemaId 过滤

### 2. **自动选择第一个 ConvertCode**
- 页面加载后自动选择第一个可用的 ConvertCode
- 触发 Gherkin 场景列表加载，显示已保存的映射关系

### 3. **保持选择状态**
- 保存后刷新时保留 Schema 和 ConvertCode 的选择状态
- 自动重新加载对应的 Gherkin 列表

### 4. **增强的调试日志**
- 添加详细的控制台日志帮助诊断问题
- 使用表情符号标识不同阶段：🔄 加载中、📦 响应、✅ 成功、❌ 错误

## 🧪 测试步骤

1. **打开浏览器控制台** (F12)
2. **刷新页面并选择 Specification**
3. **观察控制台输出**，应该看到：
   ```
   🔄 Loading data for specification: 1
   📦 API Responses: { schemas: 13, convertCodes: 12 }
   ⚠️ Specification-specific endpoint not available, loading all mappings
   📦 Mappings response: success
   📋 Raw mapping data: [...]
   ✅ Processed mappings: X pairs (filtered for this specification)
   🎯 Auto-selecting first convert code: 1
   🔄 Loading scenarios for convertCode: 1
   📦 Scenarios response: { success: true, dataLength: Y }
   ✅ Filtered gherkins loaded: Y items
   👁️ Visible pairs calculation: { totalMappings: X, visibleSchemas: 13, visibleGherkins: Y, visiblePairs: Z }
   ```

4. **确认功能正常**：
   - ✅ 左侧显示 Schema 列表
   - ✅ 右侧自动显示第一个 ConvertCode 的 Gherkin 场景
   - ✅ 已保存的映射关系显示为蓝色连接线
   - ✅ 可以添加/删除映射关系
   - ✅ 保存后状态保持不变

## 🎯 预期行为

### 初次加载
1. 选择 Specification → 自动选择第一个 ConvertCode
2. 左右列表自动填充
3. 显示已保存的映射关系

### 保存后
1. 保持当前选择的 Schema 和 ConvertCode
2. 刷新映射数据
3. 重新显示连接线

### 手动切换 ConvertCode
1. 右侧列表更新为新的 Gherkin 场景
2. 显示与这些场景相关的映射关系

## 🐛 如果仍有问题

检查以下内容：
1. **后端 API** - 确认 `/api/SchemaGherkins` 端点可用
2. **数据结构** - 查看控制台的 "Raw mapping data" 输出
3. **过滤逻辑** - 检查 schemaIds 是否正确匹配
4. **ConvertCode 数据** - 确认有可用的 ConvertCode 列表

## 📝 代码变更摘要

### 文件：`SchemaGherkinLabelPage.tsx`
- ✅ 修复映射数据加载（支持降级到全量加载）
- ✅ 实现自动选择第一个 ConvertCode
- ✅ 添加详细调试日志
- ✅ 优化数据过滤逻辑

### 文件：`schemaGherkinService.ts`
- ✅ 优化 404 错误处理（静默失败，让调用方处理）
- ✅ 保持其他错误的日志输出
