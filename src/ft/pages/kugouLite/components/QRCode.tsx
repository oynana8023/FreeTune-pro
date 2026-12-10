import qrcodeGenerator from "qrcode-generator";
import React, { useMemo } from "react";
import { View } from "react-native";
import Svg, { Rect } from "react-native-svg";

interface IProps {
    content: string;
    size: number;
    color?: string;
    background?: string;
}

/** 纯本地二维码：qrcode-generator 出矩阵，SVG 画方块（不联网、不依赖图形库） */
export default function QRCode({ content, size, color = "#111111", background = "#FFFFFF" }: IProps) {
    const matrix = useMemo(() => {
        try {
            const qr = qrcodeGenerator(0, "M");
            qr.addData(content);
            qr.make();
            const count = qr.getModuleCount();
            const rows: boolean[][] = [];
            for (let row = 0; row < count; row += 1) {
                const line: boolean[] = [];
                for (let col = 0; col < count; col += 1) {
                    line.push(qr.isDark(row, col));
                }
                rows.push(line);
            }
            return { count, rows };
        } catch {
            return { count: 0, rows: [] as boolean[][] };
        }
    }, [content]);

    if (!matrix.count) {
        return <View style={{ width: size, height: size, backgroundColor: background }} />;
    }
    const cell = size / (matrix.count + 2);
    return (
        <Svg width={size} height={size}>
            <Rect x={0} y={0} width={size} height={size} fill={background} />
            {matrix.rows.map((line, row) =>
                line.map((dark, col) =>
                    dark ? (
                        <Rect
                            key={`${row}-${col}`}
                            x={(col + 1) * cell}
                            y={(row + 1) * cell}
                            width={cell}
                            height={cell}
                            fill={color}
                        />
                    ) : null,
                ),
            )}
        </Svg>
    );
}
