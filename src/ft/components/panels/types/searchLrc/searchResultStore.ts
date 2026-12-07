import { RequestStateCode } from "@ft/tokens/commonConst";
import { GlobalState } from "@ft/utils/stateMapper";

export interface ISearchLyricResult {
    data: ILyric.ILyricItem[];
    state: RequestStateCode;
    page: number;
}

interface ISearchLyricStoreData {
    query?: string;
    // plugin - result
    data: Record<string, ISearchLyricResult>;
}

export default new GlobalState<ISearchLyricStoreData>({ data: {} });
