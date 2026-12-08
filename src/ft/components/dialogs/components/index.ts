import LoadingDialog from "./loadingDialog";
import MarkdownDialog from "./markdownDialog";
import RadioDialog from "./radioDialog";
import SetScheduleCloseTimeDialog from "./setScheduleCloseTimeDialog";
import SimpleDialog from "./simpleDialog";
import SubscribePluginDialog from "./subscribePluginDialog";

const dialogs = {
    SimpleDialog,
    RadioDialog,
    SubscribePluginDialog,
    LoadingDialog,
    MarkdownDialog,
    SetScheduleCloseTimeDialog,
};

export default dialogs;

export type IDialogType = typeof dialogs;
export type IDialogKey = keyof IDialogType;
