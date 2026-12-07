/**
 * immer 的最小替代：只实现项目里用到的 `produce(base, recipe)`。
 *
 * 语义对齐 immer 的常用分支：
 * - recipe 返回 undefined：改动写入草稿，返回新对象；
 * - recipe 返回非 undefined：以返回值作为结果（immer 的"返回新状态"用法）。
 *
 * 实现采用深拷贝草稿，牺牲一点性能换取零依赖与可预测性（页面数据结构都很浅）。
 */
function deepClone<T>(value: T): T {
    if (value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) {
        return value.map(item => deepClone(item)) as unknown as T;
    }
    const source = value as unknown as Record<string, unknown>;
    const target: Record<string, unknown> = {};
    for (const key of Object.keys(source)) {
        target[key] = deepClone(source[key]);
    }
    return target as unknown as T;
}

/** immer 的两种调用形态：produce(base, recipe) 或柯里化 produce(recipe)(base) */
export function produce<T>(base: T, recipe: (draft: T) => T | void): T;
export function produce<T>(recipe: (draft: T) => T | void): (base: T) => T;
export function produce<T>(
    baseOrRecipe: T | ((draft: T) => T | void),
    maybeRecipe?: (draft: T) => T | void,
): T | ((base: T) => T) {
    const run = (base: T, recipe: (draft: T) => T | void): T => {
        const draft = deepClone(base);
        const result = recipe(draft);
        return (result === undefined ? draft : result) as T;
    };
    if (typeof maybeRecipe === 'function') {
        return run(baseOrRecipe as T, maybeRecipe);
    }
    const recipe = baseOrRecipe as (draft: T) => T | void;
    return (base: T) => run(base, recipe);
}

export default { produce };
