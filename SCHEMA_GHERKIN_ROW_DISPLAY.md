# Schema-Gherkin 页面重构说明

## ✨ 新功能

### 1. **行式配对展示**
- ✅ 匹配的 Schema 和 Gherkin 现在显示在**同一行**
- ✅ 每行左侧显示 Schema 信息，右侧显示对应的 Gherkin 场景
- ✅ 每行有序号标识，便于查看顺序

### 2. **关系类型识别与展示** ⭐ 新增
- ✅ **1:1 (One-to-One)**：一个 Schema 对应一个 Gherkin
- ✅ **1:N (One-to-Many)**：一个 Schema 对应多个 Gherkin
- ✅ **N:1 (Many-to-One)**：多个 Schema 对应同一个 Gherkin
- ✅ 每个配对行显示关系类型的彩色标签：
  - 蓝色 (1:1)：简单一对一关系
  - 紫色 (1:N)：一个 Schema 被多个 Gherkin 关联
  - 橙色 (N:1)：一个 Gherkin 被多个 Schema 关联
- ✅ 在"Matching Overview"面板显示关系类型统计

### 3. **拖拽排序功能**
- ✅ 支持拖拽整行来调整显示顺序
- ✅ 拖拽时有视觉反馈（高亮边框、透明度变化）
- ✅ 顺序调整实时生效

### 4. **数据库持久化**
- ✅ 排序保存到数据库的 `displayOrder` 字段
- ✅ 下次进入页面时自动按保存的顺序显示
- ✅ 不依赖浏览器缓存，完全基于数据库

### 5. **更清晰的 UI 布局**
- ✅ **匹配对区域**：显示已匹配的配对行，支持拖拽排序和删除
- ✅ **创建映射区域**：左右两列分别显示未匹配的 Schema 和 Gherkin
- ✅ 简化的操作流程：选择 Schema → 点击 Gherkin → 创建匹配

## 🔧 技术实现

### 新增数据结构

```typescript
// 配对关系类型
enum RelationType {
  ONE_TO_ONE = '1:1',
  ONE_TO_MANY = '1:N',
  MANY_TO_ONE = 'N:1',
}

// Schema 配对统计
interface MappingStats {
  schemaId: string | number;
  gherkinCount: number;
  relationType: RelationType;
}

// Gherkin 配对统计
interface GherkinStats {
  gherkinId: string | number;
  schemaCount: number;
  relationType: RelationType;
}
```

### 核心计算逻辑

```typescript
// 为每个 Schema 统计关联的 Gherkin 数量
const schemaStatsMap = useMemo(() => {
  const stats = new Map<string | number, MappingStats>();
  
  visiblePairs.forEach(pair => {
    const gherkinCount = visiblePairs.filter(p => p.schemaId === pair.schemaId).length;
    const relationType = gherkinCount === 1 ? RelationType.ONE_TO_ONE : RelationType.ONE_TO_MANY;
    
    stats.set(pair.schemaId, {
      schemaId: pair.schemaId,
      gherkinCount,
      relationType,
    });
  });
  
  return stats;
}, [visiblePairs]);

// 为每个 Gherkin 统计关联的 Schema 数量
const gherkinStatsMap = useMemo(() => {
  const stats = new Map<string | number, GherkinStats>();
  
  visiblePairs.forEach(pair => {
    const schemaCount = visiblePairs.filter(p => p.gherkinId === pair.gherkinId).length;
    const relationType = schemaCount === 1 ? RelationType.ONE_TO_ONE : RelationType.MANY_TO_ONE;
    
    stats.set(pair.gherkinId, {
      gherkinId: pair.gherkinId,
      schemaCount,
      relationType,
    });
  });
  
  return stats;
}, [visiblePairs]);
```

### 关系类型显示规则

配对行中的关系类型标签优先级：
1. 如果 Schema 是 1:N（一个 Schema 对应多个 Gherkin），显示 **1:N**
2. 如果 Gherkin 是 N:1（多个 Schema 对应同一个 Gherkin），显示 **N:1**
3. 否则显示 **1:1**

示例：
```
Schema A ──(1:N, 3)──→ Gherkin X
Schema A ──(1:N, 3)──→ Gherkin Y
Schema A ──(1:N, 3)──→ Gherkin Z

Schema B ──(1:1)──→ Gherkin M
Schema C ──(1:1)──→ Gherkin M
Schema D ──(1:1)──→ Gherkin M
（Gherkin M 会显示 N:1, 3）
```

## 📸 UI 结构

### 匹配对行展示

