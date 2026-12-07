import AboutSetting from "./aboutSetting";
import BackupSetting from "./backupSetting";
import BasicSetting from "./basicSetting";
import PluginSetting from "./pluginSetting";
import ThemeSetting from "./themeSetting";

const settingTypes: Record<
    string,
    {
        component: (...args: any) => JSX.Element;
        showNav?: boolean;
        i18nKey: string;
    }
> = {
    basic: {
        i18nKey: "sidebar.basicSettings",
        component: BasicSetting,
    },
    plugin: {
        i18nKey: "sidebar.pluginManagement",
        component: PluginSetting,
        showNav: false,
    },
    theme: {
        i18nKey: "sidebar.themeSettings",
        component: ThemeSetting,
    },
    backup: {
        i18nKey: "sidebar.backupAndResume",
        component: BackupSetting,
    },
    about: {
        i18nKey: "common.about",
        component: AboutSetting,
    },
};

export default settingTypes;
