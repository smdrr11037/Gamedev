export interface NoteData {
    id: number;
    beat: number;      // 该音符在第几拍出现
    type: 'normal' | 'ghost'; // 可扩展：普通零件、隐形零件等
}

export interface LevelData {
    bpm: number;
    offset: number;    // 音乐开头的空白时间(秒)
    notes: NoteData[];
}

export type HitResult = 'PERFECT' | 'BAD_FAST' | 'BAD_LATE' | 'MISS' | 'EMPTY';