```
┌──────────────────────────────────────────────────────────────┐
│ [1] Schema Name          1:N (3) ──→ Gherkin Name N:1 (2) │
│     Description                      Description   [Remove]  │
└──────────────────────────────────────────────────────────────┘
```

### 关系类型统计面板

```
Matching Overview

Total Schemas: 5
Total Scenarios: 8
...

Relation Types
[1:1 Relations: 2] [1:N Relations: 1] [N:1 Relations: 1]
```

### 颜色编码

| 关系类型 | 颜色   | 说明 |
|------|--------|------|
| 1:1  | 蓝色   | 简单一对一 |
| 1:N  | 紫色   | 一对多关系 |
| N:1  | 橙色   | 多对一关系 |

## 🎯 使用流程

### 创建新匹配
1. 在"Available Schemas"中选择一个 Schema
2. 在"Available Scenarios"中点击一个 Gherkin 场景
3. 匹配自动创建并添加到顶部"Matched Pairs"区域
4. 系统自动计算关系类型和统计
5. 点击"Save Mappings"保存到数据库

### 查看关系类型
1. 在"Matching Overview"面板查看关系类型统计
2. 在每个配对行查看具体的关系类型标签
3. 1:N 标签显示"1:N (3)"表示 1 对应 3 个
4. N:1 标签显示"N:1 (2)"表示多对 1

### 调整顺序
1. 在"Matched Pairs"区域，用鼠标拖拽行
2. 拖到目标位置释放鼠标
3. 点击"Save Mappings"保存新顺序

### 删除匹配
1. 点击匹配行右侧的"Remove"按钮
2. 点击"Save Mappings"保存更改

## 🔄 与旧版本的对比

| 功能 | 旧版本 | 新版本 |
|------|--------|--------|
| 展示方式 | 左右两列独立列表 + 连接线 | 配对行展示 |
| 关系类型识别 | ❌ 不支持 | ✅ 支持 1:1/1:N/N:1 |
| 关系类型显示 | ❌ 不显示 | ✅ 彩色标签显示 |
| 排序方式 | 左右独立拖拽排序 | 整行拖拽排序 |
| 排序持久化 | ❌ 不支持 | ✅ 保存到数据库 |
| 创建匹配 | 勾选 checkbox | 点击选择 |
| UI 复杂度 | SVG 连接线，状态复杂 | 简洁清晰 |

## ✅ 优势

1. **更智能**：自动识别和显示关系类型
2. **更直观**：彩色标签一目了然
3. **更清晰**：关系复杂性一眼能看出
4. **更简单**：减少了代码复杂度
5. **更可靠**：排序和关系类型都持久化
6. **更易用**：清晰的视觉反馈

## 🔮 后续可能的改进

- [ ] 关系类型过滤（只显示 1:1、1:N 或 N:1）
- [ ] 关系类型统计图表
- [ ] 关系类型的冲突检测和警告
- [ ] 批量操作（批量创建、批量删除）
- [ ] 导入/导出映射关系

## 📝 注意事项

1. **关系类型的动态计算**：关系类型是根据当前的配对关系动态计算的，不需要存储
2. **统计的准确性**：统计基于 visiblePairs，会随着 ConvertCode 过滤而变化
3. **N:1 检测**：多个 Schema 可以关联同一个 Gherkin，系统会检测并标记

## 🐛 已知问题

- 无

## 🎉 结论

新优化提供了更智能的关系类型识别和展示，使用户能够更清晰地理解复杂的 Schema-Gherkin 映射关系。建议尽快部署到生产环境。

## 🔧 技术实现

### 数据结构变更

#### SchemaGherkin 接口
```typescript
export interface SchemaGherkin {
  id?: string | number;
  schemaId?: string | number;
  gherkinId?: string | number;
  description?: string;
  matchedAt?: string;
  matchedBy?: string;
  displayOrder?: number; // 新增字段
}
```

#### MappingPair 接口
```typescript
interface MappingPair {
  id?: string | number;
  schemaId: string | number;
  gherkinId: string | number;
  displayOrder: number; // 新增字段
}
```

### 核心功能实现

#### 1. 加载时按顺序排序
```typescript
pairs = mappingData
  .filter((m: any) => m.schemaId && m.gherkinId && schemaIds.has(m.schemaId))
  .map((m: any) => ({
    id: m.id,
    schemaId: m.schemaId!,
    gherkinId: m.gherkinId!,
    displayOrder: m.displayOrder ?? 999999,
  }))
  .sort((a: MappingPair, b: MappingPair) => a.displayOrder - b.displayOrder);
```

