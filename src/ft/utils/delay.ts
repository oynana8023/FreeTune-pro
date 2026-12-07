
export default function (millsecond: number, background = true) {
    return new Promise<void>(resolve => {
        if (background) {
            setTimeout(resolve, millsecond);
        } else {
            setTimeout(resolve, millsecond);
        }
    });
}
