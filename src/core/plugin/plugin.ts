/**
 * Plugin 实体：pending 即可读缓存元数据，方法调用时自动懒编译（幂等记忆化 + 并发去重）
 * 无定时器、无 Initializing/Loading 中间态；纯事件驱动（首次使用触发编译）
 */
import { buildExtensions, buildMethods } from './methods';
import { normalizeSearchTypes } from './normalizer';
import { compile, createSandboxEnv } from './sandbox';

import type {
    Plugin,
    PluginErrorReason,
    PluginMetaRecord,
    PluginExtensions,
    PluginMethods,
    PluginState,
} from './types';
import type {
    MediaType,
    PluginDefinition,
    UserVariable,
    DiagnosticsPort,
} from '@/types';

/** Plugin 运行期依赖（由 PluginManager 装配：源码读取来自 store，用户变量来自 meta） */
export interface PluginRuntimeDeps {
    /** 读源码（按注册表 file 名） */
    readSource(file: string): Promise<string>;
    /** 该插件的用户变量（注入沙箱 env） */
    getUserVariables(): Record<string, string>;
    /** 插件调用诊断端口 */
    diagnostics: DiagnosticsPort;
}

export class PluginImpl implements Plugin {
    readonly platform: string;
    readonly hash: string;
    readonly version?: string;
    readonly author?: string;
    readonly description?: string;
    readonly srcUrl?: string;
    readonly userVariables?: UserVariable[];
    /**
     * 能力集合：以**当前源码**编译结果为准
     * 旧装机的 meta.supportedMethods 是上一版 App 算出来的（那时还没把扩展方法写进去），
     * 只在内存里冻结这份旧值就会一直判「插件不支持登录态自检」——所以编译完成后原地刷新。
     */
    readonly #supported = new Set<keyof PluginMethods>();
    get supportedMethods(): ReadonlySet<keyof PluginMethods> {
        return this.#supported;
    }
    readonly supportedSearchTypes?: readonly MediaType[];
    readonly methods: PluginMethods;
    readonly ext: PluginExtensions;

    #state: PluginState = 'pending';
    #errorReason?: PluginErrorReason;
    #definition?: PluginDefinition;
    #loadPromise?: Promise<void>;
    readonly #file: string;
    readonly #deps: PluginRuntimeDeps;

    constructor(
        platform: string,
        meta: PluginMetaRecord,
        deps: PluginRuntimeDeps,
        initial?: { state: 'error'; errorReason: 'versionMismatch' },
    ) {
        this.platform = platform;
        this.hash = meta.hash;
        this.version = meta.version;
        this.author = meta.author;
        this.description = meta.description;
        this.srcUrl = meta.srcUrl;
        this.userVariables = meta.userVariables;
        for (const name of meta.supportedMethods) {
            this.#supported.add(name as keyof PluginMethods);
        }
        // 声明的可搜索类型（'sheet'→'playlist' 归一）；undefined = 未声明 = 支持全部（对齐 legacy）
        this.supportedSearchTypes = normalizeSearchTypes(
            meta.supportedSearchTypes,
        );
        this.#file = meta.file;
        this.#deps = deps;
        // setup 可播种初始态（如启动免编译判出的 versionMismatch）
        if (initial) {
            this.#state = initial.state;
            this.#errorReason = initial.errorReason;
        }
        const ctx = {
            platform: this.platform,
            supportedSearchTypes: meta.supportedSearchTypes,
            getDefinition: (): PluginDefinition | undefined => this.#definition,
            ensureLoaded: (): Promise<void> => this.load(),
            diagnostics: deps.diagnostics,
        };
        this.methods = buildMethods(ctx);
        this.ext = buildExtensions(ctx);
    }

    get state(): PluginState {
        return this.#state;
    }

    get errorReason(): PluginErrorReason | undefined {
        return this.#errorReason;
    }

    get definition(): PluginDefinition | undefined {
        return this.#definition;
    }

    /**
     * 幂等记忆化编译：缓存 in-flight promise，并发只编译一次
     * 读源失败（IO，可能是暂时的）不记忆，下次调用重试；编译失败对同一份源码是确定的，记住不再重跑
     */
    load(): Promise<void> {
        // 预置 versionMismatch：不编译，保持 error（其 methods 走兜底、插件不可用）
        if (
            this.#state === 'error' &&
            this.#errorReason === 'versionMismatch'
        ) {
            return Promise.resolve();
        }
        if (!this.#loadPromise) {
            const pending = this.#doLoad();
            this.#loadPromise = pending;
            pending.catch(() => {
                if (
                    this.#loadPromise === pending &&
                    this.#errorReason === 'sourceUnavailable'
                ) {
                    this.#loadPromise = undefined;
                }
            });
        }
        return this.#loadPromise;
    }

    async #doLoad(): Promise<void> {
        let source: string;
        try {
            source = await this.#deps.readSource(this.#file);
        } catch (e) {
            this.#state = 'error';
            this.#errorReason = 'sourceUnavailable';
            throw e;
        }
        try {
            const env = createSandboxEnv(() => this.#deps.getUserVariables());
            const { definition, supportedMethods } = compile(source, env);
            this.#definition = definition;
            // 编译才是能力真相：把 meta 里的旧清单换成这次真正实现的方法
            this.#supported.clear();
            for (const name of supportedMethods) {
                this.#supported.add(name as keyof PluginMethods);
            }
            this.#state = 'ready';
            this.#errorReason = undefined;
        } catch (e) {
            this.#state = 'error';
            this.#errorReason = 'parseError';
            throw e;
        }
    }
}