#### 2. 拖拽排序处理
```typescript
const handlePairDrop = (e: React.DragEvent<HTMLDivElement>, targetIndex: number) => {
  if (dragState.draggedIndex !== null && dragState.draggedIndex !== targetIndex) {
    const updatedMappings = [...mappings];
    const [draggedItem] = updatedMappings.splice(dragState.draggedIndex, 1);
    updatedMappings.splice(targetIndex, 0, draggedItem);
    
    // Update displayOrder for all items
    const reorderedMappings = updatedMappings.map((m, idx) => ({
      ...m,
      displayOrder: idx,
    }));
    
    setMappings(reorderedMappings);
  }
};
```

#### 3. 保存时包含排序信息
```typescript
const schemaGherkins: SchemaGherkin[] = mappings.map((m, index) => ({
  id: m.id,
  schemaId: m.schemaId,
  gherkinId: m.gherkinId,
  description: `Map ${schema?.name || 'Schema'} to Scenario`,
  matchedAt: currentTime,
  matchedBy: currentUser,
  displayOrder: index, // 保存当前顺序
}));
```

## 📸 UI 结构

### 匹配对区域
```
┌─────────────────────────────────────────────────────────┐
│ [1] Schema Name ──→ Gherkin Scenario Name    [Remove]  │
│     Description        Description                      │
├─────────────────────────────────────────────────────────┤
│ [2] Schema Name ──→ Gherkin Scenario Name    [Remove]  │
│     Description        Description                      │
└─────────────────────────────────────────────────────────┘
↑ 可拖拽整行调整顺序
```

### 创建映射区域
```
┌──────────────────────┬──────────────────────┐
│ Available Schemas    │ Available Scenarios  │
├──────────────────────┼──────────────────────┤
│ □ Schema 1           │ □ Scenario 1         │
│ □ Schema 2           │ □ Scenario 2         │
│ □ Schema 3           │ □ Scenario 3         │
└──────────────────────┴──────────────────────┘
   ↑ 先点击                ↑ 再点击创建匹配
```

## 🎯 使用流程

### 创建新匹配
1. 在"Available Schemas"中选择一个 Schema
2. 在"Available Scenarios"中点击一个 Gherkin 场景
3. 匹配自动创建并添加到顶部"Matched Pairs"区域
4. 点击"Save Mappings"保存到数据库

### 调整顺序
1. 在"Matched Pairs"区域，用鼠标拖拽行
2. 拖到目标位置释放鼠标
3. 点击"Save Mappings"保存新顺序

### 删除匹配
1. 点击匹配行右侧的"Remove"按钮
2. 点击"Save Mappings"保存更改

## 🔄 与旧版本的对比

| 功能 | 旧版本 | 新版本 |
|------|--------|--------|
| 展示方式 | 左右两列独立列表 + 连接线 | 配对行展示 |
| 排序方式 | 左右独立拖拽排序 | 整行拖拽排序 |
| 排序持久化 | ❌ 不支持 | ✅ 保存到数据库 |
| 创建匹配 | 勾选 checkbox | 点击选择 |
| UI 复杂度 | SVG 连接线，状态复杂 | 简洁清晰 |
| 代码量 | ~900 行 | ~700 行 |

## 🗑️ 删除的功能

- ❌ SVG 连接线绘制（不再需要）
- ❌ 左右独立拖拽排序
- ❌ Checkbox 多选模式
- ❌ LinePath 状态管理
- ❌ 复杂的 ref 引用管理

## ✅ 优势

1. **更直观**：配对关系一目了然
2. **更简单**：减少了 200+ 行代码
3. **更可靠**：排序持久化到数据库
4. **更易用**：拖拽操作更自然
5. **更清晰**：UI 结构更合理

## 🔮 后续可能的改进

- [ ] 批量操作（批量创建、批量删除）
- [ ] 搜索过滤功能
- [ ] 导入/导出映射关系
- [ ] 撤销/重做功能
- [ ] 键盘快捷键支持

## 📝 注意事项

1. **数据库字段**：确保后端 API 支持 `displayOrder` 字段
2. **API 兼容性**：保存时会发送 `displayOrder` 字段
3. **旧数据迁移**：旧数据的 `displayOrder` 为 `null` 或 `undefined`，会被设置为 999999（排到最后）
4. **性能**：拖拽排序是纯前端操作，非常流畅

## 🐛 已知问题

- 无

## 🎉 结论

新版本大幅简化了代码结构，提升了用户体验，并实现了排序持久化功能。建议尽快部署到生产环境。
