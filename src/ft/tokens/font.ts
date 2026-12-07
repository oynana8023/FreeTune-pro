/**
 * 全局字体配置
 *
 * 字体：霞鹜文楷（LXGW WenKai）
 * - 授权：SIL Open Font License 1.1，明确允许商用、嵌入 APP、随软件再分发
 *   （再分发需附带 OFL.txt，已随字体放在 assets/fonts/OFL-LXGWWenKai.txt）
 * - 风格：基于日本教科书体 Klee One，兼有仿宋与楷体特点，文艺温馨、不死板，
 *   与暖阳主题的柔和调性契合；比系统默认黑体更有温度。
 * - 体积：已用 fontTools 子集化到 GB2312 常用字 + 标点 + 拉丁，约 3.3MB，
 *   避免完整版 25MB 拖累安装包。
 *
 * 说明：Android 端把字体放在 assets/fonts/ 后，React Native 会自动按文件名注册，
 * fontFamily 使用文件名去掉扩展名，即 "LXGWWenKai"。加粗字重由系统基于该
 * 字体合成（伪粗），保证视觉统一，无需再打包 Medium 字重额外增重。
 */
export const APP_FONT_FAMILY = "LXGWWenKai";
