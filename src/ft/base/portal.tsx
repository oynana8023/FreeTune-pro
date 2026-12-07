import { atom, useAtomValue, useSetAtom } from "jotai";
import React, { ReactNode, useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";

interface IPortalNode {
    key: string | null;
    children: ReactNode;
}

const portalsAtom = atom<IPortalNode[]>([]);

interface IPortalProps {
    children: ReactNode;
}
export default function Portal(props: IPortalProps) {
    const { children } = props;

    const keyRef = useRef<string | null>(null);
    const setPortalsAtoms = useSetAtom(portalsAtom);

    useEffect(() => {
        if (!keyRef.current) {
            // mount
            keyRef.current = Math.random().toString().slice(2);
            setPortalsAtoms(portals => [
                ...portals,
                { key: keyRef.current, children },
            ]);
        } else {
            // update
            setPortalsAtoms(portals =>
                portals.map(it =>
                    it.key === keyRef.current ? { ...it, children } : it,
                ),
            );
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 引用恒定（setter/动画值），写进依赖只会多渲染
    }, [children]);

    useEffect(() => {
        return () => {
            if (keyRef.current) {
                setPortalsAtoms(portals =>
                    portals.filter(it => it.key !== keyRef.current),
                );
            }
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 引用恒定（setter/动画值），写进依赖只会多渲染
    }, []);

    return null;
}

const styles = StyleSheet.create({
    portalContainer: {
        zIndex: 20000,
    },
});
const composedStyle = [StyleSheet.absoluteFill, styles.portalContainer];

export function PortalHost() {
    const portals = useAtomValue(portalsAtom);

    return (
        <>
            {portals.map(({ key, children }) => (
                <View
                    key={key}
                    collapsable={false}
                    pointerEvents="box-none"
                    style={composedStyle}>
                    {children}
                </View>
            ))}
        </>
    );
}

