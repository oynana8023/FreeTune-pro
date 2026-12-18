import AlbumContentItem from './albumContentItem';
import MusicContentItem from './musicContentItem';

const content: Record<
    'music' | 'album',
    React.ComponentType<{ item: unknown; index: number }>
> = {
    music: MusicContentItem as unknown as React.ComponentType<{
        item: unknown;
        index: number;
    }>,
    album: AlbumContentItem as unknown as React.ComponentType<{
        item: unknown;
        index: number;
    }>,
};

export default content;
