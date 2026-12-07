/**
 * 路由参数类型声明（只服务 React Navigation 的全局类型增强）
 *
 * 上游那份 RouteMap（把 src/pages/* 全列一遍）已随上游页面一起删除；
 * 本项目自己的路由表在 @ft/router，参数类型也由它定义，这里只做类型桥接，
 * 不引用任何页面组件——页面全部挂在 @ft/router/routes 上。
 */
import type { RouterParams } from "@ft/router";

declare global {
    namespace ReactNavigation {
        interface RootParamList extends RouterParams {}
    }
}

export {};
