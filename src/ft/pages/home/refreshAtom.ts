import { atom } from "jotai";

/**
 * 首页刷新信号。
 *
 * NavBar 的「刷新」按钮与 HomeBody 的下拉刷新是兄弟组件，无法直接互调；
 * 通过这个 atom 传递：按钮 bump 计数，HomeBody 订阅到变化后执行同一套刷新流程。
 * 这样无论下拉刷新在个别机型/包上是否可用，用户都有一个确定可点的刷新入口。
 */
export const homeRefreshAtom = atom(0);
