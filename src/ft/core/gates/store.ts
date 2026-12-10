import { getOrCreateMMKV } from '@/infra/storage';

/** 闸门频控与提示记录（独立库，避免污染业务配置） */
export function getOrCreateGateStore() {
    return getOrCreateMMKV('App.gates');
}
